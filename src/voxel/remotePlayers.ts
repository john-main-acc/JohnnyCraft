import * as THREE from 'three';
import { RemotePlayerState } from '../firebase/multiplayerService';

interface AvatarNode {
  uid: string;
  username: string;
  color: string;
  group: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  nameSprite: THREE.Sprite;
  nameTex: THREE.CanvasTexture;
  badgeMat: THREE.MeshBasicMaterial;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  targetPitch: number;
  walkPhase: number;
  lastSeenMs: number;
}

const STALE_TIMEOUT_MS = 30000;

function createNameTagTexture(username: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.font = 'bold 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    const text = username.slice(0, 16) || 'Player';
    const textW = Math.min(232, ctx.measureText(text).width + 24);
    const rx = (c.width - textW) * 0.5;
    ctx.fillStyle = 'rgba(12, 16, 22, 0.72)';
    ctx.fillRect(rx, 8, textW, 32);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width * 0.5, 24);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Classic Minecraft-style default player skin colors (Steve-inspired palette).
 * Shared across multiplayer avatars and the inventory preview doll.
 */
export const DEFAULT_SKIN = {
  skin: 0xd9a782,
  hair: 0x4b2f1c,
  shirt: 0x2ea0a8,
  shirtShade: 0x23828a,
  pants: 0x3b4880,
  shoes: 0x56565c,
  eyeWhite: 0xf4f4f4,
  eyePupil: 0x4a3d8f,
  mouth: 0x8f563b,
};

export class RemotePlayerRenderer {
  public readonly root = new THREE.Group();
  private readonly nodes = new Map<string, AvatarNode>();

  // Shared geometries for the classic blocky Minecraft default skin
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  private readonly skinMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.skin, roughness: 0.88 });
  private readonly hairMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.hair, roughness: 0.92 });
  private readonly shirtMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.shirt, roughness: 0.9 });
  private readonly pantsMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.pants, roughness: 0.92 });
  private readonly shoesMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.shoes, roughness: 0.9 });
  private readonly eyeWhiteMat = new THREE.MeshBasicMaterial({ color: DEFAULT_SKIN.eyeWhite });
  private readonly eyePupilMat = new THREE.MeshBasicMaterial({ color: DEFAULT_SKIN.eyePupil });
  private readonly mouthMat = new THREE.MeshBasicMaterial({ color: DEFAULT_SKIN.mouth });

  private addBox(
    parent: THREE.Object3D,
    sx: number,
    sy: number,
    sz: number,
    px: number,
    py: number,
    pz: number,
    mat: THREE.Material,
  ): THREE.Mesh {
    const m = new THREE.Mesh(this.unitBox, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  public syncPlayers(players: RemotePlayerState[]): void {
    const seen = new Set<string>();
    const now = Date.now();

    for (const p of players) {
      seen.add(p.uid);
      let node = this.nodes.get(p.uid);
      if (!node) {
        node = this.createAvatar(p);
        this.nodes.set(p.uid, node);
        this.root.add(node.group);
      } else {
        if (node.username !== p.username) {
          node.username = p.username;
          node.nameTex.dispose();
          node.nameTex = createNameTagTexture(p.username);
          node.nameSprite.material.map = node.nameTex;
          node.nameSprite.material.needsUpdate = true;
        }
        if (node.color !== p.color) {
          node.color = p.color;
          node.badgeMat.color.set(p.color);
        }
        node.targetX = p.x;
        node.targetY = p.y;
        node.targetZ = p.z;
        node.targetYaw = p.yaw;
        node.targetPitch = p.pitch;
        node.lastSeenMs = Math.max(node.lastSeenMs, p.updatedAtMs || now);
      }
    }

    for (const [uid, node] of this.nodes) {
      if (!seen.has(uid)) {
        this.destroyAvatar(node);
        this.nodes.delete(uid);
      }
    }
  }

  public update(dt: number): void {
    const now = Date.now();
    const alpha = Math.min(1, dt * 8.5);

    for (const [uid, node] of this.nodes) {
      if (now - node.lastSeenMs > STALE_TIMEOUT_MS) {
        this.destroyAvatar(node);
        this.nodes.delete(uid);
        continue;
      }

      const prevX = node.group.position.x;
      const prevZ = node.group.position.z;
      node.group.position.x = THREE.MathUtils.lerp(node.group.position.x, node.targetX, alpha);
      node.group.position.y = THREE.MathUtils.lerp(node.group.position.y, node.targetY, alpha);
      node.group.position.z = THREE.MathUtils.lerp(node.group.position.z, node.targetZ, alpha);

      // Smooth shortest-arc yaw interpolation
      let dyaw = node.targetYaw - node.group.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      node.group.rotation.y += dyaw * Math.min(1, dt * 10);

      node.head.rotation.x = THREE.MathUtils.lerp(node.head.rotation.x, node.targetPitch, alpha);

      const moveDist = Math.hypot(
        node.group.position.x - prevX,
        node.group.position.z - prevZ,
      );
      if (moveDist > 0.002) {
        node.walkPhase += Math.min(0.6, moveDist * 6.5);
        const swing = Math.sin(node.walkPhase) * 0.58;
        node.leftLeg.rotation.x = swing;
        node.rightLeg.rotation.x = -swing;
        node.leftArm.rotation.x = -swing * 0.85;
        node.rightArm.rotation.x = swing * 0.85;
      } else {
        node.leftLeg.rotation.x = THREE.MathUtils.lerp(node.leftLeg.rotation.x, 0, alpha);
        node.rightLeg.rotation.x = THREE.MathUtils.lerp(node.rightLeg.rotation.x, 0, alpha);
        node.leftArm.rotation.x = THREE.MathUtils.lerp(node.leftArm.rotation.x, 0, alpha);
        node.rightArm.rotation.x = THREE.MathUtils.lerp(node.rightArm.rotation.x, 0, alpha);
      }
    }
  }

  public clear(): void {
    for (const node of this.nodes.values()) {
      this.destroyAvatar(node);
    }
    this.nodes.clear();
  }

  private createAvatar(p: RemotePlayerState): AvatarNode {
    const group = new THREE.Group();
    group.position.set(p.x, p.y, p.z);
    group.rotation.y = p.yaw;

    // Classic Minecraft default skin proportions (total height ~1.82)
    // Legs pivot at hip (y = 0.68)
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.125, 0.68, 0);
    this.addBox(leftLeg, 0.24, 0.56, 0.24, 0, -0.28, 0, this.pantsMat);
    this.addBox(leftLeg, 0.24, 0.12, 0.24, 0, -0.62, 0, this.shoesMat);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.125, 0.68, 0);
    this.addBox(rightLeg, 0.24, 0.56, 0.24, 0, -0.28, 0, this.pantsMat);
    this.addBox(rightLeg, 0.24, 0.12, 0.24, 0, -0.62, 0, this.shoesMat);

    // Torso (teal tunic)
    this.addBox(group, 0.5, 0.68, 0.26, 0, 1.02, 0, this.shirtMat);
    // Tiny collar skin notch
    this.addBox(group, 0.18, 0.06, 0.02, 0, 1.33, -0.132, this.skinMat);
    // Player avatar color dot badge on chest (preserves chosen player color)
    const badgeMat = new THREE.MeshBasicMaterial({ color: p.color });
    this.addBox(group, 0.1, 0.1, 0.02, 0.14, 1.2, -0.135, badgeMat);

    // Arms pivot at shoulder (y = 1.32) with teal short sleeves + skin forearms
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.37, 1.32, 0);
    this.addBox(leftArm, 0.23, 0.24, 0.23, 0, -0.12, 0, this.shirtMat);
    this.addBox(leftArm, 0.22, 0.44, 0.22, 0, -0.46, 0, this.skinMat);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.37, 1.32, 0);
    this.addBox(rightArm, 0.23, 0.24, 0.23, 0, -0.12, 0, this.shirtMat);
    this.addBox(rightArm, 0.22, 0.44, 0.22, 0, -0.46, 0, this.skinMat);

    // Head pivots at neck (y = 1.36) facing -Z (matching player forward camera)
    const head = new THREE.Group();
    head.position.set(0, 1.36, 0);
    // Base skin head cube
    this.addBox(head, 0.48, 0.48, 0.48, 0, 0.24, 0, this.skinMat);
    // Hair cap (top + back + bangs + sideburns)
    this.addBox(head, 0.5, 0.14, 0.5, 0, 0.43, 0, this.hairMat);
    this.addBox(head, 0.5, 0.28, 0.12, 0, 0.24, 0.19, this.hairMat);
    this.addBox(head, 0.12, 0.1, 0.04, -0.19, 0.34, -0.235, this.hairMat);
    this.addBox(head, 0.12, 0.1, 0.04, 0.19, 0.34, -0.235, this.hairMat);
    // Eyes (white + indigo pupil) on front face (-Z)
    this.addBox(head, 0.12, 0.06, 0.02, -0.11, 0.24, -0.244, this.eyeWhiteMat);
    this.addBox(head, 0.06, 0.06, 0.022, -0.09, 0.24, -0.246, this.eyePupilMat);
    this.addBox(head, 0.12, 0.06, 0.02, 0.11, 0.24, -0.244, this.eyeWhiteMat);
    this.addBox(head, 0.06, 0.06, 0.022, 0.09, 0.24, -0.246, this.eyePupilMat);
    // Nose & mouth
    this.addBox(head, 0.1, 0.06, 0.02, 0, 0.18, -0.244, this.mouthMat);
    this.addBox(head, 0.18, 0.05, 0.02, 0, 0.11, -0.244, this.mouthMat);

    // Floating nametag sprite
    const nameTex = createNameTagTexture(p.username);
    const nameMat = new THREE.SpriteMaterial({
      map: nameTex,
      transparent: true,
      depthTest: false,
    });
    const nameSprite = new THREE.Sprite(nameMat);
    nameSprite.position.set(0, 2.24, 0);
    nameSprite.scale.set(2.1, 0.4, 1);

    group.add(leftLeg, rightLeg, leftArm, rightArm, head, nameSprite);

    return {
      uid: p.uid,
      username: p.username,
      color: p.color,
      group,
      head,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      nameSprite,
      nameTex,
      badgeMat,
      targetX: p.x,
      targetY: p.y,
      targetZ: p.z,
      targetYaw: p.yaw,
      targetPitch: p.pitch,
      walkPhase: 0,
      lastSeenMs: Math.max(Date.now(), p.updatedAtMs || 0),
    };
  }

  private destroyAvatar(node: AvatarNode): void {
    this.root.remove(node.group);
    node.badgeMat.dispose();
    node.nameTex.dispose();
    node.nameSprite.material.dispose();
  }

  public dispose(): void {
    this.clear();
    this.unitBox.dispose();
    this.skinMat.dispose();
    this.hairMat.dispose();
    this.shirtMat.dispose();
    this.pantsMat.dispose();
    this.shoesMat.dispose();
    this.eyeWhiteMat.dispose();
    this.eyePupilMat.dispose();
    this.mouthMat.dispose();
  }
}
