import * as THREE from 'three';
import { RemotePlayerState } from '../firebase/multiplayerService';

interface AvatarNode {
  uid: string;
  username: string;
  color: string;
  group: THREE.Group;
  head: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  nameSprite: THREE.Sprite;
  nameTex: THREE.CanvasTexture;
  torsoMat: THREE.MeshStandardMaterial;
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

export class RemotePlayerRenderer {
  public readonly root = new THREE.Group();
  private readonly nodes = new Map<string, AvatarNode>();

  // Shared geometries
  private readonly headGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  private readonly torsoGeo = new THREE.BoxGeometry(0.5, 0.72, 0.28);
  private readonly limbGeo = new THREE.BoxGeometry(0.24, 0.68, 0.24);
  private readonly skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b893, roughness: 0.85 });
  private readonly pantsMat = new THREE.MeshStandardMaterial({ color: 0x3b4d71, roughness: 0.9 });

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
          node.torsoMat.color.set(p.color);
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
        const swing = Math.sin(node.walkPhase) * 0.55;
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

    const torsoMat = new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.88 });

    const leftLeg = new THREE.Mesh(this.limbGeo, this.pantsMat);
    leftLeg.position.set(-0.13, 0.34, 0);
    const rightLeg = new THREE.Mesh(this.limbGeo, this.pantsMat);
    rightLeg.position.set(0.13, 0.34, 0);

    const torso = new THREE.Mesh(this.torsoGeo, torsoMat);
    torso.position.set(0, 1.04, 0);

    const leftArm = new THREE.Mesh(this.limbGeo, torsoMat);
    leftArm.position.set(-0.37, 1.06, 0);
    const rightArm = new THREE.Mesh(this.limbGeo, torsoMat);
    rightArm.position.set(0.37, 1.06, 0);

    const head = new THREE.Mesh(this.headGeo, this.skinMat);
    head.position.set(0, 1.65, 0);

    // Simple pixel eyes on front (-Z, matching player camera forward direction)
    const eyeGeo = new THREE.PlaneGeometry(0.09, 0.09);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1d232b });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.11, 0.02, -0.254);
    eyeL.rotation.y = Math.PI;
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.11, 0.02, -0.254);
    eyeR.rotation.y = Math.PI;
    head.add(eyeL, eyeR);

    const nameTex = createNameTagTexture(p.username);
    const nameMat = new THREE.SpriteMaterial({
      map: nameTex,
      transparent: true,
      depthTest: false,
    });
    const nameSprite = new THREE.Sprite(nameMat);
    nameSprite.position.set(0, 2.28, 0);
    nameSprite.scale.set(2.1, 0.4, 1);

    group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, nameSprite);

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
      torsoMat,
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
    node.torsoMat.dispose();
    node.nameTex.dispose();
    node.nameSprite.material.dispose();
    node.head.children.forEach((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
  }

  public dispose(): void {
    this.clear();
    this.headGeo.dispose();
    this.torsoGeo.dispose();
    this.limbGeo.dispose();
    this.skinMat.dispose();
    this.pantsMat.dispose();
  }
}
