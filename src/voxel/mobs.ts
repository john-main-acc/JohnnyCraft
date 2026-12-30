import * as THREE from 'three';
import { BiomeId, BlockId, isBlockOpaque, ItemId, PLAYER_HALF_WIDTH, PLAYER_HEIGHT, WORLD_HEIGHT } from './constants';
import { DEFAULT_SKIN } from './remotePlayers';

export type MobKind = 'sheep' | 'pig' | 'zombie' | 'skeleton' | 'villager';

export interface MobCallbacks {
  getVoxel: (wx: number, y: number, wz: number) => BlockId;
  getBiome: (wx: number, wz: number) => BiomeId;
  onDamagePlayer: (amount: number, knockX: number, knockZ: number) => void;
  onDropItem: (itemId: ItemId, count: number, x: number, y: number, z: number) => void;
  onHitParticles?: (x: number, y: number, z: number, r: number, g: number, b: number) => void;
  onHurtSound?: () => void;
  onSheepSound?: () => void;
  onBowSound?: () => void;
}

interface MobPart {
  mesh: THREE.Mesh;
  baseMat: THREE.Material;
}

interface MobEntity {
  id: number;
  kind: MobKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  health: number;
  maxHealth: number;
  halfWidth: number;
  height: number;
  onGround: boolean;
  hurtTimer: number;
  flashActive: boolean;
  walkPhase: number;
  aiTimer: number;
  wanderAngle: number;
  wanderMoving: boolean;
  attackCooldown: number;
  fleeTimer: number;
  burnTickTimer: number;
  group: THREE.Group;
  head: THREE.Object3D;
  legs: THREE.Object3D[];
  arms: THREE.Object3D[];
  parts: MobPart[];
  homeX?: number;
  homeY?: number;
  homeZ?: number;
  homeKey?: string;
}

interface ArrowEntity {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  mesh: THREE.Group;
}

const SHEEP_CAP = 8;
const PIG_CAP = 8;
const ZOMBIE_CAP = 6;
const SKELETON_CAP = 5;
const MOB_GRAVITY = 26;
const MOB_DESPAWN_DIST = 68;

const _rayInv = new THREE.Vector3();

function rayAABBIntersect(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  maxDist: number,
): number | null {
  _rayInv.set(
    Math.abs(dir.x) > 1e-6 ? 1 / dir.x : 1e9,
    Math.abs(dir.y) > 1e-6 ? 1 / dir.y : 1e9,
    Math.abs(dir.z) > 1e-6 ? 1 / dir.z : 1e9,
  );
  const t1 = (minX - origin.x) * _rayInv.x;
  const t2 = (maxX - origin.x) * _rayInv.x;
  const t3 = (minY - origin.y) * _rayInv.y;
  const t4 = (maxY - origin.y) * _rayInv.y;
  const t5 = (minZ - origin.z) * _rayInv.z;
  const t6 = (maxZ - origin.z) * _rayInv.z;

  const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
  const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));

  if (tmax < 0 || tmin > tmax) return null;
  const hitT = tmin >= 0 ? tmin : tmax;
  if (hitT < 0 || hitT > maxDist) return null;
  return hitT;
}

export class MobManager {
  public readonly root = new THREE.Group();
  private readonly callbacks: MobCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly mobs: MobEntity[] = [];
  private readonly arrows: ArrowEntity[] = [];
  private nextMobId = 1;
  private spawnTimer = 1.5;

  // Shared materials
  private readonly hurtMat: THREE.MeshStandardMaterial;
  private readonly sheepWoolMat: THREE.MeshStandardMaterial;
  private readonly sheepSkinMat: THREE.MeshStandardMaterial;
  private readonly sheepHoofMat: THREE.MeshStandardMaterial;
  private readonly pigSkinMat: THREE.MeshStandardMaterial;
  private readonly pigSnoutMat: THREE.MeshStandardMaterial;
  private readonly pigHoofMat: THREE.MeshStandardMaterial;
  private readonly eyeDarkMat: THREE.MeshBasicMaterial;
  private readonly zombieSkinMat: THREE.MeshStandardMaterial;
  private readonly zombieShirtMat: THREE.MeshStandardMaterial;
  private readonly zombiePantsMat: THREE.MeshStandardMaterial;
  private readonly skeletonBoneMat: THREE.MeshStandardMaterial;
  private readonly skeletonDarkMat: THREE.MeshStandardMaterial;
  private readonly bowWoodMat: THREE.MeshStandardMaterial;
  private readonly bowStringMat: THREE.MeshBasicMaterial;
  private readonly arrowShaftMat: THREE.MeshStandardMaterial;
  private readonly arrowTipMat: THREE.MeshStandardMaterial;
  private readonly arrowFletchMat: THREE.MeshStandardMaterial;
  // Main-skin materials for lone house Villagers (matching DEFAULT_SKIN)
  private readonly villagerSkinMat: THREE.MeshStandardMaterial;
  private readonly villagerHairMat: THREE.MeshStandardMaterial;
  private readonly villagerShirtMat: THREE.MeshStandardMaterial;
  private readonly villagerPantsMat: THREE.MeshStandardMaterial;
  private readonly villagerShoesMat: THREE.MeshStandardMaterial;
  private readonly villagerEyeWhiteMat: THREE.MeshBasicMaterial;
  private readonly villagerEyePupilMat: THREE.MeshBasicMaterial;
  private readonly villagerMouthMat: THREE.MeshBasicMaterial;
  private readonly villagerTagTex: THREE.CanvasTexture;
  private readonly villagerTagMat: THREE.SpriteMaterial;
  private readonly spawnedHomeKeys = new Set<string>();

  // Shared geometries
  private readonly unitBox = new THREE.BoxGeometry(1, 1, 1);

  constructor(callbacks: MobCallbacks, isSoftwareGl: boolean) {
    this.callbacks = callbacks;
    this.isSoftwareGl = isSoftwareGl;

    this.hurtMat = new THREE.MeshStandardMaterial({
      color: 0xff4a4a,
      emissive: 0xcc2222,
      emissiveIntensity: 0.65,
      roughness: 0.7,
    });
    this.sheepWoolMat = new THREE.MeshStandardMaterial({ color: 0xf4f2eb, roughness: 0.96 });
    this.sheepSkinMat = new THREE.MeshStandardMaterial({ color: 0xd8c3b0, roughness: 0.92 });
    this.sheepHoofMat = new THREE.MeshStandardMaterial({ color: 0x5c4f45, roughness: 0.9 });
    this.pigSkinMat = new THREE.MeshStandardMaterial({ color: 0xf0a6b3, roughness: 0.92 });
    this.pigSnoutMat = new THREE.MeshStandardMaterial({ color: 0xe28799, roughness: 0.9 });
    this.pigHoofMat = new THREE.MeshStandardMaterial({ color: 0x8d5260, roughness: 0.92 });
    this.eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x16181c });

    this.zombieSkinMat = new THREE.MeshStandardMaterial({ color: 0x5b8c47, roughness: 0.9 });
    this.zombieShirtMat = new THREE.MeshStandardMaterial({ color: 0x2f8a92, roughness: 0.92 });
    this.zombiePantsMat = new THREE.MeshStandardMaterial({ color: 0x3b4482, roughness: 0.92 });

    this.skeletonBoneMat = new THREE.MeshStandardMaterial({ color: 0xdcdad0, roughness: 0.85 });
    this.skeletonDarkMat = new THREE.MeshStandardMaterial({ color: 0x2c2a27, roughness: 0.9 });
    this.bowWoodMat = new THREE.MeshStandardMaterial({ color: 0x7a512a, roughness: 0.88 });
    this.bowStringMat = new THREE.MeshBasicMaterial({ color: 0xd8d6cf });

    this.arrowShaftMat = new THREE.MeshStandardMaterial({ color: 0x8d6336, roughness: 0.9 });
    this.arrowTipMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.45, metalness: 0.5 });
    this.arrowFletchMat = new THREE.MeshStandardMaterial({ color: 0xefefef, roughness: 0.95 });

    this.villagerSkinMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.skin, roughness: 0.88 });
    this.villagerHairMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.hair, roughness: 0.92 });
    this.villagerShirtMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.shirt, roughness: 0.9 });
    this.villagerPantsMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.pants, roughness: 0.92 });
    this.villagerShoesMat = new THREE.MeshStandardMaterial({ color: DEFAULT_SKIN.shoes, roughness: 0.9 });
    this.villagerEyeWhiteMat = new THREE.MeshBasicMaterial({ color: DEFAULT_SKIN.eyeWhite });
    this.villagerEyePupilMat = new THREE.MeshBasicMaterial({ color: DEFAULT_SKIN.eyePupil });
    this.villagerMouthMat = new THREE.MeshBasicMaterial({ color: DEFAULT_SKIN.mouth });

    const tagCanvas = document.createElement('canvas');
    tagCanvas.width = 256;
    tagCanvas.height = 48;
    const tctx = tagCanvas.getContext('2d');
    if (tctx) {
      tctx.fillStyle = 'rgba(12, 16, 22, 0.72)';
      tctx.fillRect(58, 8, 140, 32);
      tctx.fillStyle = '#f8f5ec';
      tctx.font = 'bold 22px ui-monospace, SFMono-Regular, Menlo, monospace';
      tctx.textAlign = 'center';
      tctx.textBaseline = 'middle';
      tctx.fillText('Villager', 128, 24);
    }
    this.villagerTagTex = new THREE.CanvasTexture(tagCanvas);
    this.villagerTagTex.colorSpace = THREE.SRGBColorSpace;
    this.villagerTagTex.needsUpdate = true;
    this.villagerTagMat = new THREE.SpriteMaterial({
      map: this.villagerTagTex,
      transparent: true,
      depthTest: false,
    });
  }

  private addPart(
    parent: THREE.Object3D,
    parts: MobPart[],
    sx: number,
    sy: number,
    sz: number,
    px: number,
    py: number,
    pz: number,
    mat: THREE.Material,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.unitBox, mat);
    mesh.scale.set(sx, sy, sz);
    mesh.position.set(px, py, pz);
    mesh.castShadow = !this.isSoftwareGl;
    mesh.receiveShadow = !this.isSoftwareGl;
    parent.add(mesh);
    parts.push({ mesh, baseMat: mat });
    return mesh;
  }

  private createSheepModel(): {
    group: THREE.Group;
    head: THREE.Object3D;
    legs: THREE.Object3D[];
    arms: THREE.Object3D[];
    parts: MobPart[];
  } {
    const group = new THREE.Group();
    const parts: MobPart[] = [];

    // Woolly torso (local +Z is forward)
    this.addPart(group, parts, 0.72, 0.58, 1.02, 0, 0.72, 0, this.sheepWoolMat);

    // Head pivot
    const head = new THREE.Group();
    head.position.set(0, 0.86, 0.48);
    // Wool cap
    this.addPart(head, parts, 0.42, 0.34, 0.36, 0, 0.08, 0.06, this.sheepWoolMat);
    // Face/snout
    this.addPart(head, parts, 0.34, 0.3, 0.32, 0, 0.01, 0.16, this.sheepSkinMat);
    // Eyes
    this.addPart(head, parts, 0.07, 0.07, 0.04, -0.1, 0.06, 0.325, this.eyeDarkMat);
    this.addPart(head, parts, 0.07, 0.07, 0.04, 0.1, 0.06, 0.325, this.eyeDarkMat);
    group.add(head);

    // 4 legs pivoting at top
    const legs: THREE.Object3D[] = [];
    const legOffsets: Array<[number, number]> = [
      [-0.22, 0.34],
      [0.22, 0.34],
      [-0.22, -0.34],
      [0.22, -0.34],
    ];
    for (const [lx, lz] of legOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.48, lz);
      this.addPart(pivot, parts, 0.19, 0.16, 0.19, 0, -0.06, 0, this.sheepWoolMat);
      this.addPart(pivot, parts, 0.17, 0.28, 0.17, 0, -0.27, 0, this.sheepSkinMat);
      this.addPart(pivot, parts, 0.17, 0.08, 0.17, 0, -0.44, 0, this.sheepHoofMat);
      group.add(pivot);
      legs.push(pivot);
    }

    return { group, head, legs, arms: [], parts };
  }

  private createPigModel(): {
    group: THREE.Group;
    head: THREE.Object3D;
    legs: THREE.Object3D[];
    arms: THREE.Object3D[];
    parts: MobPart[];
  } {
    const group = new THREE.Group();
    const parts: MobPart[] = [];

    // Plump pink torso (+Z forward)
    this.addPart(group, parts, 0.64, 0.5, 0.96, 0, 0.58, 0, this.pigSkinMat);
    // Tiny curly tail nub at back
    this.addPart(group, parts, 0.14, 0.14, 0.12, 0, 0.68, -0.52, this.pigSnoutMat);

    // Head pivot
    const head = new THREE.Group();
    head.position.set(0, 0.68, 0.44);
    this.addPart(head, parts, 0.48, 0.44, 0.46, 0, 0.06, 0.14, this.pigSkinMat);
    // Raised snout with nostrils
    this.addPart(head, parts, 0.28, 0.2, 0.1, 0, -0.02, 0.4, this.pigSnoutMat);
    this.addPart(head, parts, 0.06, 0.07, 0.03, -0.065, -0.02, 0.46, this.pigHoofMat);
    this.addPart(head, parts, 0.06, 0.07, 0.03, 0.065, -0.02, 0.46, this.pigHoofMat);
    // Side eyes
    this.addPart(head, parts, 0.07, 0.07, 0.04, -0.14, 0.12, 0.375, this.eyeDarkMat);
    this.addPart(head, parts, 0.07, 0.07, 0.04, 0.14, 0.12, 0.375, this.eyeDarkMat);
    // Floppy ears
    this.addPart(head, parts, 0.12, 0.14, 0.1, -0.26, 0.18, 0.16, this.pigSnoutMat);
    this.addPart(head, parts, 0.12, 0.14, 0.1, 0.26, 0.18, 0.16, this.pigSnoutMat);
    group.add(head);

    // 4 short sturdy legs
    const legs: THREE.Object3D[] = [];
    const legOffsets: Array<[number, number]> = [
      [-0.2, 0.32],
      [0.2, 0.32],
      [-0.2, -0.32],
      [0.2, -0.32],
    ];
    for (const [lx, lz] of legOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.34, lz);
      this.addPart(pivot, parts, 0.22, 0.26, 0.22, 0, -0.13, 0, this.pigSkinMat);
      this.addPart(pivot, parts, 0.22, 0.08, 0.22, 0, -0.3, 0, this.pigHoofMat);
      group.add(pivot);
      legs.push(pivot);
    }

    return { group, head, legs, arms: [], parts };
  }

  private createZombieModel(): {
    group: THREE.Group;
    head: THREE.Object3D;
    legs: THREE.Object3D[];
    arms: THREE.Object3D[];
    parts: MobPart[];
  } {
    const group = new THREE.Group();
    const parts: MobPart[] = [];

    // Torso
    this.addPart(group, parts, 0.5, 0.72, 0.26, 0, 1.08, 0, this.zombieShirtMat);

    // Head
    const head = new THREE.Group();
    head.position.set(0, 1.44, 0);
    this.addPart(head, parts, 0.5, 0.5, 0.5, 0, 0.25, 0, this.zombieSkinMat);
    // Dark zombie eyes (+Z forward)
    this.addPart(head, parts, 0.1, 0.07, 0.04, -0.12, 0.28, 0.252, this.eyeDarkMat);
    this.addPart(head, parts, 0.1, 0.07, 0.04, 0.12, 0.28, 0.252, this.eyeDarkMat);
    group.add(head);

    // Legs
    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.13, 0.13]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.72, 0);
      this.addPart(pivot, parts, 0.23, 0.72, 0.23, 0, -0.36, 0, this.zombiePantsMat);
      group.add(pivot);
      legs.push(pivot);
    }

    // Outstretched arms
    const arms: THREE.Object3D[] = [];
    for (const ax of [-0.36, 0.36]) {
      const pivot = new THREE.Group();
      pivot.position.set(ax, 1.34, 0);
      pivot.rotation.x = -Math.PI * 0.46;
      this.addPart(pivot, parts, 0.2, 0.24, 0.2, 0, -0.12, 0, this.zombieShirtMat);
      this.addPart(pivot, parts, 0.19, 0.48, 0.19, 0, -0.46, 0, this.zombieSkinMat);
      group.add(pivot);
      arms.push(pivot);
    }

    return { group, head, legs, arms, parts };
  }

  private createSkeletonModel(): {
    group: THREE.Group;
    head: THREE.Object3D;
    legs: THREE.Object3D[];
    arms: THREE.Object3D[];
    parts: MobPart[];
  } {
    const group = new THREE.Group();
    const parts: MobPart[] = [];

    // Spine + ribcage
    this.addPart(group, parts, 0.12, 0.68, 0.12, 0, 1.06, 0, this.skeletonBoneMat);
    for (const ry of [0.88, 1.06, 1.24, 1.36]) {
      this.addPart(group, parts, 0.46, 0.08, 0.22, 0, ry, 0, this.skeletonBoneMat);
    }
    // Pelvis
    this.addPart(group, parts, 0.42, 0.11, 0.2, 0, 0.72, 0, this.skeletonBoneMat);

    // Skull
    const head = new THREE.Group();
    head.position.set(0, 1.44, 0);
    this.addPart(head, parts, 0.48, 0.48, 0.48, 0, 0.24, 0, this.skeletonBoneMat);
    this.addPart(head, parts, 0.11, 0.1, 0.04, -0.11, 0.25, 0.242, this.skeletonDarkMat);
    this.addPart(head, parts, 0.11, 0.1, 0.04, 0.11, 0.25, 0.242, this.skeletonDarkMat);
    this.addPart(head, parts, 0.08, 0.06, 0.04, 0, 0.17, 0.242, this.skeletonDarkMat);
    this.addPart(head, parts, 0.26, 0.06, 0.04, 0, 0.09, 0.242, this.skeletonDarkMat);
    group.add(head);

    // Thin legs
    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.12, 0.12]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.72, 0);
      this.addPart(pivot, parts, 0.12, 0.72, 0.12, 0, -0.36, 0, this.skeletonBoneMat);
      group.add(pivot);
      legs.push(pivot);
    }

    // Thin arms (left holds blocky bow raised forward)
    const arms: THREE.Object3D[] = [];
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.31, 1.34, 0);
    leftArm.rotation.x = -Math.PI * 0.46;
    this.addPart(leftArm, parts, 0.11, 0.66, 0.11, 0, -0.33, 0, this.skeletonBoneMat);
    group.add(leftArm);
    arms.push(leftArm);

    const rightArm = new THREE.Group();
    rightArm.position.set(0.31, 1.34, 0);
    rightArm.rotation.x = -Math.PI * 0.46;
    this.addPart(rightArm, parts, 0.11, 0.66, 0.11, 0, -0.33, 0, this.skeletonBoneMat);
    // Blocky wooden bow attached to right hand
    const bow = new THREE.Group();
    bow.position.set(0, -0.58, 0.06);
    bow.rotation.x = Math.PI * 0.46;
    this.addPart(bow, parts, 0.07, 0.46, 0.07, 0, 0, 0.14, this.bowWoodMat);
    this.addPart(bow, parts, 0.07, 0.18, 0.12, 0, 0.28, 0.08, this.bowWoodMat);
    this.addPart(bow, parts, 0.07, 0.18, 0.12, 0, -0.28, 0.08, this.bowWoodMat);
    this.addPart(bow, parts, 0.02, 0.72, 0.02, 0, 0, -0.02, this.bowStringMat);
    rightArm.add(bow);
    group.add(rightArm);
    arms.push(rightArm);

    return { group, head, legs, arms, parts };
  }

  private createVillagerModel(): {
    group: THREE.Group;
    head: THREE.Object3D;
    legs: THREE.Object3D[];
    arms: THREE.Object3D[];
    parts: MobPart[];
  } {
    const group = new THREE.Group();
    const parts: MobPart[] = [];

    // Torso (exact classic default player skin)
    this.addPart(group, parts, 0.5, 0.72, 0.26, 0, 1.08, 0, this.villagerShirtMat);

    // Head with hair cap, back, sideburns, eyes, nose, and smile (+Z forward)
    const head = new THREE.Group();
    head.position.set(0, 1.44, 0);
    this.addPart(head, parts, 0.5, 0.5, 0.5, 0, 0.25, 0, this.villagerSkinMat);
    // Hair top, back, and side bangs
    this.addPart(head, parts, 0.52, 0.14, 0.52, 0, 0.45, 0, this.villagerHairMat);
    this.addPart(head, parts, 0.52, 0.34, 0.14, 0, 0.29, -0.2, this.villagerHairMat);
    this.addPart(head, parts, 0.08, 0.14, 0.44, -0.225, 0.36, -0.02, this.villagerHairMat);
    this.addPart(head, parts, 0.08, 0.14, 0.44, 0.225, 0.36, -0.02, this.villagerHairMat);
    // Eyes
    this.addPart(head, parts, 0.09, 0.07, 0.02, -0.11, 0.26, 0.255, this.villagerEyeWhiteMat);
    this.addPart(head, parts, 0.05, 0.07, 0.025, -0.09, 0.26, 0.258, this.villagerEyePupilMat);
    this.addPart(head, parts, 0.09, 0.07, 0.02, 0.11, 0.26, 0.255, this.villagerEyeWhiteMat);
    this.addPart(head, parts, 0.05, 0.07, 0.025, 0.09, 0.26, 0.258, this.villagerEyePupilMat);
    // Mouth / beard hint
    this.addPart(head, parts, 0.18, 0.05, 0.02, 0, 0.13, 0.255, this.villagerMouthMat);
    group.add(head);

    // Legs (indigo jeans + dark shoes)
    const legs: THREE.Object3D[] = [];
    for (const lx of [-0.125, 0.125]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.72, 0);
      this.addPart(pivot, parts, 0.23, 0.6, 0.23, 0, -0.3, 0, this.villagerPantsMat);
      this.addPart(pivot, parts, 0.235, 0.12, 0.24, 0, -0.66, 0.005, this.villagerShoesMat);
      group.add(pivot);
      legs.push(pivot);
    }

    // Arms (teal short sleeves + skin forearms)
    const arms: THREE.Object3D[] = [];
    for (const ax of [-0.365, 0.365]) {
      const pivot = new THREE.Group();
      pivot.position.set(ax, 1.38, 0);
      this.addPart(pivot, parts, 0.21, 0.22, 0.21, 0, -0.11, 0, this.villagerShirtMat);
      this.addPart(pivot, parts, 0.2, 0.46, 0.2, 0, -0.45, 0, this.villagerSkinMat);
      group.add(pivot);
      arms.push(pivot);
    }

    // Floating Villager nameplate
    const tag = new THREE.Sprite(this.villagerTagMat);
    tag.scale.set(1.5, 0.28, 1);
    tag.position.set(0, 2.24, 0);
    group.add(tag);

    return { group, head, legs, arms, parts };
  }

  public hasSpawnedHome(homeKey: string): boolean {
    return this.spawnedHomeKeys.has(homeKey);
  }

  public spawnMob(
    kind: MobKind,
    x: number,
    y: number,
    z: number,
    home?: { x: number; y: number; z: number; key: string },
  ): void {
    if (home && this.spawnedHomeKeys.has(home.key)) return;
    if (home) this.spawnedHomeKeys.add(home.key);

    const built =
      kind === 'sheep'
        ? this.createSheepModel()
        : kind === 'pig'
          ? this.createPigModel()
          : kind === 'zombie'
            ? this.createZombieModel()
            : kind === 'villager'
              ? this.createVillagerModel()
              : this.createSkeletonModel();

    built.group.position.set(x, y, z);
    const yaw = Math.random() * Math.PI * 2;
    built.group.rotation.y = yaw;
    this.root.add(built.group);

    const maxHealth =
      kind === 'sheep' ? 8 : kind === 'pig' ? 10 : kind === 'zombie' ? 20 : kind === 'villager' ? 20 : 16;
    const halfWidth = kind === 'sheep' || kind === 'pig' ? 0.42 : 0.34;
    const height = kind === 'sheep' ? 1.1 : kind === 'pig' ? 0.95 : 1.9;

    this.mobs.push({
      id: this.nextMobId++,
      kind,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      health: maxHealth,
      maxHealth,
      halfWidth,
      height,
      onGround: false,
      hurtTimer: 0,
      flashActive: false,
      walkPhase: 0,
      aiTimer: 1 + Math.random() * 2.5,
      wanderAngle: yaw,
      wanderMoving: false,
      attackCooldown: 0.8 + Math.random() * 0.6,
      fleeTimer: 0,
      burnTickTimer: 0,
      group: built.group,
      head: built.head,
      legs: built.legs,
      arms: built.arms,
      parts: built.parts,
      homeX: home?.x,
      homeY: home?.y,
      homeZ: home?.z,
      homeKey: home?.key,
    });
  }

  public clear(): void {
    for (const mob of this.mobs) {
      this.root.remove(mob.group);
    }
    this.mobs.length = 0;

    for (const arrow of this.arrows) {
      this.root.remove(arrow.mesh);
    }
    this.arrows.length = 0;
    this.spawnedHomeKeys.clear();
    this.spawnTimer = 1.5;
  }

  public raycastAttack(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
  ): { mobId: number; dist: number; kind: MobKind } | null {
    let best: { mobId: number; dist: number; kind: MobKind } | null = null;
    for (const mob of this.mobs) {
      const dist = rayAABBIntersect(
        origin,
        dir,
        mob.x - mob.halfWidth - 0.08,
        mob.y,
        mob.z - mob.halfWidth - 0.08,
        mob.x + mob.halfWidth + 0.08,
        mob.y + mob.height + 0.06,
        mob.z + mob.halfWidth + 0.08,
        maxDist,
      );
      if (dist !== null && (!best || dist < best.dist)) {
        best = { mobId: mob.id, dist, kind: mob.kind };
      }
    }
    return best;
  }

  public damageMob(mobId: number, amount: number, dirX: number, dirZ: number): boolean {
    const idx = this.mobs.findIndex((m) => m.id === mobId);
    if (idx === -1) return false;
    const mob = this.mobs[idx];

    mob.health -= amount;
    mob.hurtTimer = 0.24;
    this.setMobFlash(mob, true);

    // Knockback
    const len = Math.hypot(dirX, dirZ) || 1;
    mob.vx = (dirX / len) * 6.2;
    mob.vz = (dirZ / len) * 6.2;
    if (mob.onGround) {
      mob.vy = 4.2;
      mob.onGround = false;
    }

    if (mob.kind === 'sheep' || mob.kind === 'pig' || mob.kind === 'villager') {
      mob.fleeTimer = 3.5;
      mob.wanderAngle = Math.atan2(dirX, dirZ);
      mob.wanderMoving = true;
      if (mob.kind === 'villager') this.callbacks.onHurtSound?.();
      else this.callbacks.onSheepSound?.();
    } else {
      this.callbacks.onHurtSound?.();
    }

    if (mob.health <= 0) {
      this.killMobAtIndex(idx);
    }
    return true;
  }

  private setMobFlash(mob: MobEntity, active: boolean): void {
    if (mob.flashActive === active) return;
    mob.flashActive = active;
    for (const part of mob.parts) {
      part.mesh.material = active ? this.hurtMat : part.baseMat;
    }
  }

  private killMobAtIndex(idx: number): void {
    const mob = this.mobs[idx];
    this.root.remove(mob.group);
    this.mobs.splice(idx, 1);

    if (mob.kind === 'sheep') {
      const woolCount = Math.random() < 0.55 ? 1 : 2;
      this.callbacks.onDropItem(ItemId.Wool, woolCount, mob.x, mob.y + 0.5, mob.z);
      this.callbacks.onHitParticles?.(mob.x, mob.y + 0.65, mob.z, 0.94, 0.93, 0.89);
    } else if (mob.kind === 'pig') {
      const porkCount = Math.random() < 0.55 ? 1 : 2;
      this.callbacks.onDropItem(ItemId.Porkchop, porkCount, mob.x, mob.y + 0.45, mob.z);
      this.callbacks.onHitParticles?.(mob.x, mob.y + 0.55, mob.z, 0.94, 0.65, 0.7);
    } else if (mob.kind === 'zombie') {
      this.callbacks.onHitParticles?.(mob.x, mob.y + 1.0, mob.z, 0.36, 0.56, 0.28);
    } else {
      this.callbacks.onHitParticles?.(mob.x, mob.y + 1.0, mob.z, 0.86, 0.85, 0.8);
    }
  }

  private findSurfaceY(wx: number, wz: number): number | null {
    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    for (let y = WORLD_HEIGHT - 3; y >= 2; y--) {
      const b = this.callbacks.getVoxel(bx, y, bz);
      if (isBlockOpaque(b) && b !== BlockId.Leaves) {
        if (
          this.callbacks.getVoxel(bx, y + 1, bz) === BlockId.Air &&
          this.callbacks.getVoxel(bx, y + 2, bz) === BlockId.Air
        ) {
          return y + 1;
        }
        return null;
      }
    }
    return null;
  }

  private countKind(kind: MobKind): number {
    let n = 0;
    for (const m of this.mobs) {
      if (m.kind === kind) n++;
    }
    return n;
  }

  private trySpawnNearPlayer(px: number, pz: number, isNight: boolean): void {
    if (!isNight) {
      if (this.countKind('sheep') < SHEEP_CAP) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 12 + Math.random() * 24;
        const sx = Math.floor(px + Math.cos(angle) * dist) + 0.5;
        const sz = Math.floor(pz + Math.sin(angle) * dist) + 0.5;
        if (this.callbacks.getBiome(sx, sz) === BiomeId.Oak) {
          const sy = this.findSurfaceY(sx, sz);
          if (sy !== null) {
            const ground = this.callbacks.getVoxel(Math.floor(sx), sy - 1, Math.floor(sz));
            if (ground === BlockId.Grass) {
              this.spawnMob('sheep', sx, sy, sz);
            }
          }
        }
      }
      if (this.countKind('pig') < PIG_CAP) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 12 + Math.random() * 24;
        const sx = Math.floor(px + Math.cos(angle) * dist) + 0.5;
        const sz = Math.floor(pz + Math.sin(angle) * dist) + 0.5;
        if (this.callbacks.getBiome(sx, sz) === BiomeId.Oak) {
          const sy = this.findSurfaceY(sx, sz);
          if (sy !== null) {
            const ground = this.callbacks.getVoxel(Math.floor(sx), sy - 1, Math.floor(sz));
            if (ground === BlockId.Grass) {
              this.spawnMob('pig', sx, sy, sz);
            }
          }
        }
      }
    } else {
      const zCount = this.countKind('zombie');
      const sCount = this.countKind('skeleton');
      if (zCount < ZOMBIE_CAP) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 16 + Math.random() * 20;
        const sx = Math.floor(px + Math.cos(angle) * dist) + 0.5;
        const sz = Math.floor(pz + Math.sin(angle) * dist) + 0.5;
        const sy = this.findSurfaceY(sx, sz);
        if (sy !== null) this.spawnMob('zombie', sx, sy, sz);
      }
      if (sCount < SKELETON_CAP && Math.random() < 0.75) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 18 + Math.random() * 22;
        const sx = Math.floor(px + Math.cos(angle) * dist) + 0.5;
        const sz = Math.floor(pz + Math.sin(angle) * dist) + 0.5;
        const sy = this.findSurfaceY(sx, sz);
        if (sy !== null) this.spawnMob('skeleton', sx, sy, sz);
      }
    }
  }

  private hasOverheadCover(wx: number, wy: number, wz: number): boolean {
    const bx = Math.floor(wx);
    const bz = Math.floor(wz);
    for (let y = Math.floor(wy) + 1; y < WORLD_HEIGHT; y++) {
      if (isBlockOpaque(this.callbacks.getVoxel(bx, y, bz))) return true;
    }
    return false;
  }

  private collidesWorld(x: number, y: number, z: number, hw: number, h: number): boolean {
    const minX = Math.floor(x - hw);
    const maxX = Math.floor(x + hw);
    const minY = Math.floor(y + 0.02);
    const maxY = Math.floor(y + h - 0.02);
    const minZ = Math.floor(z - hw);
    const maxZ = Math.floor(z + hw);
    for (let by = minY; by <= maxY; by++) {
      if (by < 0 || by >= WORLD_HEIGHT) continue;
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          const b = this.callbacks.getVoxel(bx, by, bz);
          if (b !== BlockId.Air && b !== BlockId.Sign && b !== BlockId.Rail) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private fireArrow(mob: MobEntity, targetX: number, targetY: number, targetZ: number): void {
    const startX = mob.x;
    const startY = mob.y + 1.38;
    const startZ = mob.z;
    const dx = targetX - startX;
    const dz = targetZ - startZ;
    const horiz = Math.hypot(dx, dz) || 1;
    const speed = 17.5;
    const flightTime = horiz / speed;
    // Slight arc compensation for gravity (10 m/s^2 on arrow)
    const dy = targetY - startY + 0.5 * 10 * flightTime * flightTime * 0.85;
    const dir = new THREE.Vector3(dx, dy, dz).normalize();

    const arrowGroup = new THREE.Group();
    const shaft = new THREE.Mesh(this.unitBox, this.arrowShaftMat);
    shaft.scale.set(0.05, 0.05, 0.68);
    arrowGroup.add(shaft);
    const tip = new THREE.Mesh(this.unitBox, this.arrowTipMat);
    tip.scale.set(0.08, 0.08, 0.14);
    tip.position.z = 0.36;
    arrowGroup.add(tip);
    const fletch = new THREE.Mesh(this.unitBox, this.arrowFletchMat);
    fletch.scale.set(0.14, 0.14, 0.12);
    fletch.position.z = -0.32;
    arrowGroup.add(fletch);

    arrowGroup.position.set(startX, startY, startZ);
    arrowGroup.lookAt(startX + dir.x, startY + dir.y, startZ + dir.z);
    this.root.add(arrowGroup);

    this.arrows.push({
      x: startX,
      y: startY,
      z: startZ,
      vx: dir.x * speed,
      vy: dir.y * speed,
      vz: dir.z * speed,
      age: 0,
      mesh: arrowGroup,
    });
    this.callbacks.onBowSound?.();
  }

  public update(
    dt: number,
    px: number,
    py: number,
    pz: number,
    isNight: boolean,
    isSurvival: boolean,
  ): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = isNight ? 2.6 : 4.2;
      this.trySpawnNearPlayer(px, pz, isNight);
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob = this.mobs[i];
      const dxToP = px - mob.x;
      const dzToP = pz - mob.z;
      const distSq = dxToP * dxToP + dzToP * dzToP;

      if ((mob.kind !== 'villager' && distSq > MOB_DESPAWN_DIST * MOB_DESPAWN_DIST) || mob.y < -12) {
        if (mob.homeKey) this.spawnedHomeKeys.delete(mob.homeKey);
        this.root.remove(mob.group);
        this.mobs.splice(i, 1);
        continue;
      }

      // Hurt flash decay
      if (mob.hurtTimer > 0) {
        mob.hurtTimer -= dt;
        if (mob.hurtTimer <= 0) this.setMobFlash(mob, false);
      }

      // Undead burn in direct sunlight during daytime
      if (!isNight && (mob.kind === 'zombie' || mob.kind === 'skeleton')) {
        if (!this.hasOverheadCover(mob.x, mob.y + mob.height * 0.8, mob.z)) {
          mob.burnTickTimer += dt;
          if (mob.burnTickTimer >= 0.9) {
            mob.burnTickTimer = 0;
            mob.health -= 2;
            mob.hurtTimer = 0.2;
            this.setMobFlash(mob, true);
            this.callbacks.onHitParticles?.(mob.x, mob.y + 1.2, mob.z, 1.0, 0.52, 0.14);
            if (mob.health <= 0) {
              this.killMobAtIndex(i);
              continue;
            }
          }
        } else {
          mob.burnTickTimer = 0;
        }
      }

      const dist = Math.sqrt(distSq) || 0.001;
      let moveX = 0;
      let moveZ = 0;
      let moveSpeed = 0;

      if (mob.kind === 'sheep' || mob.kind === 'pig') {
        if (mob.fleeTimer > 0) {
          mob.fleeTimer -= dt;
          moveSpeed = mob.kind === 'pig' ? 3.2 : 3.4;
          moveX = Math.sin(mob.wanderAngle);
          moveZ = Math.cos(mob.wanderAngle);
          mob.yaw = mob.wanderAngle;
        } else {
          mob.aiTimer -= dt;
          if (mob.aiTimer <= 0) {
            mob.aiTimer = 2 + Math.random() * 3.5;
            mob.wanderMoving = Math.random() < 0.6;
            mob.wanderAngle = Math.random() * Math.PI * 2;
          }
          if (mob.wanderMoving) {
            moveSpeed = mob.kind === 'pig' ? 1.5 : 1.45;
            moveX = Math.sin(mob.wanderAngle);
            moveZ = Math.cos(mob.wanderAngle);
            mob.yaw = mob.wanderAngle;
          }
        }
        // Subtle grazing/sniffing head nod when standing still
        mob.head.rotation.x = mob.wanderMoving ? 0 : Math.sin(performance.now() * 0.002 + mob.id) * 0.2 + 0.14;
      } else if (mob.kind === 'villager') {
        if (mob.fleeTimer > 0) {
          mob.fleeTimer -= dt;
          moveSpeed = 3.0;
          moveX = Math.sin(mob.wanderAngle);
          moveZ = Math.cos(mob.wanderAngle);
          mob.yaw = mob.wanderAngle;
        } else {
          mob.aiTimer -= dt;
          if (mob.aiTimer <= 0) {
            mob.aiTimer = 2.2 + Math.random() * 3.2;
            const hx = mob.homeX ?? mob.x;
            const hz = mob.homeZ ?? mob.z;
            const homeDist = Math.hypot(hx - mob.x, hz - mob.z);
            if (homeDist > 2.4) {
              // Gently head back inside/near the lone house
              mob.wanderAngle = Math.atan2(hx - mob.x, hz - mob.z);
              mob.wanderMoving = true;
            } else {
              mob.wanderMoving = Math.random() < 0.45;
              mob.wanderAngle = Math.random() * Math.PI * 2;
            }
          }
          if (dist < 4.5 && !mob.wanderMoving) {
            // Turn head & body toward nearby player like a classic friendly villager
            mob.yaw = Math.atan2(dxToP, dzToP);
            mob.head.rotation.x = Math.max(-0.35, Math.min(0.35, -((py - mob.y) * 0.15)));
          } else if (mob.wanderMoving) {
            moveSpeed = 1.15;
            moveX = Math.sin(mob.wanderAngle);
            moveZ = Math.cos(mob.wanderAngle);
            mob.yaw = mob.wanderAngle;
            mob.head.rotation.x = 0;
          } else {
            mob.head.rotation.x = 0;
          }
        }
      } else if (mob.kind === 'zombie') {
        if (dist < 32) {
          const toX = dxToP / dist;
          const toZ = dzToP / dist;
          mob.yaw = Math.atan2(toX, toZ);
          if (dist > 1.05) {
            moveSpeed = 2.35;
            moveX = toX;
            moveZ = toZ;
          }
          mob.attackCooldown = Math.max(0, mob.attackCooldown - dt);
          if (
            isSurvival &&
            dist < 1.55 &&
            Math.abs(py - mob.y) < 1.8 &&
            mob.attackCooldown <= 0
          ) {
            mob.attackCooldown = 1.1;
            this.callbacks.onDamagePlayer(3, toX * 5.2, toZ * 5.2);
          }
        }
      } else if (mob.kind === 'skeleton') {
        if (dist < 34) {
          const toX = dxToP / dist;
          const toZ = dzToP / dist;
          mob.yaw = Math.atan2(toX, toZ);
          if (dist > 13.5) {
            moveSpeed = 2.15;
            moveX = toX;
            moveZ = toZ;
          } else if (dist < 6.5) {
            moveSpeed = 1.85;
            moveX = -toX;
            moveZ = -toZ;
          } else {
            // Gentle strafe at preferred range
            const side = mob.id % 2 === 0 ? 1 : -1;
            moveSpeed = 1.1;
            moveX = -toZ * side;
            moveZ = toX * side;
          }
          mob.attackCooldown -= dt;
          if (isSurvival && dist < 24 && mob.attackCooldown <= 0) {
            mob.attackCooldown = 2.2;
            this.fireArrow(mob, px, py + 1.15, pz);
          }
        }
      }

      // Smooth velocity blend (preserving knockback)
      const damping = mob.onGround ? 9 : 2.5;
      mob.vx = THREE.MathUtils.damp(mob.vx, moveX * moveSpeed, damping, dt);
      mob.vz = THREE.MathUtils.damp(mob.vz, moveZ * moveSpeed, damping, dt);

      mob.vy -= MOB_GRAVITY * dt;
      if (mob.vy < -32) mob.vy = -32;

      // Move X & auto-hop 1-block step
      const nx = mob.x + mob.vx * dt;
      if (!this.collidesWorld(nx, mob.y, mob.z, mob.halfWidth, mob.height)) {
        mob.x = nx;
      } else if (mob.onGround && !this.collidesWorld(nx, mob.y + 1.05, mob.z, mob.halfWidth, mob.height)) {
        mob.vy = 8.4;
        mob.onGround = false;
      } else {
        mob.vx = 0;
        if (mob.kind === 'sheep' || mob.kind === 'pig') mob.wanderAngle += Math.PI * 0.7;
      }

      // Move Z & auto-hop 1-block step
      const nz = mob.z + mob.vz * dt;
      if (!this.collidesWorld(mob.x, mob.y, nz, mob.halfWidth, mob.height)) {
        mob.z = nz;
      } else if (mob.onGround && !this.collidesWorld(mob.x, mob.y + 1.05, nz, mob.halfWidth, mob.height)) {
        mob.vy = 8.4;
        mob.onGround = false;
      } else {
        mob.vz = 0;
        if (mob.kind === 'sheep' || mob.kind === 'pig') mob.wanderAngle += Math.PI * 0.7;
      }

      // Move Y
      const ny = mob.y + mob.vy * dt;
      if (!this.collidesWorld(mob.x, ny, mob.z, mob.halfWidth, mob.height)) {
        mob.y = ny;
        mob.onGround = false;
      } else {
        if (mob.vy < 0) {
          mob.y = Math.floor(mob.y + 0.05);
          mob.onGround = true;
        }
        mob.vy = 0;
      }

      // Limb animations
      const horizSpeed = Math.hypot(mob.vx, mob.vz);
      if (horizSpeed > 0.25 && mob.onGround) {
        mob.walkPhase += horizSpeed * dt * 3.8;
      } else {
        mob.walkPhase = 0;
      }
      const swing = Math.sin(mob.walkPhase) * (horizSpeed > 0.25 ? 0.55 : 0);
      for (let li = 0; li < mob.legs.length; li++) {
        const sign = li % 2 === 0 ? 1 : -1;
        mob.legs[li].rotation.x = swing * sign;
      }
      if (mob.kind === 'villager') {
        for (let ai = 0; ai < mob.arms.length; ai++) {
          const sign = ai % 2 === 0 ? -1 : 1;
          mob.arms[ai].rotation.x = swing * sign * 0.85;
        }
      }

      mob.group.position.set(mob.x, mob.y, mob.z);
      mob.group.rotation.y = mob.yaw;
    }

    // Update Skeleton arrows
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.age += dt;
      a.vy -= 10 * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.z += a.vz * dt;

      if (a.age > 5) {
        this.root.remove(a.mesh);
        this.arrows.splice(i, 1);
        continue;
      }

      // World block hit
      const b = this.callbacks.getVoxel(Math.floor(a.x), Math.floor(a.y), Math.floor(a.z));
      if (isBlockOpaque(b)) {
        this.root.remove(a.mesh);
        this.arrows.splice(i, 1);
        continue;
      }

      // Player hit check
      if (
        isSurvival &&
        a.x >= px - PLAYER_HALF_WIDTH - 0.12 &&
        a.x <= px + PLAYER_HALF_WIDTH + 0.12 &&
        a.z >= pz - PLAYER_HALF_WIDTH - 0.12 &&
        a.z <= pz + PLAYER_HALF_WIDTH + 0.12 &&
        a.y >= py &&
        a.y <= py + PLAYER_HEIGHT
      ) {
        const len = Math.hypot(a.vx, a.vz) || 1;
        this.callbacks.onDamagePlayer(2, (a.vx / len) * 3.8, (a.vz / len) * 3.8);
        this.root.remove(a.mesh);
        this.arrows.splice(i, 1);
        continue;
      }

      a.mesh.position.set(a.x, a.y, a.z);
      a.mesh.lookAt(a.x + a.vx, a.y + a.vy, a.z + a.vz);
    }
  }

  public dispose(): void {
    this.clear();
    this.unitBox.dispose();
    this.hurtMat.dispose();
    this.sheepWoolMat.dispose();
    this.sheepSkinMat.dispose();
    this.sheepHoofMat.dispose();
    this.pigSkinMat.dispose();
    this.pigSnoutMat.dispose();
    this.pigHoofMat.dispose();
    this.eyeDarkMat.dispose();
    this.zombieSkinMat.dispose();
    this.zombieShirtMat.dispose();
    this.zombiePantsMat.dispose();
    this.skeletonBoneMat.dispose();
    this.skeletonDarkMat.dispose();
    this.bowWoodMat.dispose();
    this.bowStringMat.dispose();
    this.arrowShaftMat.dispose();
    this.arrowTipMat.dispose();
    this.arrowFletchMat.dispose();
    this.villagerSkinMat.dispose();
    this.villagerHairMat.dispose();
    this.villagerShirtMat.dispose();
    this.villagerPantsMat.dispose();
    this.villagerShoesMat.dispose();
    this.villagerEyeWhiteMat.dispose();
    this.villagerEyePupilMat.dispose();
    this.villagerMouthMat.dispose();
    this.villagerTagTex.dispose();
    this.villagerTagMat.dispose();
  }
}
