import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VoxelAudio } from './audio';
import {
  BED_HEIGHT,
  buildChunkGeometry,
  buildItemBlockGeometry,
  CUSHION_HEIGHT,
  getBedOffset,
  getDoorBounds,
  getSlabBounds,
} from './chunkMesher';
import { MobManager } from './mobs';
import {
  buildSculptureGeometry,
  cloneSculptureState,
  createDefaultSculpture,
  createSculptureMaterial,
  decodeSculpturePayload,
  deserializeSculpture,
  encodeSculptureB64,
  encodeSculptureColorsB64,
  isDefaultSculpture,
  SculptureState,
  serializeSculpture,
} from './sculpture';
import {
  RemoteBlockEdit,
  RemotePlayerState,
  RemoteSculptureEdit,
  RemoteSignEdit,
} from '../firebase/multiplayerService';
import { RemotePlayerRenderer } from './remotePlayers';
import {
  ArmorSlotKey,
  BASE_FOV,
  BIOME_LABELS,
  BiomeId,
  BlockId,
  blockToItemId,
  CHUNK_SIZE,
  CREATIVE_PALETTE,
  FLY_SPEED,
  FLY_SPRINT_SPEED,
  getBlockBreakTime,
  GRAVITY,
  HOTBAR_SIZE,
  INVENTORY_SIZE,
  InventorySlot,
  isBedBlock,
  isDoorBlock,
  isSlabBlock,
  isStairBlock,
  ITEM_DEFS,
  ItemId,
  JUMP_SPEED,
  makeSlot,
  MAX_CHUNKS_PER_FRAME,
  MAX_HEALTH,
  MAX_HUNGER,
  PLAYER_EYE_HEIGHT,
  PLAYER_HALF_WIDTH,
  PLAYER_HEIGHT,
  PLAYER_REACH,
  PlayMode,
  RENDER_RADIUS_CHUNKS,
  SPRINT_FOV,
  SPRINT_SPEED,
  VOID_RESPAWN_Y,
  WALK_SPEED,
  WORLD_HEIGHT,
  Y_COORDINATE_OFFSET,
} from './constants';
import {
  CRAFTING_RECIPES,
  FURNACE_SMELT_SECONDS,
  getFuelBurnSeconds,
  getSmeltResult,
  matchCraftingRecipe,
} from './crafting';
import {
  createSignMesh,
  disposeSignMesh,
  PlacedSignData,
  signKey,
  updateSignLines,
} from './signs';
import { createVoxelTextureAtlas, ItemIcons, VoxelTextureBundle } from './textures';
import { WorldGenerator, voxelIndex } from './worldGen';

export type GameMode = 'menu' | 'playing' | 'paused';
export type UiScreen =
  | 'none'
  | 'inventory'
  | 'crafting_table'
  | 'creative_menu'
  | 'sign_editor'
  | 'furnace'
  | 'chest'
  | 'sculpture_editor';

export interface HudSnapshot {
  mode: GameMode;
  uiScreen: UiScreen;
  playMode: PlayMode;
  pointerLocked: boolean;
  seed: number;
  selectedSlot: number;
  slots: Array<InventorySlot | null>; // 0..8 = hotbar, 9..35 = backpack
  craftGrid: Array<InventorySlot | null>; // length 4 (2x2) or 9 (3x3)
  craftGridSize: 2 | 3;
  craftResult: InventorySlot | null;
  furnaceInput: InventorySlot | null;
  furnaceFuel: InventorySlot | null;
  furnaceOutput: InventorySlot | null;
  furnaceBurnRatio: number;
  furnaceSmeltRatio: number;
  chestSlots: Array<InventorySlot | null>;
  ridingCart: boolean;
  heldStack: InventorySlot | null;
  inventoryOpen: boolean;
  editingSignKey: string | null;
  editingSignLines: [string, string, string, string];
  editingSculptureKey: string | null;
  logCount: number;
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  hurtFlash: number;
  autoJump: boolean;
  biome: BiomeId;
  biomeLabel: string;
  x: number;
  y: number; // Coordinate datum where internal y=32 equals display Y=0
  z: number;
  flying: boolean;
  soundEnabled: boolean;
  fps: number;
  hasTarget: boolean;
  targetBlock: BlockId;
  miningProgress: number; // 0..1 while holding left click in Survival
  isMining: boolean;
  swingSeq: number;
  contextLost: boolean;
  isNight: boolean;
  bedMessage: string;
  crouching: boolean;
  armorSlots: Record<ArmorSlotKey, InventorySlot | null>;
  armorDefense: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onIconsReady: (icons: ItemIcons) => void;
  onLocalBlockEdit?: (x: number, y: number, z: number, blockId: BlockId, meta: number) => void;
  onLocalSignEdit?: (
    x: number,
    y: number,
    z: number,
    lines: [string, string, string, string],
    yaw: number,
    wallMounted: boolean,
  ) => void;
  onLocalSignDelete?: (x: number, y: number, z: number) => void;
  onLocalSculptureEdit?: (
    x: number,
    y: number,
    z: number,
    voxelsB64: string,
    colorsB64: string,
    palette: string[],
  ) => void;
  onLocalSculptureDelete?: (x: number, y: number, z: number) => void;
}

interface ChunkData {
  cx: number;
  cz: number;
  key: string;
  voxels: Uint8Array;
  biomes: Uint8Array;
  heights: Uint8Array;
  mesh: THREE.Mesh | null;
  dirty: boolean;
}

interface RaycastHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  blockId: BlockId;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  r: number;
  g: number;
  b: number;
}

interface DroppedItem {
  id: number;
  itemId: ItemId;
  count: number;
  durability?: number;
  sculptureData?: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  pickupDelay: number;
  mesh: THREE.Mesh;
}

interface FurnaceState {
  wx: number;
  wy: number;
  wz: number;
  input: InventorySlot | null;
  fuel: InventorySlot | null;
  output: InventorySlot | null;
  burnTime: number;
  maxBurnTime: number;
  smeltProgress: number;
  lit: boolean;
}

interface MinecartEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  group: THREE.Group;
}

function hasMetaBlock(blockId: BlockId): boolean {
  return (
    isSlabBlock(blockId) ||
    isStairBlock(blockId) ||
    isDoorBlock(blockId) ||
    isBedBlock(blockId) ||
    blockId === BlockId.Furnace ||
    blockId === BlockId.Chest ||
    blockId === BlockId.Rail
  );
}

// Pre-allocated math helpers (zero GC inside animation loop)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _tmpColorA = new THREE.Color();
const _tmpColorB = new THREE.Color();
const _tmpColorC = new THREE.Color();

const MAX_PARTICLES = 96;
const MAX_DROPPED_ITEMS = 64;
const DROPPED_ITEM_SIZE = 0.28;
const DROPPED_ITEM_MAX_AGE = 120;
const CLOUD_COUNT = 54;
const SKY_HORIZON_HEX = 0xc3ddf6;
const SKY_ZENITH_HEX = 0x4586dc;
const SKY_VOID_HEX = 0x283448;
const NIGHT_HORIZON_HEX = 0x111a2e;
const NIGHT_ZENITH_HEX = 0x070d1a;
const NIGHT_VOID_HEX = 0x04070e;
const DUSK_HORIZON_HEX = 0xe88d55;
const DAY_CYCLE_SECONDS = 240;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

function createEmptyInventory(): Array<InventorySlot | null> {
  return Array.from({ length: INVENTORY_SIZE }, () => null);
}

function createCreativeInventory(): Array<InventorySlot | null> {
  const slots = createEmptyInventory();
  // Put classic starter blocks & tools on hotbar + rest in backpack
  for (let i = 0; i < Math.min(CREATIVE_PALETTE.length, INVENTORY_SIZE); i++) {
    slots[i] = makeSlot(CREATIVE_PALETTE[i], 1);
  }
  return slots;
}

function cloneSlots(slots: Array<InventorySlot | null>): Array<InventorySlot | null> {
  return slots.map((slot) => (slot ? { ...slot } : null));
}

interface LootEntry {
  itemId: ItemId;
  min: number;
  max: number;
  weight: number;
  unique?: boolean;
}

const HOUSE_FOOD_LOOT: LootEntry[] = [
  { itemId: ItemId.Porkchop, min: 2, max: 5, weight: 6 },
  { itemId: ItemId.CookedPorkchop, min: 1, max: 4, weight: 5 },
];

const HOUSE_LOOT_TABLE: LootEntry[] = [
  { itemId: ItemId.Wood, min: 6, max: 20, weight: 10 },
  { itemId: ItemId.Log, min: 3, max: 10, weight: 8 },
  { itemId: ItemId.Stick, min: 4, max: 12, weight: 8 },
  { itemId: ItemId.Coal, min: 2, max: 10, weight: 9 },
  { itemId: ItemId.RawIron, min: 1, max: 5, weight: 7 },
  { itemId: ItemId.IronIngot, min: 1, max: 4, weight: 5 },
  { itemId: ItemId.Wool, min: 2, max: 6, weight: 6 },
  { itemId: ItemId.Clay, min: 3, max: 10, weight: 5 },
  { itemId: ItemId.Porkchop, min: 1, max: 4, weight: 5 },
  { itemId: ItemId.CookedPorkchop, min: 1, max: 3, weight: 4 },
  { itemId: ItemId.Rail, min: 4, max: 12, weight: 4 },
  { itemId: ItemId.Sign, min: 1, max: 3, weight: 4 },
  { itemId: ItemId.Cushion, min: 1, max: 3, weight: 3 },
  { itemId: ItemId.OakDoor, min: 1, max: 2, weight: 3 },
  { itemId: ItemId.StonePickaxe, min: 1, max: 1, weight: 3, unique: true },
  { itemId: ItemId.StoneSword, min: 1, max: 1, weight: 3, unique: true },
  { itemId: ItemId.StoneAxe, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.StoneShovel, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.IronAxe, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.IronShovel, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.IronHoe, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.IronHelmet, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.IronChestplate, min: 1, max: 1, weight: 1, unique: true },
  { itemId: ItemId.IronLeggings, min: 1, max: 1, weight: 1, unique: true },
  { itemId: ItemId.IronBoots, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.Minecart, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.Bed, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.Furnace, min: 1, max: 1, weight: 2, unique: true },
  { itemId: ItemId.Sculpture, min: 1, max: 1, weight: 2, unique: true },
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeightedLoot(entries: LootEntry[], rng: () => number, used: Set<ItemId>): LootEntry | null {
  const pool = entries.filter((e) => !used.has(e.itemId));
  if (pool.length === 0) return null;
  let total = 0;
  for (const e of pool) total += e.weight;
  let roll = rng() * total;
  for (const e of pool) {
    roll -= e.weight;
    if (roll <= 0) return e;
  }
  return pool[pool.length - 1];
}

function populateHouseChestLoot(
  chestSlots: Array<InventorySlot | null>,
  worldSeed: number,
  sessionSalt: number,
  wx: number,
  wy: number,
  wz: number,
): void {
  const h =
    Math.imul(worldSeed | 0, 1597334677) ^
    Math.imul(sessionSalt | 0, 2246822519) ^
    Math.imul(wx | 0, 374761393) ^
    Math.imul(wy | 0, 668265263) ^
    Math.imul(wz | 0, 2147483647);
  const rng = mulberry32(h);

  const slotOrder = Array.from({ length: chestSlots.length }, (_, i) => i);
  for (let i = slotOrder.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = slotOrder[i];
    slotOrder[i] = slotOrder[j];
    slotOrder[j] = tmp;
  }

  const stackCount = 4 + Math.floor(rng() * 5); // 4..8 distinct stacks per chest
  const usedItems = new Set<ItemId>();
  let slotCursor = 0;

  // Guarantee at least one food stack per house chest
  const food = pickWeightedLoot(HOUSE_FOOD_LOOT, rng, usedItems);
  if (food && slotCursor < slotOrder.length) {
    usedItems.add(food.itemId);
    const maxStack = ITEM_DEFS[food.itemId].maxStack;
    const count = Math.min(maxStack, food.min + Math.floor(rng() * (food.max - food.min + 1)));
    chestSlots[slotOrder[slotCursor++]] = makeSlot(food.itemId, count);
  }

  while (slotCursor < stackCount && slotCursor < slotOrder.length) {
    const pick = pickWeightedLoot(HOUSE_LOOT_TABLE, rng, usedItems);
    if (!pick) break;
    usedItems.add(pick.itemId);
    const maxStack = ITEM_DEFS[pick.itemId].maxStack;
    const count = pick.unique
      ? 1
      : Math.min(maxStack, pick.min + Math.floor(rng() * (pick.max - pick.min + 1)));
    chestSlots[slotOrder[slotCursor++]] = makeSlot(pick.itemId, count);
  }
}

function isContextSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSafeWebGLRenderer(): THREE.WebGLRenderer {
  const attempts: THREE.WebGLRendererParameters[] = [
    { antialias: true, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
    { antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
    { antialias: false },
  ];
  let lastError: unknown = null;
  for (const params of attempts) {
    try {
      const renderer = new THREE.WebGLRenderer(params);
      const gl = renderer.getContext();
      if (gl && !gl.isContextLost()) {
        return renderer;
      }
      renderer.dispose();
    } catch (err) {
      lastError = err;
    }
  }
  const detail = lastError instanceof Error ? ` (${lastError.message})` : '';
  throw new Error(`WebGL could not be initialized on this browser or device${detail}.`);
}

export class JohnnyCraftEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly envRenderTarget: THREE.WebGLRenderTarget | null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: VoxelTextureBundle;
  private readonly chunkMaterial: THREE.MeshStandardMaterial;
  private readonly worldGroup: THREE.Group;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunGroup: THREE.Group;
  private readonly moonGroup: THREE.Group;
  private readonly starPoints: THREE.Points;
  private readonly starMaterial: THREE.PointsMaterial;
  private readonly cloudsMesh: THREE.InstancedMesh;
  private readonly cloudsMat: THREE.MeshStandardMaterial;
  private readonly skyDome: THREE.Mesh;
  private readonly skyUniforms: {
    uHorizon: { value: THREE.Color };
    uZenith: { value: THREE.Color };
    uVoid: { value: THREE.Color };
  };
  private readonly highlightBox: THREE.LineSegments;
  private readonly crackMesh: THREE.Mesh;
  private readonly crackMaterial: THREE.MeshBasicMaterial;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly audio: VoxelAudio;

  // Shared 3D sign resources
  private readonly signGroupRoot: THREE.Group;
  private readonly signWoodMat: THREE.MeshStandardMaterial;
  private readonly signBoardGeo: THREE.BoxGeometry;
  private readonly signPostGeo: THREE.BoxGeometry;
  private readonly signFaceGeo: THREE.PlaneGeometry;
  private readonly signs = new Map<string, PlacedSignData>();
  private readonly sculptureGroupRoot: THREE.Group;
  private readonly sculptureMaterial: THREE.MeshStandardMaterial;
  private readonly sculptures = new Map<string, SculptureState>();
  private readonly sculptureMeshes = new Map<string, THREE.Mesh>();
  private activeSculptureKey: string | null = null;
  private readonly dirtySculptureKeys = new Set<string>();
  private sculptureFlushTimer: number | null = null;
  private isMultiplayer = false;
  private readonly furnaces = new Map<string, FurnaceState>();
  private activeFurnaceKey: string | null = null;
  private readonly chests = new Map<string, Array<InventorySlot | null>>();
  private activeChestKey: string | null = null;
  private readonly initializedHouses = new Set<string>();
  private lootSessionSalt = Math.floor(Math.random() * 0xffffffff);

  // Shared 3D minecart resources
  private readonly minecartGroupRoot: THREE.Group;
  private readonly minecartOuterMat: THREE.MeshStandardMaterial;
  private readonly minecartInnerMat: THREE.MeshStandardMaterial;
  private readonly minecartWheelMat: THREE.MeshStandardMaterial;
  private readonly minecarts: MinecartEntity[] = [];
  private nextMinecartId = 1;
  private ridingCartId: number | null = null;

  private worldGen: WorldGenerator;
  private readonly chunks = new Map<string, ChunkData>();
  private readonly blockMeta = new Map<string, number>();
  private readonly pendingBlockEdits = new Map<string, RemoteBlockEdit>();
  private readonly remotePlayers = new RemotePlayerRenderer();
  private readonly mobs: MobManager;
  private readonly particles: Particle[] = [];
  private readonly droppedItems: DroppedItem[] = [];
  private readonly itemBlockGeos = new Map<BlockId, THREE.BufferGeometry>();
  private readonly spritePlaneGeo: THREE.PlaneGeometry;
  private readonly itemSpriteMats = new Map<ItemId, THREE.MeshBasicMaterial>();
  private nextDroppedItemId = 1;
  private readonly cloudData: Array<{ x: number; y: number; z: number; sx: number; sz: number; speed: number }> = [];

  private mode: GameMode = 'menu';
  private uiScreen: UiScreen = 'none';
  private playMode: PlayMode = 'survival';
  private pointerLocked = false;
  private contextLost = false;
  private selectedSlot = 0;
  private slots: Array<InventorySlot | null> = createEmptyInventory();
  private survivalSlots: Array<InventorySlot | null> = createEmptyInventory();
  private creativeSlots: Array<InventorySlot | null> = createCreativeInventory();
  private armorSlots: Record<ArmorSlotKey, InventorySlot | null> = {
    helmet: null,
    chestplate: null,
    leggings: null,
    boots: null,
  };
  private craftGrid: Array<InventorySlot | null> = Array.from({ length: 4 }, () => null);
  private craftGridSize: 2 | 3 = 2;
  private heldStack: InventorySlot | null = null;
  private heldOrigin: { area: 'inv' | 'craft' | 'creative'; index: number } | null = null;
  private editingSignKey: string | null = null;
  private editingSignLines: [string, string, string, string] = ['', '', '', ''];

  private health = MAX_HEALTH;
  private hunger = MAX_HUNGER;
  private hungerExhaustion = 0;
  private hungerRegenTimer = 0;
  private hungerStarveTimer = 0;
  private hurtFlash = 0;
  private autoJump = true;
  private autoJumpCooldown = 0;
  private flying = false;
  private lastSpaceTap = 0;
  private crouching = false;
  private currentEyeHeight = PLAYER_EYE_HEIGHT;

  // Dedicated mobile/tablet virtual touch input state
  private touchMoveFwd = 0;
  private touchMoveRight = 0;
  private touchJumpHeld = false;
  private touchCrouchActive = false;
  private touchBreakHeld = false;

  // Day/night & bed respawn state
  private timeOfDay = 0.12;
  private isNightState = false;
  private bedSpawnPoint: { x: number; y: number; z: number } | null = null;
  private bedMessage = '';
  private bedMessageTimer = 0;

  // Mining state (Survival timed mining with crack overlay + durability)
  private isMouseLeftDown = false;
  private miningTargetKey = '';
  private miningProgress = 0;
  private miningHitSoundTimer = 0;
  private swingSeq = 0;
  private breakCooldown = 0;

  // Player kinematic state
  private px = 0.5;
  private py = 36;
  private pz = 0.5;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private peakFallSpeed = 0;
  private yaw = 0;
  private pitch = -0.08;
  private onGround = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private bobPhase = 0;
  private stepDist = 0;
  private menuOrbitAngle = 0;

  private currentTarget: RaycastHit | null = null;

  // Input tracking
  private readonly keys = new Set<string>();
  private isDraggingLook = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownBtn = -1;

  // Loop & performance tracking
  private frameId = 0;
  private isDisposed = false;
  private lastTimeMs = 0;
  private lastHudMs = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private lastPlayerChunkX = Number.NaN;
  private lastPlayerChunkZ = Number.NaN;

  // Bound event listeners
  private readonly handleResizeBound: () => void;
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleMouseMoveBound: (e: MouseEvent) => void;
  private readonly handleMouseDownBound: (e: MouseEvent) => void;
  private readonly handleMouseUpBound: (e: MouseEvent) => void;
  private readonly handleWheelBound: (e: WheelEvent) => void;
  private readonly handleContextMenuBound: (e: MouseEvent) => void;
  private readonly handlePointerLockChangeBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;
  private readonly handleBlurBound: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, initialSeed = 42069) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new VoxelAudio();
    this.renderer = createSafeWebGLRenderer();
    this.isSoftwareGl = isContextSoftwareGl(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(
      Math.max(1, container.clientWidth || window.innerWidth),
      Math.max(1, container.clientHeight || window.innerHeight),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY_HORIZON_HEX);
    this.scene.fog = new THREE.FogExp2(SKY_HORIZON_HEX, 0.0088);

    this.envRenderTarget = null;
    if (!this.isSoftwareGl) {
      let pmremGenerator: THREE.PMREMGenerator | null = null;
      let envScene: RoomEnvironment | null = null;
      try {
        pmremGenerator = new THREE.PMREMGenerator(this.renderer);
        envScene = new RoomEnvironment();
        this.envRenderTarget = pmremGenerator.fromScene(envScene, 0.04);
        this.scene.environment = this.envRenderTarget.texture;
      } catch {
        // Skip IBL when float/half-float render targets are unsupported
      } finally {
        envScene?.dispose();
        pmremGenerator?.dispose();
      }
    }

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(BASE_FOV, aspect, 0.1, 320);
    this.camera.rotation.order = 'YXZ';

    this.hemiLight = new THREE.HemisphereLight(0x9ed1ff, 0x7b6d52, 0.92);
    this.hemiLight.position.set(0, 80, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d4, 1.85);
    this.sunLight.position.set(52, 86, 38);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    const d = 64;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const skyCreated = this.createSkyDome();
    this.skyDome = skyCreated.dome;
    this.skyUniforms = skyCreated.uniforms;
    this.scene.add(this.skyDome);

    this.sunGroup = this.createBlockySun();
    this.scene.add(this.sunGroup);

    this.moonGroup = this.createBlockyMoon();
    this.scene.add(this.moonGroup);

    const starsCreated = this.createStars();
    this.starPoints = starsCreated.points;
    this.starMaterial = starsCreated.material;
    this.scene.add(this.starPoints);

    this.cloudsMesh = this.createClouds();
    this.cloudsMat = this.cloudsMesh.material as THREE.MeshStandardMaterial;
    this.scene.add(this.cloudsMesh);

    this.textures = createVoxelTextureAtlas(this.renderer.capabilities.getMaxAnisotropy());
    this.callbacks.onIconsReady(this.textures.icons);

    this.chunkMaterial = new THREE.MeshStandardMaterial({
      map: this.textures.atlasTexture,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
    });

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // Shared 3D sign resources
    this.signGroupRoot = new THREE.Group();
    this.scene.add(this.signGroupRoot);
    this.sculptureGroupRoot = new THREE.Group();
    this.scene.add(this.sculptureGroupRoot);
    this.sculptureMaterial = createSculptureMaterial();
    this.minecartGroupRoot = new THREE.Group();
    this.scene.add(this.minecartGroupRoot);
    this.minecartOuterMat = new THREE.MeshStandardMaterial({
      color: 0x8a929c,
      roughness: 0.48,
      metalness: 0.55,
    });
    this.minecartInnerMat = new THREE.MeshStandardMaterial({
      color: 0x3d4249,
      roughness: 0.72,
      metalness: 0.35,
    });
    this.minecartWheelMat = new THREE.MeshStandardMaterial({
      color: 0x26292e,
      roughness: 0.65,
      metalness: 0.6,
    });
    this.scene.add(this.remotePlayers.root);
    this.mobs = new MobManager(
      {
        getVoxel: (wx, y, wz) => this.getVoxel(wx, y, wz),
        getBiome: (wx, wz) => this.worldGen.getBiomeAt(wx, wz),
        onDamagePlayer: (amount, knockX, knockZ) => {
          if (this.playMode === 'survival' && this.mode === 'playing') {
            this.vx += knockX;
            this.vz += knockZ;
            if (this.onGround) {
              this.vy = Math.max(this.vy, 3.6);
              this.onGround = false;
            }
            this.applyDamage(amount);
          }
        },
        onDropItem: (itemId, count, x, y, z) => {
          this.spawnDroppedItem(
            itemId,
            count,
            x,
            y,
            z,
            (Math.random() - 0.5) * 1.6,
            2.6,
            (Math.random() - 0.5) * 1.6,
            0.35,
          );
        },
        onHitParticles: (x, y, z, r, g, b) => this.spawnMobBurst(x, y, z, r, g, b),
        onHurtSound: () => this.audio.playHurt(),
        onSheepSound: () => this.audio.playStep(BlockId.Wool, BiomeId.Oak),
        onBowSound: () => this.audio.playJump(),
      },
      this.isSoftwareGl,
    );
    this.scene.add(this.mobs.root);
    this.signWoodMat = new THREE.MeshStandardMaterial({
      color: 0x9b7040,
      roughness: 0.92,
      metalness: 0.0,
    });
    this.signBoardGeo = new THREE.BoxGeometry(0.92, 0.46, 0.08);
    this.signPostGeo = new THREE.BoxGeometry(0.1, 0.5, 0.06);
    this.signFaceGeo = new THREE.PlaneGeometry(0.88, 0.42);
    this.spritePlaneGeo = new THREE.PlaneGeometry(0.38, 0.38);

    // Block highlight wireframe
    const boxGeo = new THREE.BoxGeometry(1.008, 1.008, 1.008);
    const edgesGeo = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    const edgesMat = new THREE.LineBasicMaterial({
      color: 0x16181c,
      transparent: true,
      opacity: 0.72,
    });
    this.highlightBox = new THREE.LineSegments(edgesGeo, edgesMat);
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    // Block break darkening gradient overlay (smoothly fades to pure black before breaking)
    this.crackMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), this.crackMaterial);
    this.crackMesh.renderOrder = 2;
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);

    const pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    this.particleMesh.setColorAt(0, _color);
    this.scene.add(this.particleMesh);

    this.worldGen = new WorldGenerator(initialSeed);
    this.resetWorld(initialSeed);

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Shaders will compile lazily on first draw if precompilation is unsupported
      }
    }

    this.handleResizeBound = this.handleResize.bind(this);
    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleMouseMoveBound = this.handleMouseMove.bind(this);
    this.handleMouseDownBound = this.handleMouseDown.bind(this);
    this.handleMouseUpBound = this.handleMouseUp.bind(this);
    this.handleWheelBound = this.handleWheel.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.handlePointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.emitHud();
    };
    this.handleContextRestoredBound = () => {
      this.contextLost = false;
      this.emitHud();
    };
    this.handleBlurBound = () => {
      this.keys.clear();
      this.isDraggingLook = false;
      this.isMouseLeftDown = false;
      this.resetMining();
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    window.addEventListener('wheel', this.handleWheelBound, { passive: true });
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('pointerlockchange', this.handlePointerLockChangeBound);

    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.handleMouseDownBound);
    dom.addEventListener('contextmenu', this.handleContextMenuBound);
    dom.addEventListener('webglcontextlost', this.handleContextLostBound);
    dom.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.emitHud();
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private createSkyDome(): {
    dome: THREE.Mesh;
    uniforms: {
      uHorizon: { value: THREE.Color };
      uZenith: { value: THREE.Color };
      uVoid: { value: THREE.Color };
    };
  } {
    const geo = new THREE.SphereGeometry(260, 24, 16);
    const uniforms = {
      uHorizon: { value: new THREE.Color(SKY_HORIZON_HEX) },
      uZenith: { value: new THREE.Color(SKY_ZENITH_HEX) },
      uVoid: { value: new THREE.Color(SKY_VOID_HEX) },
    };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uHorizon;
        uniform vec3 uZenith;
        uniform vec3 uVoid;
        varying vec3 vWorldDir;
        void main() {
          float y = vWorldDir.y;
          vec3 sky;
          if (y >= 0.0) {
            float t = pow(max(y, 0.0001), 0.58);
            sky = mix(uHorizon, uZenith, t);
          } else {
            float t = pow(max(-y, 0.0001), 0.72);
            sky = mix(uHorizon, uVoid, t);
          }
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(geo, mat);
    dome.renderOrder = -10;
    return { dome, uniforms };
  }

  private createBlockySun(): THREE.Group {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: 0xfff8db, fog: false, depthWrite: false }),
    );
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 34),
      new THREE.MeshBasicMaterial({
        color: 0xffe8a8,
        transparent: true,
        opacity: 0.28,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.position.z = -0.2;
    group.add(halo);
    group.add(core);
    return group;
  }

  private createBlockyMoon(): THREE.Group {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 15),
      new THREE.MeshBasicMaterial({ color: 0xe6eeff, fog: false, depthWrite: false }),
    );
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 28),
      new THREE.MeshBasicMaterial({
        color: 0x8fb0ef,
        transparent: true,
        opacity: 0.24,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.position.z = -0.2;
    group.add(halo);
    group.add(core);
    return group;
  }

  private createStars(): { points: THREE.Points; material: THREE.PointsMaterial } {
    const count = 480;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random stars on upper dome
      const h1 = Math.sin(i * 91.3458 + 1.2) * 43758.5453;
      const h2 = Math.sin(i * 47.7123 + 3.7) * 43758.5453;
      const h3 = Math.sin(i * 15.1937 + 7.1) * 43758.5453;
      const u = h1 - Math.floor(h1);
      const v = h2 - Math.floor(h2);
      const r = 220 + (h3 - Math.floor(h3)) * 20;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(0.05 + v * 0.95);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xeef4ff,
      size: 1.8,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, material);
    points.renderOrder = -9;
    return { points, material };
  }

  private createClouds(): THREE.InstancedMesh {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf6f9fc,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      emissive: 0xdcebf7,
      emissiveIntensity: 0.22,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, CLOUD_COUNT);
    mesh.frustumCulled = false;

    for (let i = 0; i < CLOUD_COUNT; i++) {
      const h1 = Math.sin(i * 12.9898) * 43758.5453;
      const h2 = Math.sin(i * 78.233) * 43758.5453;
      const h3 = Math.sin(i * 45.164) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const r2 = h2 - Math.floor(h2);
      const r3 = h3 - Math.floor(h3);

      const x = (r1 - 0.5) * 320;
      const y = 72 + (i % 3) * 2.2;
      const z = (r2 - 0.5) * 320;
      const sx = 10 + Math.floor(r3 * 16);
      const sz = 6 + Math.floor(((r1 + r2) * 0.5) * 12);
      const speed = 1.4 + r3 * 0.9;

      this.cloudData.push({ x, y, z, sx, sz, speed });
      _dummy.position.set(x, y, z);
      _dummy.scale.set(sx, 2.4, sz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    return mesh;
  }

  private updateCloudMatrices(dt: number): void {
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const c = this.cloudData[i];
      c.x += c.speed * dt;
      if (c.x > this.px + 170) c.x -= 340;
      if (c.x < this.px - 170) c.x += 340;
      if (c.z > this.pz + 170) c.z -= 340;
      if (c.z < this.pz - 170) c.z += 340;

      _dummy.position.set(c.x, c.y, c.z);
      _dummy.scale.set(c.sx, 2.4, c.sz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      this.cloudsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.cloudsMesh.instanceMatrix.needsUpdate = true;
  }

  private clearChunks(): void {
    for (const chunk of this.chunks.values()) {
      if (chunk.mesh) {
        this.worldGroup.remove(chunk.mesh);
        chunk.mesh.geometry.dispose();
        chunk.mesh = null;
      }
    }
    this.chunks.clear();
  }

  private clearSigns(): void {
    for (const sign of this.signs.values()) {
      this.signGroupRoot.remove(sign.group);
      disposeSignMesh(sign);
    }
    this.signs.clear();
  }

  private sculptureStorageKey(): string {
    return `johnnycraft_sculptures_${this.worldGen.seed}`;
  }

  private saveSculpturesToLocalStorage(): void {
    if (this.isMultiplayer) return;
    try {
      const payload: Record<string, string> = {};
      for (const [key, state] of this.sculptures) {
        payload[key] = serializeSculpture(state);
      }
      if (Object.keys(payload).length === 0) {
        localStorage.removeItem(this.sculptureStorageKey());
      } else {
        localStorage.setItem(this.sculptureStorageKey(), JSON.stringify(payload));
      }
    } catch {
      // Ignore storage quota or sandbox errors
    }
  }

  private loadSculpturesFromLocalStorage(): void {
    if (this.isMultiplayer) return;
    try {
      const raw = localStorage.getItem(this.sculptureStorageKey());
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return;
      for (const [key, val] of Object.entries(parsed)) {
        if (typeof val !== 'string') continue;
        const decoded = deserializeSculpture(val);
        if (decoded) {
          this.sculptures.set(key, decoded);
        }
      }
    } catch {
      // Ignore corrupt or inaccessible storage
    }
  }

  public setMultiplayerActive(active: boolean): void {
    if (this.isMultiplayer && !active) {
      this.flushPendingSculptureSaves();
    }
    this.isMultiplayer = active;
  }

  public flushPendingSculptureSaves(): void {
    if (this.sculptureFlushTimer !== null) {
      window.clearTimeout(this.sculptureFlushTimer);
      this.sculptureFlushTimer = null;
    }
    if (this.dirtySculptureKeys.size === 0) return;
    const keys = Array.from(this.dirtySculptureKeys);
    this.dirtySculptureKeys.clear();
    if (!this.isMultiplayer) return;
    for (const key of keys) {
      const state = this.sculptures.get(key);
      if (!state) continue;
      const parts = key.split(',').map(Number);
      if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) continue;
      this.callbacks.onLocalSculptureEdit?.(
        parts[0],
        parts[1],
        parts[2],
        encodeSculptureB64(state.voxels),
        encodeSculptureColorsB64(state.voxels),
        state.palette,
      );
    }
  }

  private scheduleSculptureSave(key: string): void {
    if (!this.isMultiplayer) return;
    this.dirtySculptureKeys.add(key);
    if (this.sculptureFlushTimer !== null) {
      window.clearTimeout(this.sculptureFlushTimer);
    }
    this.sculptureFlushTimer = window.setTimeout(() => {
      this.flushPendingSculptureSaves();
    }, 750);
  }

  private clearSculptures(): void {
    if (this.sculptureFlushTimer !== null) {
      window.clearTimeout(this.sculptureFlushTimer);
      this.sculptureFlushTimer = null;
    }
    this.dirtySculptureKeys.clear();
    for (const mesh of this.sculptureMeshes.values()) {
      this.sculptureGroupRoot.remove(mesh);
      mesh.geometry.dispose();
    }
    this.sculptureMeshes.clear();
    this.sculptures.clear();
    this.activeSculptureKey = null;
  }

  private ensureSculptureMesh(
    wx: number,
    wy: number,
    wz: number,
    initial?: SculptureState,
  ): SculptureState {
    const key = `${wx},${wy},${wz}`;
    let state = this.sculptures.get(key);
    if (!state) {
      state = initial ? cloneSculptureState(initial) : createDefaultSculpture();
      this.sculptures.set(key, state);
    } else if (initial) {
      state.voxels.set(initial.voxels);
      state.palette = [...initial.palette];
    }

    let mesh = this.sculptureMeshes.get(key);
    const geo = buildSculptureGeometry(state, false);
    if (mesh) {
      mesh.geometry.dispose();
      mesh.geometry = geo;
    } else {
      mesh = new THREE.Mesh(geo, this.sculptureMaterial);
      mesh.position.set(wx, wy, wz);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = !this.isSoftwareGl;
      this.sculptureMeshes.set(key, mesh);
      this.sculptureGroupRoot.add(mesh);
    }
    return state;
  }

  private removeSculptureAt(wx: number, wy: number, wz: number): void {
    const key = `${wx},${wy},${wz}`;
    this.dirtySculptureKeys.delete(key);
    const mesh = this.sculptureMeshes.get(key);
    if (mesh) {
      this.sculptureGroupRoot.remove(mesh);
      mesh.geometry.dispose();
      this.sculptureMeshes.delete(key);
    }
    this.sculptures.delete(key);
    if (this.activeSculptureKey === key) this.activeSculptureKey = null;
  }

  public getActiveSculptureData(): SculptureState | null {
    if (!this.activeSculptureKey) return null;
    const state = this.sculptures.get(this.activeSculptureKey);
    return state ? cloneSculptureState(state) : null;
  }

  public openSculptureEditor(wx: number, wy: number, wz: number): void {
    if (this.mode !== 'playing') return;
    this.returnHeldToInventory();
    this.returnCraftGridToInventory();
    this.ensureSculptureMesh(wx, wy, wz);
    this.activeSculptureKey = `${wx},${wy},${wz}`;
    this.uiScreen = 'sculpture_editor';
    this.keys.clear();
    this.isDraggingLook = false;
    this.isMouseLeftDown = false;
    this.resetMining();
    this.exitLock();
    this.emitHud();
  }

  public updateSculptureData(key: string, nextData: SculptureState): void {
    const parts = key.split(',').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return;
    const [wx, wy, wz] = parts;
    this.ensureSculptureMesh(wx, wy, wz, nextData);
    this.saveSculpturesToLocalStorage();
    this.scheduleSculptureSave(key);
  }

  private createMinecartMesh(): THREE.Group {
    const group = new THREE.Group();
    // Outer iron tub walls (Minecraft-style open blocky cart)
    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = !this.isSoftwareGl;
      group.add(mesh);
    };
    // Bottom hull + dark interior liner
    addBox(0.84, 0.1, 0.98, 0, 0.18, 0, this.minecartOuterMat);
    addBox(0.7, 0.04, 0.84, 0, 0.24, 0, this.minecartInnerMat);
    // Side walls (left/right)
    addBox(0.08, 0.42, 0.98, -0.38, 0.44, 0, this.minecartOuterMat);
    addBox(0.08, 0.42, 0.98, 0.38, 0.44, 0, this.minecartOuterMat);
    // Front/back walls
    addBox(0.68, 0.42, 0.08, 0, 0.44, -0.45, this.minecartOuterMat);
    addBox(0.68, 0.42, 0.08, 0, 0.44, 0.45, this.minecartOuterMat);
    // Four chunky iron wheels riding on the rails
    addBox(0.1, 0.14, 0.16, -0.31, 0.12, -0.28, this.minecartWheelMat);
    addBox(0.1, 0.14, 0.16, 0.31, 0.12, -0.28, this.minecartWheelMat);
    addBox(0.1, 0.14, 0.16, -0.31, 0.12, 0.28, this.minecartWheelMat);
    addBox(0.1, 0.14, 0.16, 0.31, 0.12, 0.28, this.minecartWheelMat);
    return group;
  }

  private disposeMinecartGroup(group: THREE.Group): void {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
  }

  private clearMinecarts(): void {
    for (const cart of this.minecarts) {
      this.minecartGroupRoot.remove(cart.group);
      this.disposeMinecartGroup(cart.group);
    }
    this.minecarts.length = 0;
    this.ridingCartId = null;
  }

  private spawnMinecart(wx: number, wy: number, wz: number, axisMeta: number): MinecartEntity {
    const group = this.createMinecartMesh();
    const yaw = (axisMeta & 1) === 1 ? Math.PI / 2 : 0;
    const cart: MinecartEntity = {
      id: this.nextMinecartId++,
      x: wx + 0.5,
      y: wy + 0.08,
      z: wz + 0.5,
      vx: 0,
      vz: 0,
      yaw,
      group,
    };
    group.position.set(cart.x, cart.y, cart.z);
    group.rotation.y = yaw;
    this.minecartGroupRoot.add(group);
    this.minecarts.push(cart);
    return cart;
  }

  private removeMinecart(cartId: number, dropItem: boolean): void {
    const idx = this.minecarts.findIndex((c) => c.id === cartId);
    if (idx === -1) return;
    const cart = this.minecarts[idx];
    this.minecarts.splice(idx, 1);
    this.minecartGroupRoot.remove(cart.group);
    this.disposeMinecartGroup(cart.group);
    if (this.ridingCartId === cartId) {
      this.ridingCartId = null;
    }
    if (dropItem && this.playMode === 'survival') {
      const leftover = this.addItemToInventory(ItemId.Minecart, 1);
      if (leftover > 0) {
        this.spawnDroppedItem(ItemId.Minecart, leftover, cart.x, cart.y + 0.4, cart.z, 0, 2.2, 0, 0.35);
      }
      this.emitHud();
    }
    this.audio.playBreak(BlockId.IronOre, BiomeId.Oak);
  }

  private raycastMinecart(): MinecartEntity | null {
    if (this.minecarts.length === 0) return null;
    _rayOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(_rayDir).normalize();
    let best: MinecartEntity | null = null;
    let bestT = PLAYER_REACH;

    for (const cart of this.minecarts) {
      if (cart.id === this.ridingCartId) continue;
      // Slab ray-vs-AABB intersection against cart body
      const minX = cart.x - 0.48;
      const maxX = cart.x + 0.48;
      const minY = cart.y;
      const maxY = cart.y + 0.72;
      const minZ = cart.z - 0.48;
      const maxZ = cart.z + 0.48;

      let tMin = 0;
      let tMax = bestT;
      const checkAxis = (orig: number, dir: number, lo: number, hi: number): boolean => {
        if (Math.abs(dir) < 1e-6) return orig >= lo && orig <= hi;
        let t1 = (lo - orig) / dir;
        let t2 = (hi - orig) / dir;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tMin = Math.max(tMin, t1);
        tMax = Math.min(tMax, t2);
        return tMin <= tMax;
      };

      if (
        checkAxis(_rayOrigin.x, _rayDir.x, minX, maxX) &&
        checkAxis(_rayOrigin.y, _rayDir.y, minY, maxY) &&
        checkAxis(_rayOrigin.z, _rayDir.z, minZ, maxZ) &&
        tMin < bestT
      ) {
        bestT = tMin;
        best = cart;
      }
    }
    return best;
  }

  private updateMinecarts(dt: number): void {
    for (const cart of this.minecarts) {
      const bx = Math.floor(cart.x);
      const by = Math.floor(cart.y + 0.05);
      const bz = Math.floor(cart.z);
      const railHere = this.getVoxel(bx, by, bz) === BlockId.Rail;

      if (!railHere) {
        cart.vx = THREE.MathUtils.damp(cart.vx, 0, 8, dt);
        cart.vz = THREE.MathUtils.damp(cart.vz, 0, 8, dt);
        // Settle gently onto solid surface underneath if rail was broken
        const solidBelow = this.getVoxel(bx, by - 1, bz);
        if (solidBelow === BlockId.Air && by > 1) {
          cart.y -= 9.5 * dt;
        } else {
          cart.y = THREE.MathUtils.damp(cart.y, by + 0.02, 12, dt);
        }
      } else {
        cart.y = by + 0.08;
        const meta = this.blockMeta.get(`${bx},${by},${bz}`) ?? 0;
        const alongX = (meta & 1) === 1;

        // Gentle coasting friction when player isn't actively driving
        if (this.ridingCartId !== cart.id) {
          cart.vx = THREE.MathUtils.damp(cart.vx, 0, 1.8, dt);
          cart.vz = THREE.MathUtils.damp(cart.vz, 0, 1.8, dt);
        }

        const speed = Math.hypot(cart.vx, cart.vz);
        if (speed > 0.02) {
          // Move along current rail axis and gently center perpendicular offset
          if (alongX) {
            cart.z = THREE.MathUtils.damp(cart.z, bz + 0.5, 18, dt);
            const nextX = cart.x + cart.vx * dt;
            const nbx = Math.floor(nextX);
            if (nbx !== bx) {
              const hasAhead = this.getVoxel(nbx, by, bz) === BlockId.Rail;
              if (!hasAhead) {
                // Check perpendicular corner rails at current tile
                if (this.getVoxel(bx, by, bz + 1) === BlockId.Rail) {
                  cart.vz = Math.abs(cart.vx);
                  cart.vx = 0;
                  cart.yaw = 0;
                } else if (this.getVoxel(bx, by, bz - 1) === BlockId.Rail) {
                  cart.vz = -Math.abs(cart.vx);
                  cart.vx = 0;
                  cart.yaw = 0;
                } else {
                  cart.x = bx + 0.5 + Math.sign(cart.vx) * 0.3;
                  cart.vx = 0;
                }
              } else {
                cart.x = nextX;
              }
            } else {
              cart.x = nextX;
            }
            if (Math.abs(cart.vx) > 0.05) cart.yaw = Math.PI / 2;
          } else {
            cart.x = THREE.MathUtils.damp(cart.x, bx + 0.5, 18, dt);
            const nextZ = cart.z + cart.vz * dt;
            const nbz = Math.floor(nextZ);
            if (nbz !== bz) {
              const hasAhead = this.getVoxel(bx, by, nbz) === BlockId.Rail;
              if (!hasAhead) {
                if (this.getVoxel(bx + 1, by, bz) === BlockId.Rail) {
                  cart.vx = Math.abs(cart.vz);
                  cart.vz = 0;
                  cart.yaw = Math.PI / 2;
                } else if (this.getVoxel(bx - 1, by, bz) === BlockId.Rail) {
                  cart.vx = -Math.abs(cart.vz);
                  cart.vz = 0;
                  cart.yaw = Math.PI / 2;
                } else {
                  cart.z = bz + 0.5 + Math.sign(cart.vz) * 0.3;
                  cart.vz = 0;
                }
              } else {
                cart.z = nextZ;
              }
            } else {
              cart.z = nextZ;
            }
            if (Math.abs(cart.vz) > 0.05) cart.yaw = 0;
          }
        }
      }

      cart.group.position.set(cart.x, cart.y, cart.z);
      cart.group.rotation.y = THREE.MathUtils.damp(cart.group.rotation.y, cart.yaw, 14, dt);
    }
  }

  private getOrCreateFurnace(wx: number, wy: number, wz: number): FurnaceState {
    const key = `${wx},${wy},${wz}`;
    let st = this.furnaces.get(key);
    if (!st) {
      st = {
        wx,
        wy,
        wz,
        input: null,
        fuel: null,
        output: null,
        burnTime: 0,
        maxBurnTime: 0,
        smeltProgress: 0,
        lit: false,
      };
      this.furnaces.set(key, st);
    }
    return st;
  }

  private updateFurnaces(dt: number): void {
    for (const [key, st] of this.furnaces) {
      if (this.getVoxel(st.wx, st.wy, st.wz) !== BlockId.Furnace) {
        continue;
      }

      const wasLit = st.burnTime > 0;
      const resultId = st.input ? getSmeltResult(st.input.itemId) : null;
      const canOutput =
        resultId !== null &&
        (!st.output ||
          (st.output.itemId === resultId && st.output.count < ITEM_DEFS[resultId].maxStack));

      if (st.burnTime > 0) {
        st.burnTime = Math.max(0, st.burnTime - dt);
      }

      // Consume 1 unit of fuel only when actively smelting something valid
      if (st.burnTime <= 0 && canOutput && st.fuel && st.fuel.count > 0) {
        const fuelSecs = getFuelBurnSeconds(st.fuel.itemId);
        if (fuelSecs > 0) {
          st.burnTime = fuelSecs;
          st.maxBurnTime = fuelSecs;
          st.fuel.count -= 1;
          if (st.fuel.count <= 0) st.fuel = null;
        }
      }

      if (st.burnTime > 0 && canOutput && st.input && resultId !== null) {
        st.smeltProgress += dt / FURNACE_SMELT_SECONDS;
        if (st.smeltProgress >= 1) {
          st.smeltProgress = 0;
          st.input.count -= 1;
          if (st.input.count <= 0) st.input = null;
          if (!st.output) {
            st.output = makeSlot(resultId, 1);
          } else {
            st.output.count += 1;
          }
        }
      } else {
        st.smeltProgress = Math.max(0, st.smeltProgress - dt * 1.4);
      }

      const isLit = st.burnTime > 0;
      if (isLit !== wasLit || isLit !== st.lit) {
        st.lit = isLit;
        const baseMeta = (this.blockMeta.get(key) ?? 0) & 3;
        const nextMeta = isLit ? baseMeta | 4 : baseMeta;
        this.blockMeta.set(key, nextMeta);
        const cx = Math.floor(st.wx / CHUNK_SIZE);
        const cz = Math.floor(st.wz / CHUNK_SIZE);
        this.markDirtyAndRebuild(cx, cz);
        this.callbacks.onLocalBlockEdit?.(st.wx, st.wy, st.wz, BlockId.Furnace, nextMeta);
      }
    }
  }

  private clearDroppedItems(): void {
    for (const item of this.droppedItems) {
      this.scene.remove(item.mesh);
    }
    this.droppedItems.length = 0;
  }

  private createDroppedMesh(itemId: ItemId): THREE.Mesh {
    const def = ITEM_DEFS[itemId];
    if (
      def.placeBlockId !== undefined &&
      def.placeBlockId !== BlockId.Sign &&
      def.placeBlockId !== BlockId.OakDoor
    ) {
      let geo = this.itemBlockGeos.get(def.placeBlockId);
      if (!geo) {
        geo = buildItemBlockGeometry(def.placeBlockId, DROPPED_ITEM_SIZE);
        this.itemBlockGeos.set(def.placeBlockId, geo);
      }
      const mesh = new THREE.Mesh(geo, this.chunkMaterial);
      mesh.castShadow = !this.isSoftwareGl;
      return mesh;
    }

    let mat = this.itemSpriteMats.get(itemId);
    if (!mat) {
      const img = new Image();
      const tex = new THREE.Texture(img);
      img.onload = () => {
        if (img.naturalWidth > 0) {
          tex.needsUpdate = true;
        }
      };
      img.onerror = () => {
        // Prevent WebGL texImage2D errors when an image fails to load
        tex.needsUpdate = false;
      };
      img.src = this.textures.icons[itemId];
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      if (img.complete && img.naturalWidth > 0) {
        tex.needsUpdate = true;
      }

      mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.2,
        side: THREE.DoubleSide,
      });
      this.itemSpriteMats.set(itemId, mat);
    }
    return new THREE.Mesh(this.spritePlaneGeo, mat);
  }

  private spawnDroppedItem(
    itemId: ItemId,
    count: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    pickupDelay = 1.1,
    durability?: number,
    sculptureData?: string,
  ): void {
    if (count <= 0) return;
    if (this.droppedItems.length >= MAX_DROPPED_ITEMS) {
      const oldest = this.droppedItems.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }
    const mesh = this.createDroppedMesh(itemId);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    const maxStack = sculptureData ? 1 : ITEM_DEFS[itemId].maxStack;
    this.droppedItems.push({
      id: this.nextDroppedItemId++,
      itemId,
      count: Math.min(count, maxStack),
      durability,
      sculptureData,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      age: 0,
      pickupDelay,
      mesh,
    });
  }

  private tossItemFromPlayer(
    itemId: ItemId,
    count: number,
    durability?: number,
    sculptureData?: string,
  ): void {
    if (count <= 0) return;
    this.camera.getWorldDirection(_rayDir).normalize();
    const spawnX = this.px + _rayDir.x * 0.55;
    const spawnY = this.py + PLAYER_EYE_HEIGHT - 0.25 + _rayDir.y * 0.35;
    const spawnZ = this.pz + _rayDir.z * 0.55;
    const spreadX = (Math.random() - 0.5) * 0.45;
    const spreadZ = (Math.random() - 0.5) * 0.45;
    const speed = 5.4;
    this.spawnDroppedItem(
      itemId,
      count,
      spawnX,
      spawnY,
      spawnZ,
      _rayDir.x * speed + this.vx * 0.35 + spreadX,
      Math.max(1.8, _rayDir.y * speed + 2.1),
      _rayDir.z * speed + this.vz * 0.35 + spreadZ,
      1.15,
      durability,
      sculptureData,
    );
  }

  private updateDroppedItems(dt: number): void {
    const half = DROPPED_ITEM_SIZE * 0.5;
    const playerTargetY = this.py + 0.9;

    for (let i = this.droppedItems.length - 1; i >= 0; i--) {
      const item = this.droppedItems[i];
      item.age += dt;
      if (item.age >= DROPPED_ITEM_MAX_AGE || item.y < VOID_RESPAWN_Y) {
        this.scene.remove(item.mesh);
        this.droppedItems.splice(i, 1);
        continue;
      }

      item.vy -= GRAVITY * 0.72 * dt;
      if (item.vy < -22) item.vy = -22;

      const nx = item.x + item.vx * dt;
      if (this.getVoxel(Math.floor(nx), Math.floor(item.y), Math.floor(item.z)) === BlockId.Air) {
        item.x = nx;
      } else {
        item.vx *= -0.35;
      }

      const nz = item.z + item.vz * dt;
      if (this.getVoxel(Math.floor(item.x), Math.floor(item.y), Math.floor(nz)) === BlockId.Air) {
        item.z = nz;
      } else {
        item.vz *= -0.35;
      }

      const ny = item.y + item.vy * dt;
      const belowBlockY = Math.floor(ny - half);
      const belowBlock = this.getVoxel(Math.floor(item.x), belowBlockY, Math.floor(item.z));
      let belowTop = -999;
      if (belowBlock !== BlockId.Air && belowBlock !== BlockId.Sign) {
        if (isSlabBlock(belowBlock)) {
          const bMeta = this.blockMeta.get(`${Math.floor(item.x)},${belowBlockY},${Math.floor(item.z)}`) ?? 0;
          belowTop = belowBlockY + getSlabBounds(bMeta)[4];
        } else {
          belowTop = belowBlockY + 1;
        }
      }
      if (item.vy <= 0 && ny - half <= belowTop && belowTop > -100) {
        item.y = belowTop + half;
        item.vy = Math.abs(item.vy) > 2.4 ? -item.vy * 0.28 : 0;
        item.vx *= Math.pow(0.06, dt);
        item.vz *= Math.pow(0.06, dt);
      } else if (
        item.vy > 0 &&
        this.getVoxel(Math.floor(item.x), Math.floor(ny + half), Math.floor(item.z)) !== BlockId.Air
      ) {
        item.vy = -0.5;
      } else {
        item.y = ny;
        item.vx *= Math.pow(0.55, dt);
        item.vz *= Math.pow(0.55, dt);
      }

      if (this.mode === 'playing' && item.age >= item.pickupDelay) {
        const dx = this.px - item.x;
        const dy = playerTargetY - item.y;
        const dz = this.pz - item.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 1.9 * 1.9) {
          const dist = Math.max(0.05, Math.sqrt(distSq));
          if (dist < 0.85) {
            if (this.playMode === 'creative') {
              this.audio.playPickup();
              this.scene.remove(item.mesh);
              this.droppedItems.splice(i, 1);
              continue;
            }
            const leftover = this.addItemToInventory(
              item.itemId,
              item.count,
              item.durability,
              item.sculptureData,
            );
            if (leftover < item.count) {
              this.audio.playPickup();
              if (leftover <= 0) {
                this.scene.remove(item.mesh);
                this.droppedItems.splice(i, 1);
                this.emitHud();
                continue;
              }
              item.count = leftover;
              this.emitHud();
            }
          } else {
            const pull = (1 - dist / 1.9) * 11 * dt;
            item.x += (dx / dist) * pull;
            item.y += (dy / dist) * pull;
            item.z += (dz / dist) * pull;
          }
        }
      }

      const bob = Math.sin(item.age * 3.6 + item.id) * 0.065;
      item.mesh.position.set(item.x, item.y + bob + 0.08, item.z);
      item.mesh.rotation.y = item.age * 2.1 + item.id * 0.7;
    }
  }

  public addItemToInventory(
    itemId: ItemId,
    count: number,
    durability?: number,
    sculptureData?: string,
  ): number {
    const def = ITEM_DEFS[itemId];
    let remaining = count;

    // Non-stackable tools and carved sculptures always go to their own empty slot (hotbar first)
    if (def.maxStack === 1 || sculptureData !== undefined) {
      for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
        if (!this.slots[i]) {
          const next = makeSlot(itemId, 1, durability);
          if (sculptureData !== undefined) next.sculptureData = sculptureData;
          this.slots[i] = next;
          remaining -= 1;
        }
      }
      return remaining;
    }

    // Merge into existing matching plain stacks first (hotbar then backpack)
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      const slot = this.slots[i];
      if (slot && slot.itemId === itemId && !slot.sculptureData && slot.count < def.maxStack) {
        const take = Math.min(remaining, def.maxStack - slot.count);
        slot.count += take;
        remaining -= take;
      }
    }
    // Then fill empty slots
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      if (!this.slots[i]) {
        const take = Math.min(remaining, def.maxStack);
        this.slots[i] = { itemId, count: take };
        remaining -= take;
      }
    }
    return remaining;
  }

  private getTotalItemCount(itemId: ItemId): number {
    let total = 0;
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      const slot = this.slots[i];
      if (slot && slot.itemId === itemId) {
        total += slot.count;
      }
    }
    return total;
  }

  private returnHeldToInventory(): void {
    if (!this.heldStack) return;
    const stack = this.heldStack;
    const origin = this.heldOrigin;
    this.heldStack = null;
    this.heldOrigin = null;

    if (origin && origin.area === 'inv' && !this.slots[origin.index]) {
      this.slots[origin.index] = stack;
      return;
    }
    if (this.playMode === 'creative' && origin?.area === 'creative') {
      return;
    }
    const leftover = this.addItemToInventory(
      stack.itemId,
      stack.count,
      stack.durability,
      stack.sculptureData,
    );
    if (leftover > 0) {
      this.tossItemFromPlayer(stack.itemId, leftover, stack.durability, stack.sculptureData);
    }
  }

  private returnCraftGridToInventory(): void {
    for (let i = 0; i < this.craftGrid.length; i++) {
      const slot = this.craftGrid[i];
      if (!slot) continue;
      this.craftGrid[i] = null;
      const leftover = this.addItemToInventory(
        slot.itemId,
        slot.count,
        slot.durability,
        slot.sculptureData,
      );
      if (leftover > 0) {
        this.tossItemFromPlayer(slot.itemId, leftover, slot.durability, slot.sculptureData);
      }
    }
  }

  private resetMining(): void {
    this.miningTargetKey = '';
    this.miningProgress = 0;
    this.miningHitSoundTimer = 0;
    this.crackMaterial.opacity = 0;
    this.crackMesh.visible = false;
  }

  public resetWorld(newSeed?: number): void {
    const seed =
      typeof newSeed === 'number' && Number.isFinite(newSeed)
        ? newSeed >>> 0
        : Math.floor(Math.random() * 999999);

    this.clearChunks();
    this.clearSigns();
    this.clearSculptures();
    this.clearMinecarts();
    this.furnaces.clear();
    this.activeFurnaceKey = null;
    this.chests.clear();
    this.activeChestKey = null;
    this.initializedHouses.clear();
    this.lootSessionSalt = Math.floor(Math.random() * 0xffffffff);
    this.clearDroppedItems();
    this.mobs.clear();
    this.blockMeta.clear();
    this.pendingBlockEdits.clear();
    this.remotePlayers.clear();
    this.resetMining();
    this.worldGen = new WorldGenerator(seed);
    this.loadSculpturesFromLocalStorage();
    this.lastPlayerChunkX = Number.NaN;
    this.lastPlayerChunkZ = Number.NaN;
    this.survivalSlots = createEmptyInventory();
    this.creativeSlots = createCreativeInventory();
    this.armorSlots = { helmet: null, chestplate: null, leggings: null, boots: null };
    this.slots = this.playMode === 'creative' ? this.creativeSlots : this.survivalSlots;
    this.craftGrid = Array.from({ length: 4 }, () => null);
    this.craftGridSize = 2;
    this.selectedSlot = 0;
    this.heldStack = null;
    this.heldOrigin = null;
    this.uiScreen = 'none';
    this.editingSignKey = null;
    this.editingSignLines = ['', '', '', ''];
    this.health = MAX_HEALTH;
    this.hunger = MAX_HUNGER;
    this.hungerExhaustion = 0;
    this.hungerRegenTimer = 0;
    this.hungerStarveTimer = 0;
    this.hurtFlash = 0;
    this.touchMoveFwd = 0;
    this.touchMoveRight = 0;
    this.touchJumpHeld = false;
    this.touchCrouchActive = false;
    this.touchBreakHeld = false;
    this.peakFallSpeed = 0;
    this.timeOfDay = 0.12;
    this.isNightState = false;
    this.bedSpawnPoint = null;
    this.bedMessage = '';
    this.bedMessageTimer = 0;
    this.crouching = false;
    this.currentEyeHeight = PLAYER_EYE_HEIGHT;

    const spawn = this.worldGen.findSpawnPosition();
    this.px = spawn.x;
    this.py = spawn.y;
    this.pz = spawn.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = spawn.yaw;
    this.pitch = -0.06;
    this.onGround = false;
    this.flying = false;
    this.menuOrbitAngle = spawn.yaw + 0.4;

    const pcx = Math.floor(this.px / CHUNK_SIZE);
    const pcz = Math.floor(this.pz / CHUNK_SIZE);
    const initRadius = Math.min(2, RENDER_RADIUS_CHUNKS);
    const coords: Array<{ cx: number; cz: number; dist: number }> = [];
    for (let dz = -initRadius; dz <= initRadius; dz++) {
      for (let dx = -initRadius; dx <= initRadius; dx++) {
        coords.push({ cx: pcx + dx, cz: pcz + dz, dist: dx * dx + dz * dz });
      }
    }
    coords.sort((a, b) => a.dist - b.dist);

    for (const c of coords) {
      this.ensureChunkData(c.cx, c.cz);
    }
    for (const c of coords) {
      this.rebuildChunkMesh(c.cx, c.cz);
    }
    this.lastPlayerChunkX = pcx;
    this.lastPlayerChunkZ = pcz;

    if (this.mode === 'menu') {
      this.applyMenuCamera(0);
    } else {
      this.camera.position.set(this.px, this.py + PLAYER_EYE_HEIGHT, this.pz);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
      this.camera.updateMatrixWorld();
    }
    this.updateSkyAnchors();
    this.emitHud();
  }

  public startGame(): void {
    this.audio.unlock();
    this.mode = 'playing';
    this.uiScreen = 'none';
    this.camera.position.set(this.px, this.py + PLAYER_EYE_HEIGHT, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.updateMatrixWorld();
    this.requestLock();
    this.emitHud();
  }

  public resumeGame(): void {
    this.audio.unlock();
    this.mode = 'playing';
    this.closeUiScreen(false);
    this.requestLock();
    this.emitHud();
  }

  public openMenu(): void {
    this.closeUiScreen(false);
    this.mode = 'menu';
    this.keys.clear();
    this.isMouseLeftDown = false;
    this.resetMining();
    this.exitLock();
    this.emitHud();
  }

  public pauseGame(): void {
    this.closeUiScreen(false);
    this.mode = 'paused';
    this.keys.clear();
    this.isMouseLeftDown = false;
    this.resetMining();
    this.exitLock();
    this.emitHud();
  }

  public openCraftingTable(): void {
    if (this.mode !== 'playing') return;
    this.returnHeldToInventory();
    this.returnCraftGridToInventory();
    this.craftGridSize = 3;
    this.craftGrid = Array.from({ length: 9 }, () => null);
    this.uiScreen = 'crafting_table';
    this.keys.clear();
    this.isDraggingLook = false;
    this.isMouseLeftDown = false;
    this.resetMining();
    this.exitLock();
    this.emitHud();
  }

  public openFurnace(wx: number, wy: number, wz: number): void {
    if (this.mode !== 'playing') return;
    this.returnHeldToInventory();
    this.returnCraftGridToInventory();
    this.getOrCreateFurnace(wx, wy, wz);
    this.activeFurnaceKey = `${wx},${wy},${wz}`;
    this.uiScreen = 'furnace';
    this.keys.clear();
    this.isDraggingLook = false;
    this.isMouseLeftDown = false;
    this.resetMining();
    this.exitLock();
    this.emitHud();
  }

  private getOrCreateChest(wx: number, wy: number, wz: number): Array<InventorySlot | null> {
    const key = `${wx},${wy},${wz}`;
    let slots = this.chests.get(key);
    if (!slots) {
      slots = Array.from({ length: 27 }, () => null);
      this.chests.set(key, slots);
    }
    return slots;
  }

  public openChest(wx: number, wy: number, wz: number): void {
    if (this.mode !== 'playing') return;
    this.returnHeldToInventory();
    this.returnCraftGridToInventory();
    this.getOrCreateChest(wx, wy, wz);
    this.activeChestKey = `${wx},${wy},${wz}`;
    this.uiScreen = 'chest';
    this.keys.clear();
    this.touchMoveFwd = 0;
    this.touchMoveRight = 0;
    this.isDraggingLook = false;
    this.isMouseLeftDown = false;
    this.touchBreakHeld = false;
    this.resetMining();
    this.exitLock();
    this.emitHud();
  }

  public clickChestSlot(index: number, rightClick: boolean, shiftClick = false): void {
    if (!this.activeChestKey) return;
    const chestSlots = this.chests.get(this.activeChestKey);
    if (!chestSlots || index < 0 || index >= chestSlots.length) return;
    const current = chestSlots[index];

    if (shiftClick) {
      if (!current) return;
      const leftover = this.addItemToInventory(
        current.itemId,
        current.count,
        current.durability,
        current.sculptureData,
      );
      chestSlots[index] = leftover > 0 ? { ...current, count: leftover } : null;
      this.emitHud();
      return;
    }

    if (!this.heldStack) {
      if (!current) return;
      if (rightClick && current.count > 1) {
        const take = Math.ceil(current.count / 2);
        this.heldStack = { ...current, count: take };
        current.count -= take;
      } else {
        this.heldStack = { ...current };
        chestSlots[index] = null;
      }
      this.heldOrigin = null;
      this.emitHud();
      return;
    }

    const held = this.heldStack;
    const maxStack = ITEM_DEFS[held.itemId].maxStack;
    if (!current) {
      if (rightClick && held.count > 1) {
        chestSlots[index] = { ...held, count: 1 };
        held.count -= 1;
      } else {
        chestSlots[index] = { ...held };
        this.heldStack = null;
      }
    } else if (
      current.itemId === held.itemId &&
      maxStack > 1 &&
      !current.sculptureData &&
      !held.sculptureData &&
      current.count < maxStack
    ) {
      const add = rightClick ? 1 : Math.min(held.count, maxStack - current.count);
      current.count += add;
      held.count -= add;
      if (held.count <= 0) this.heldStack = null;
    } else {
      chestSlots[index] = { ...held };
      this.heldStack = { ...current };
    }
    this.emitHud();
  }

  public clickFurnaceSlot(slotType: 'input' | 'fuel' | 'output', rightClick: boolean, shiftClick = false): void {
    if (!this.activeFurnaceKey) return;
    const st = this.furnaces.get(this.activeFurnaceKey);
    if (!st) return;

    const current = st[slotType];
    if (slotType === 'output') {
      if (!current) return;
      if (shiftClick) {
        const leftover = this.addItemToInventory(current.itemId, current.count, current.durability);
        if (leftover <= 0) {
          st.output = null;
        } else {
          current.count = leftover;
        }
        this.emitHud();
        return;
      }
      if (!this.heldStack) {
        this.heldStack = { ...current };
        this.heldOrigin = null;
        st.output = null;
      } else if (
        this.heldStack.itemId === current.itemId &&
        ITEM_DEFS[current.itemId].maxStack > 1 &&
        this.heldStack.count + current.count <= ITEM_DEFS[current.itemId].maxStack
      ) {
        this.heldStack.count += current.count;
        st.output = null;
      }
      this.emitHud();
      return;
    }

    if (shiftClick && !this.heldStack && current) {
      const leftover = this.addItemToInventory(current.itemId, current.count, current.durability);
      st[slotType] = leftover > 0 ? { ...current, count: leftover } : null;
      this.emitHud();
      return;
    }

    if (!this.heldStack) {
      if (!current) return;
      const def = ITEM_DEFS[current.itemId];
      if (rightClick && current.count > 1 && def.maxStack > 1) {
        const take = Math.ceil(current.count / 2);
        this.heldStack = { itemId: current.itemId, count: take };
        this.heldOrigin = null;
        current.count -= take;
      } else {
        this.heldStack = { ...current };
        this.heldOrigin = null;
        st[slotType] = null;
      }
      this.emitHud();
      return;
    }

    const held = this.heldStack;
    // Validate fuel slot accepts burnable items
    if (slotType === 'fuel' && getFuelBurnSeconds(held.itemId) <= 0) {
      return;
    }

    const heldDef = ITEM_DEFS[held.itemId];
    if (rightClick && heldDef.maxStack > 1) {
      if (!current) {
        st[slotType] = { itemId: held.itemId, count: 1 };
        held.count -= 1;
        if (held.count <= 0) {
          this.heldStack = null;
          this.heldOrigin = null;
        }
        this.emitHud();
        return;
      }
      if (current.itemId === held.itemId && current.count < heldDef.maxStack) {
        current.count += 1;
        held.count -= 1;
        if (held.count <= 0) {
          this.heldStack = null;
          this.heldOrigin = null;
        }
        this.emitHud();
        return;
      }
    }

    if (!current) {
      st[slotType] = held;
      this.heldStack = null;
      this.heldOrigin = null;
    } else if (
      current.itemId === held.itemId &&
      heldDef.maxStack > 1 &&
      current.count < heldDef.maxStack
    ) {
      const take = Math.min(held.count, heldDef.maxStack - current.count);
      current.count += take;
      held.count -= take;
      if (held.count <= 0) {
        this.heldStack = null;
        this.heldOrigin = null;
      }
    } else {
      st[slotType] = held;
      this.heldStack = current;
      this.heldOrigin = null;
    }
    this.emitHud();
  }

  public openSignEditor(key: string): void {
    const sign = this.signs.get(key);
    if (!sign) return;
    this.returnHeldToInventory();
    this.returnCraftGridToInventory();
    this.editingSignKey = key;
    this.editingSignLines = [...sign.lines] as [string, string, string, string];
    this.uiScreen = 'sign_editor';
    this.keys.clear();
    this.isDraggingLook = false;
    this.isMouseLeftDown = false;
    this.resetMining();
    this.exitLock();
    this.emitHud();
  }

  public saveSignText(lines: [string, string, string, string]): void {
    if (this.editingSignKey) {
      const sign = this.signs.get(this.editingSignKey);
      if (sign) {
        updateSignLines(sign, lines);
        this.callbacks.onLocalSignEdit?.(
          sign.wx,
          sign.wy,
          sign.wz,
          lines,
          sign.yaw,
          sign.wallMounted,
        );
      }
    }
    this.editingSignKey = null;
    this.uiScreen = 'none';
    this.requestLock();
    this.emitHud();
  }

  public getPlayerTransform(): { x: number; y: number; z: number; yaw: number; pitch: number } {
    return {
      x: this.px,
      y: this.py,
      z: this.pz,
      yaw: this.yaw,
      pitch: this.pitch,
    };
  }

  public syncRemotePlayers(players: RemotePlayerState[]): void {
    this.remotePlayers.syncPlayers(players);
  }

  public clearMultiplayerState(): void {
    this.flushPendingSculptureSaves();
    this.isMultiplayer = false;
    this.remotePlayers.clear();
    this.pendingBlockEdits.clear();
  }

  public applyRemoteBlockEdits(edits: RemoteBlockEdit[]): void {
    const dirtyChunks = new Set<string>();
    for (const edit of edits) {
      const { x, y, z, blockId, meta } = edit;
      if (y < 0 || y >= WORLD_HEIGHT) continue;
      const k = `${x},${y},${z}`;
      const cx = Math.floor(x / CHUNK_SIZE);
      const cz = Math.floor(z / CHUNK_SIZE);
      const cKey = chunkKey(cx, cz);
      const chunk = this.chunks.get(cKey);
      if (!chunk) {
        this.pendingBlockEdits.set(k, edit);
        continue;
      }

      const lx = x - cx * CHUNK_SIZE;
      const lz = z - cz * CHUNK_SIZE;
      const idx = voxelIndex(lx, y, lz);
      const prevBlock = chunk.voxels[idx] as BlockId;
      const prevMeta = this.blockMeta.get(k) ?? 0;

      if (prevBlock === blockId && prevMeta === meta) {
        continue;
      }

      chunk.voxels[idx] = blockId;
      if (hasMetaBlock(blockId)) {
        this.blockMeta.set(k, meta);
      } else {
        this.blockMeta.delete(k);
      }
      if (blockId === BlockId.Sculpture) {
        this.ensureSculptureMesh(x, y, z);
      } else if (prevBlock === BlockId.Sculpture) {
        this.removeSculptureAt(x, y, z);
      }

      dirtyChunks.add(cKey);
      if (lx === 0) dirtyChunks.add(chunkKey(cx - 1, cz));
      if (lx === CHUNK_SIZE - 1) dirtyChunks.add(chunkKey(cx + 1, cz));
      if (lz === 0) dirtyChunks.add(chunkKey(cx, cz - 1));
      if (lz === CHUNK_SIZE - 1) dirtyChunks.add(chunkKey(cx, cz + 1));
    }

    for (const cKey of dirtyChunks) {
      const chunk = this.chunks.get(cKey);
      if (chunk) {
        chunk.dirty = true;
        this.rebuildChunkMesh(chunk.cx, chunk.cz);
      }
    }
  }

  public applyRemoteSignEdits(
    upserts: RemoteSignEdit[],
    removals: Array<{ x: number; y: number; z: number }>,
  ): void {
    for (const rem of removals) {
      const k = signKey(rem.x, rem.y, rem.z);
      const sign = this.signs.get(k);
      if (sign) {
        this.signGroupRoot.remove(sign.group);
        disposeSignMesh(sign);
        this.signs.delete(k);
      }
    }

    for (const up of upserts) {
      const k = signKey(up.x, up.y, up.z);
      const existing = this.signs.get(k);
      if (existing) {
        const same =
          existing.lines[0] === up.lines[0] &&
          existing.lines[1] === up.lines[1] &&
          existing.lines[2] === up.lines[2] &&
          existing.lines[3] === up.lines[3];
        if (!same) {
          updateSignLines(existing, up.lines);
        }
      } else {
        const signData = createSignMesh(
          up.x,
          up.y,
          up.z,
          up.lines,
          up.yaw,
          up.wallMounted,
          this.signWoodMat,
          this.signBoardGeo,
          this.signPostGeo,
          this.signFaceGeo,
        );
        this.signs.set(k, signData);
        this.signGroupRoot.add(signData.group);
      }
    }
  }

  public applyRemoteSculptureEdits(
    upserts: RemoteSculptureEdit[],
    removals: Array<{ x: number; y: number; z: number }>,
  ): void {
    for (const rem of removals) {
      this.removeSculptureAt(rem.x, rem.y, rem.z);
    }

    for (const up of upserts) {
      const decoded = decodeSculpturePayload(up.voxelsB64, up.colorsB64, up.palette);
      if (!decoded) continue;
      const k = `${up.x},${up.y},${up.z}`;
      const cx = Math.floor(up.x / CHUNK_SIZE);
      const cz = Math.floor(up.z / CHUNK_SIZE);
      const chunkLoaded = this.chunks.has(chunkKey(cx, cz));
      if (chunkLoaded || this.sculptureMeshes.has(k)) {
        this.ensureSculptureMesh(up.x, up.y, up.z, decoded);
      } else {
        this.sculptures.set(k, decoded);
      }
    }
  }

  public toggleCreativeMenu(): void {
    if (this.mode !== 'playing' || this.playMode !== 'creative') return;
    if (this.uiScreen === 'creative_menu') {
      this.closeUiScreen(true);
    } else if (this.uiScreen === 'none') {
      this.returnHeldToInventory();
      this.returnCraftGridToInventory();
      this.uiScreen = 'creative_menu';
      this.keys.clear();
      this.isDraggingLook = false;
      this.isMouseLeftDown = false;
      this.resetMining();
      this.exitLock();
      this.emitHud();
    }
  }

  public toggleInventory(): void {
    if (this.mode !== 'playing') return;
    if (
      this.uiScreen === 'inventory' ||
      this.uiScreen === 'crafting_table' ||
      this.uiScreen === 'furnace'
    ) {
      this.closeUiScreen(true);
    } else if (this.uiScreen === 'none') {
      this.craftGridSize = 2;
      this.craftGrid = Array.from({ length: 4 }, () => null);
      this.uiScreen = 'inventory';
      this.keys.clear();
      this.isDraggingLook = false;
      this.isMouseLeftDown = false;
      this.resetMining();
      this.exitLock();
      this.emitHud();
    }
  }

  public closeUiScreen(relock = true): void {
    if (this.uiScreen === 'none') return;
    this.returnHeldToInventory();
    this.returnCraftGridToInventory();
    this.flushPendingSculptureSaves();
    this.editingSignKey = null;
    this.activeFurnaceKey = null;
    this.activeChestKey = null;
    this.activeSculptureKey = null;
    this.uiScreen = 'none';
    if (relock && this.mode === 'playing') {
      this.requestLock();
    }
    this.emitHud();
  }

  public closeInventory(): void {
    this.closeUiScreen(true);
  }

  public setPlayMode(_nextMode: PlayMode): void {
    // All games & servers run in Survival mode (Survival/Creative switcher removed)
    this.playMode = 'survival';
    this.slots = this.survivalSlots;
    this.flying = false;
    this.peakFallSpeed = 0;
    this.emitHud();
  }

  // Dedicated mobile & tablet virtual touch controls
  public setTouchMove(forward: number, right: number): void {
    this.touchMoveFwd = THREE.MathUtils.clamp(forward, -1, 1);
    this.touchMoveRight = THREE.MathUtils.clamp(right, -1, 1);
  }

  public applyTouchLook(dx: number, dy: number): void {
    if (this.mode !== 'playing' || this.uiScreen !== 'none') return;
    const sens = 0.0052;
    this.yaw -= dx * sens;
    this.pitch -= dy * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2 + 0.03, Math.PI / 2 - 0.03);
  }

  public setTouchJump(held: boolean): void {
    this.touchJumpHeld = held;
    if (held && this.mode === 'playing' && this.uiScreen === 'none') {
      this.jumpBufferTimer = 0.14;
    }
  }

  public toggleTouchCrouch(): void {
    this.touchCrouchActive = !this.touchCrouchActive;
    this.emitHud();
  }

  public setTouchBreak(held: boolean): void {
    this.audio.unlock();
    this.touchBreakHeld = held;
    if (held && this.mode === 'playing' && this.uiScreen === 'none') {
      if (this.tryAttackMob()) {
        return;
      }
      const hitCart = this.raycastMinecart();
      if (hitCart) {
        this.removeMinecart(hitCart.id, true);
        this.swingSeq += 1;
        return;
      }
      this.swingSeq += 1;
    } else {
      this.resetMining();
    }
  }

  public triggerTouchUse(): void {
    if (this.mode !== 'playing' || this.uiScreen !== 'none') return;
    this.audio.unlock();
    this.handleRightClickAction();
  }

  public openInventoryFromTouch(): void {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (this.uiScreen !== 'none') {
      this.closeUiScreen(false);
    } else {
      this.toggleInventory();
    }
  }

  public setAutoJump(enabled: boolean): void {
    this.autoJump = enabled;
    this.emitHud();
  }

  public craftPlanksFromLog(): boolean {
    if (this.playMode === 'creative') return false;
    let foundIdx = -1;
    for (let i = 0; i < INVENTORY_SIZE; i++) {
      const slot = this.slots[i];
      if (slot && slot.itemId === ItemId.Log && slot.count >= 1) {
        foundIdx = i;
        break;
      }
    }
    if (foundIdx === -1) return false;

    const logSlot = this.slots[foundIdx]!;
    logSlot.count -= 1;
    if (logSlot.count <= 0) this.slots[foundIdx] = null;

    const leftover = this.addItemToInventory(ItemId.Wood, 4);
    if (leftover > 0) this.tossItemFromPlayer(ItemId.Wood, leftover);
    this.audio.playPlace(BlockId.Wood, BiomeId.Oak);
    this.emitHud();
    return true;
  }

  public autoFillRecipe(recipeId: string): boolean {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    if (recipe.needsTable && this.craftGridSize < 3) return false;

    this.returnHeldToInventory();
    this.returnCraftGridToInventory();

    // Check player has required items
    const neededCounts = new Map<ItemId, number>();
    for (const item of recipe.pattern) {
      if (item !== null) {
        neededCounts.set(item, (neededCounts.get(item) || 0) + 1);
      }
    }
    for (const [itemId, need] of neededCounts) {
      if (this.getTotalItemCount(itemId) < need) return false;
    }

    // Pull one item for each recipe cell into craftGrid
    const gridSize = this.craftGridSize;
    for (let ry = 0; ry < recipe.height; ry++) {
      for (let rx = 0; rx < recipe.width; rx++) {
        const want = recipe.pattern[ry * recipe.width + rx];
        if (want === null) continue;
        const targetIdx = ry * gridSize + rx;
        // Take 1 from inventory
        for (let i = 0; i < INVENTORY_SIZE; i++) {
          const slot = this.slots[i];
          if (slot && slot.itemId === want && slot.count >= 1) {
            this.craftGrid[targetIdx] = makeSlot(want, 1);
            slot.count -= 1;
            if (slot.count <= 0) this.slots[i] = null;
            break;
          }
        }
      }
    }

    this.audio.playStep(BlockId.Wood, BiomeId.Oak);
    this.emitHud();
    return true;
  }

  public clickCraftGridSlot(index: number, rightClick: boolean): void {
    if (index < 0 || index >= this.craftGrid.length) return;
    this.handleSlotInteraction(this.craftGrid, index, 'craft', rightClick);
  }

  public clickCraftOutput(shiftClick: boolean): void {
    const match = matchCraftingRecipe(this.craftGrid, this.craftGridSize);
    if (!match) return;

    const maxCrafts = shiftClick
      ? Math.max(
          1,
          Math.min(
            ...match.consumeIndices.map((idx) => this.craftGrid[idx]?.count ?? 0),
          ),
        )
      : 1;

    if (shiftClick) {
      for (let c = 0; c < maxCrafts; c++) {
        const cur = matchCraftingRecipe(this.craftGrid, this.craftGridSize);
        if (!cur) break;
        const leftover = this.addItemToInventory(
          cur.output.itemId,
          cur.output.count,
          cur.output.durability,
        );
        if (leftover > 0) break;
        for (const idx of cur.consumeIndices) {
          const s = this.craftGrid[idx];
          if (s) {
            s.count -= 1;
            if (s.count <= 0) this.craftGrid[idx] = null;
          }
        }
      }
      this.audio.playPlace(BlockId.CraftingTable, BiomeId.Oak);
      this.emitHud();
      return;
    }

    // Normal click: pick up into heldStack or stack onto identical heldStack
    const out = match.output;
    const def = ITEM_DEFS[out.itemId];
    if (!this.heldStack) {
      this.heldStack = { ...out };
      this.heldOrigin = null;
    } else if (
      this.heldStack.itemId === out.itemId &&
      def.maxStack > 1 &&
      this.heldStack.count + out.count <= def.maxStack
    ) {
      this.heldStack.count += out.count;
    } else {
      return;
    }

    for (const idx of match.consumeIndices) {
      const s = this.craftGrid[idx];
      if (s) {
        s.count -= 1;
        if (s.count <= 0) this.craftGrid[idx] = null;
      }
    }
    this.audio.playPlace(BlockId.Wood, BiomeId.Oak);
    this.emitHud();
  }

  private handleSlotInteraction(
    arr: Array<InventorySlot | null>,
    index: number,
    area: 'inv' | 'craft',
    rightClick: boolean,
  ): void {
    const slot = arr[index];

    if (!this.heldStack) {
      if (!slot) return;
      const def = ITEM_DEFS[slot.itemId];
      if (rightClick && slot.count > 1 && def.maxStack > 1 && !slot.sculptureData) {
        const take = Math.ceil(slot.count / 2);
        this.heldStack = { itemId: slot.itemId, count: take };
        this.heldOrigin = { area, index };
        slot.count -= take;
      } else {
        this.heldStack = { ...slot };
        this.heldOrigin = { area, index };
        arr[index] = null;
      }
      this.emitHud();
      return;
    }

    const held = this.heldStack;
    const heldDef = ITEM_DEFS[held.itemId];
    const canStackHeld = heldDef.maxStack > 1 && !held.sculptureData;

    if (rightClick && canStackHeld) {
      if (!slot) {
        arr[index] = { itemId: held.itemId, count: 1 };
        held.count -= 1;
        if (held.count <= 0) {
          this.heldStack = null;
          this.heldOrigin = null;
        }
        this.emitHud();
        return;
      }
      if (slot.itemId === held.itemId && !slot.sculptureData && slot.count < heldDef.maxStack) {
        slot.count += 1;
        held.count -= 1;
        if (held.count <= 0) {
          this.heldStack = null;
          this.heldOrigin = null;
        }
        this.emitHud();
        return;
      }
    }

    if (!slot) {
      arr[index] = held;
      this.heldStack = null;
      this.heldOrigin = null;
    } else if (
      slot.itemId === held.itemId &&
      canStackHeld &&
      !slot.sculptureData &&
      slot.count < heldDef.maxStack
    ) {
      const take = Math.min(held.count, heldDef.maxStack - slot.count);
      slot.count += take;
      held.count -= take;
      if (held.count <= 0) {
        this.heldStack = null;
        this.heldOrigin = null;
      }
    } else {
      arr[index] = held;
      this.heldStack = slot;
      this.heldOrigin = { area, index };
    }
    this.emitHud();
  }

  public setSelectedSlot(index: number): void {
    const clamped = ((index % HOTBAR_SIZE) + HOTBAR_SIZE) % HOTBAR_SIZE;
    if (this.selectedSlot === clamped) return;
    this.selectedSlot = clamped;
    this.resetMining();
    this.emitHud();
  }

  public beginHoldSlot(index: number): boolean {
    if (index < 0 || index >= HOTBAR_SIZE) return false;
    if (this.heldStack) return false;
    const slot = this.slots[index];
    if (!slot) return false;
    this.heldStack = { ...slot };
    this.heldOrigin = { area: 'inv', index };
    this.slots[index] = null;
    this.emitHud();
    return true;
  }

  public placeHeldOnSlot(targetIndex: number): void {
    if (!this.heldStack) return;
    if (targetIndex < 0 || targetIndex >= HOTBAR_SIZE) {
      this.returnHeldToInventory();
      this.emitHud();
      return;
    }
    const held = this.heldStack;
    const origin = this.heldOrigin;
    const target = this.slots[targetIndex];
    const def = ITEM_DEFS[held.itemId];

    if (!target) {
      this.slots[targetIndex] = held;
      this.heldStack = null;
      this.heldOrigin = null;
    } else if (
      this.playMode === 'survival' &&
      target.itemId === held.itemId &&
      def.maxStack > 1 &&
      target.count < def.maxStack
    ) {
      const take = Math.min(held.count, def.maxStack - target.count);
      target.count += take;
      held.count -= take;
      if (held.count <= 0) {
        this.heldStack = null;
        this.heldOrigin = null;
      } else {
        this.returnHeldToInventory();
      }
    } else {
      this.slots[targetIndex] = held;
      if (origin && origin.area === 'inv' && origin.index !== targetIndex && !this.slots[origin.index]) {
        this.slots[origin.index] = target;
        this.heldStack = null;
        this.heldOrigin = null;
      } else {
        this.heldStack = target;
        this.heldOrigin = { area: 'inv', index: targetIndex };
        if (this.uiScreen === 'none') {
          this.returnHeldToInventory();
        }
      }
    }
    this.emitHud();
  }

  public cancelHeldDrag(): void {
    if (!this.heldStack) return;
    this.returnHeldToInventory();
    this.emitHud();
  }

  public clickInventorySlot(index: number, rightClick: boolean, shiftClick = false): void {
    if (index < 0 || index >= INVENTORY_SIZE) return;
    if (shiftClick && !this.heldStack) {
      const slot = this.slots[index];
      if (!slot) return;
      // Quick-shift between hotbar (0..8) and backpack (9..35)
      const start = index < HOTBAR_SIZE ? HOTBAR_SIZE : 0;
      const end = index < HOTBAR_SIZE ? INVENTORY_SIZE : HOTBAR_SIZE;
      const def = ITEM_DEFS[slot.itemId];
      if (def.maxStack > 1 && !slot.sculptureData) {
        for (let i = start; i < end && slot.count > 0; i++) {
          const target = this.slots[i];
          if (target && target.itemId === slot.itemId && !target.sculptureData && target.count < def.maxStack) {
            const take = Math.min(slot.count, def.maxStack - target.count);
            target.count += take;
            slot.count -= take;
          }
        }
      }
      if (slot.count > 0) {
        for (let i = start; i < end; i++) {
          if (!this.slots[i]) {
            this.slots[i] = { ...slot };
            slot.count = 0;
            break;
          }
        }
      }
      if (slot.count <= 0) this.slots[index] = null;
      this.emitHud();
      return;
    }

    this.handleSlotInteraction(this.slots, index, 'inv', rightClick);
  }

  public clickArmorSlot(slotKey: ArmorSlotKey): void {
    const current = this.armorSlots[slotKey];
    const held = this.heldStack;
    if (!held) {
      if (!current) return;
      this.heldStack = current;
      this.heldOrigin = { area: 'inv', index: 0 };
      this.armorSlots[slotKey] = null;
      this.emitHud();
      return;
    }
    const def = ITEM_DEFS[held.itemId];
    if (def.armorSlot !== slotKey) return;
    this.armorSlots[slotKey] = { ...held, count: 1 };
    if (held.count > 1) {
      held.count -= 1;
      if (current) this.addItemToInventory(current.itemId, 1, current.durability);
    } else {
      this.heldStack = current;
      this.heldOrigin = current ? { area: 'inv', index: 0 } : null;
    }
    this.audio.playPlace(BlockId.IronOre, BiomeId.Oak);
    this.emitHud();
  }

  private getArmorDefense(): number {
    let total = 0;
    for (const k of ['helmet', 'chestplate', 'leggings', 'boots'] as const) {
      const s = this.armorSlots[k];
      if (s) total += ITEM_DEFS[s.itemId].armorDefense ?? 0;
    }
    return total;
  }

  public pickCreativeItem(itemId: ItemId): void {
    if (this.playMode !== 'creative') return;
    this.heldStack = makeSlot(itemId, 1);
    this.heldOrigin = { area: 'creative', index: -1 };
    this.emitHud();
  }

  public dropHeldStack(): boolean {
    if (!this.heldStack) return false;
    const dropped = this.heldStack;
    this.heldStack = null;
    this.heldOrigin = null;
    this.tossItemFromPlayer(dropped.itemId, dropped.count, dropped.durability, dropped.sculptureData);
    this.audio.playStep(BlockId.Wood, this.worldGen.getBiomeAt(this.px, this.pz));
    this.emitHud();
    return true;
  }

  public dropSelected(dropAll: boolean): boolean {
    const slot = this.slots[this.selectedSlot];
    if (!slot) return false;
    const def = ITEM_DEFS[slot.itemId];
    const dropCount = this.playMode === 'creative' ? 1 : dropAll ? slot.count : 1;
    const itemId = slot.itemId;
    const durability = slot.durability;
    const sculptureData = slot.sculptureData;

    if (this.playMode === 'survival') {
      if (def.maxStack === 1 || sculptureData !== undefined || dropCount >= slot.count) {
        this.slots[this.selectedSlot] = null;
      } else {
        slot.count -= dropCount;
      }
    }
    this.tossItemFromPlayer(itemId, dropCount, durability, sculptureData);
    this.audio.playStep(def.placeBlockId ?? BlockId.Wood, this.worldGen.getBiomeAt(this.px, this.pz));
    this.emitHud();
    return true;
  }

  public toggleFly(): void {
    if (this.playMode !== 'creative') return;
    this.flying = !this.flying;
    if (this.flying) {
      this.vy = 0;
      this.peakFallSpeed = 0;
    }
    this.emitHud();
  }

  public toggleSound(): void {
    this.audio.unlock();
    this.audio.enabled = !this.audio.enabled;
    this.emitHud();
  }

  private setBedMessage(msg: string): void {
    this.bedMessage = msg;
    this.bedMessageTimer = 2.8;
    this.emitHud();
  }

  public respawn(): void {
    if (this.bedSpawnPoint) {
      const bx = Math.floor(this.bedSpawnPoint.x);
      const by = Math.floor(this.bedSpawnPoint.y - BED_HEIGHT);
      const bz = Math.floor(this.bedSpawnPoint.z);
      if (isBedBlock(this.getVoxel(bx, by, bz))) {
        this.px = this.bedSpawnPoint.x;
        this.py = this.bedSpawnPoint.y + 0.1;
        this.pz = this.bedSpawnPoint.z;
        this.vx = 0;
        this.vy = 0;
        this.vz = 0;
        this.peakFallSpeed = 0;
        this.onGround = false;
        this.health = MAX_HEALTH;
        this.hurtFlash = 0;
        this.emitHud();
        return;
      }
      this.bedSpawnPoint = null;
    }

    const spawn = this.worldGen.findSpawnPosition();
    this.px = spawn.x;
    this.py = spawn.y + 1;
    this.pz = spawn.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.peakFallSpeed = 0;
    this.yaw = spawn.yaw;
    this.pitch = -0.06;
    this.onGround = false;
    this.health = MAX_HEALTH;
    this.hunger = MAX_HUNGER;
    this.hungerExhaustion = 0;
    this.hungerRegenTimer = 0;
    this.hungerStarveTimer = 0;
    this.hurtFlash = 0;
    this.emitHud();
  }

  private applyDamage(amount: number): void {
    if (this.playMode !== 'survival' || amount <= 0) return;
    const defense = this.getArmorDefense();
    // Each armor point reduces damage by 4% (full Iron = 15 pts = 60% reduction)
    const reduced = defense > 0 ? Math.max(1, Math.round(amount * (1 - defense * 0.04))) : amount;
    if (defense > 0) {
      for (const k of ['helmet', 'chestplate', 'leggings', 'boots'] as const) {
        const piece = this.armorSlots[k];
        if (!piece) continue;
        const def = ITEM_DEFS[piece.itemId];
        if (def.maxDurability !== undefined) {
          const nextDur = (piece.durability ?? def.maxDurability) - 1;
          if (nextDur <= 0) {
            this.armorSlots[k] = null;
            this.audio.playToolBreak();
          } else {
            piece.durability = nextDur;
          }
        }
      }
    }
    this.health = Math.max(0, this.health - reduced);
    this.hurtFlash = 1;
    this.audio.playHurt();
    if (this.health <= 0) {
      this.respawn();
      this.hurtFlash = 0.85;
    } else {
      this.emitHud();
    }
  }

  public requestLock(): void {
    // Never request pointer lock on coarse touch-only phones/tablets
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(hover: none) and (pointer: coarse)').matches
    ) {
      return;
    }
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Gracefully fall back to click-drag look if iframe disallows pointer lock
          });
        }
      }
    } catch {
      // Ignore pointer lock rejection inside restricted sandboxes
    }
  }

  private exitLock(): void {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  private ensureChunkData(cx: number, cz: number): ChunkData {
    const key = chunkKey(cx, cz);
    const existing = this.chunks.get(key);
    if (existing) return existing;

    const { voxels, biomes, heights } = this.worldGen.generateChunkVoxels(cx, cz);

    // Apply any persisted multiplayer block edits belonging to this chunk
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    for (const [editKey, edit] of this.pendingBlockEdits) {
      const lx = edit.x - baseX;
      const lz = edit.z - baseZ;
      if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE && edit.y >= 0 && edit.y < WORLD_HEIGHT) {
        voxels[voxelIndex(lx, edit.y, lz)] = edit.blockId;
        if (hasMetaBlock(edit.blockId)) {
          this.blockMeta.set(editKey, edit.meta);
        } else {
          this.blockMeta.delete(editKey);
        }
        if (edit.blockId === BlockId.Sculpture) {
          this.ensureSculptureMesh(edit.x, edit.y, edit.z);
        }
        this.pendingBlockEdits.delete(editKey);
      }
    }

    // Restore saved single-player sculptures belonging to this chunk
    if (!this.isMultiplayer && this.sculptures.size > 0) {
      for (const [sKey, sData] of this.sculptures) {
        const parts = sKey.split(',').map(Number);
        if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) continue;
        const [sx, sy, sz] = parts;
        const lx = sx - baseX;
        const lz = sz - baseZ;
        if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE && sy >= 0 && sy < WORLD_HEIGHT) {
          voxels[voxelIndex(lx, sy, lz)] = BlockId.Sculpture;
          this.ensureSculptureMesh(sx, sy, sz, sData);
        }
      }
    }

    // Initialize lone house furniture metadata, starter chest loot, and peaceful main-skin Villager
    const houses = this.worldGen.getLoneHousesInChunk(cx, cz);
    for (const h of houses) {
      if (this.initializedHouses.has(h.id)) continue;
      this.initializedHouses.add(h.id);
      this.blockMeta.set(`${h.doorX},${h.doorY},${h.doorZ}`, 0);
      this.blockMeta.set(`${h.doorX},${h.doorY + 1},${h.doorZ}`, 0);
      this.blockMeta.set(`${h.bedX},${h.bedY},${h.bedZ}`, 2);
      this.blockMeta.set(`${h.bedHeadX},${h.bedY},${h.bedHeadZ}`, 2);
      this.blockMeta.set(`${h.furnaceX},${h.furnaceY},${h.furnaceZ}`, 3);
      this.blockMeta.set(`${h.chestX},${h.chestY},${h.chestZ}`, 3);

      const chestSlots = this.getOrCreateChest(h.chestX, h.chestY, h.chestZ);
      if (!chestSlots.some(Boolean)) {
        populateHouseChestLoot(
          chestSlots,
          this.worldGen.seed,
          this.lootSessionSalt,
          h.chestX,
          h.chestY,
          h.chestZ,
        );
      }

      if (!this.mobs.hasSpawnedHome(h.id)) {
        this.mobs.spawnMob('villager', h.wx + 0.5, h.baseY, h.wz + 0.5, {
          x: h.wx + 0.5,
          y: h.baseY,
          z: h.wz + 0.5,
          key: h.id,
        });
      }
    }

    const chunk: ChunkData = {
      cx,
      cz,
      key,
      voxels,
      biomes,
      heights,
      mesh: null,
      dirty: true,
    };
    this.chunks.set(key, chunk);
    return chunk;
  }

  private getVoxel(wx: number, y: number, wz: number): BlockId {
    if (y < 0 || y >= WORLD_HEIGHT) return BlockId.Air;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return BlockId.Air;
    const lx = wx - cx * CHUNK_SIZE;
    const lz = wz - cz * CHUNK_SIZE;
    return chunk.voxels[voxelIndex(lx, y, lz)] as BlockId;
  }

  private setVoxel(wx: number, y: number, wz: number, blockId: BlockId): boolean {
    if (y < 0 || y >= WORLD_HEIGHT) return false;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return false;

    const lx = wx - cx * CHUNK_SIZE;
    const lz = wz - cz * CHUNK_SIZE;
    const idx = voxelIndex(lx, y, lz);
    if (chunk.voxels[idx] === blockId) return false;

    chunk.voxels[idx] = blockId;
    chunk.dirty = true;
    this.rebuildChunkMesh(cx, cz);

    if (lx === 0) this.markDirtyAndRebuild(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) this.markDirtyAndRebuild(cx + 1, cz);
    if (lz === 0) this.markDirtyAndRebuild(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) this.markDirtyAndRebuild(cx, cz + 1);

    return true;
  }

  private markDirtyAndRebuild(cx: number, cz: number): void {
    const neighbor = this.chunks.get(chunkKey(cx, cz));
    if (neighbor) {
      neighbor.dirty = true;
      this.rebuildChunkMesh(cx, cz);
    }
  }

  private rebuildChunkMesh(cx: number, cz: number): void {
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return;

    const geometry = buildChunkGeometry(
      cx,
      cz,
      chunk.voxels,
      chunk.biomes,
      (wx, y, wz) => this.getVoxel(wx, y, wz),
      (wx, y, wz) => this.blockMeta.get(`${wx},${y},${wz}`) ?? 0,
    );

    if (chunk.mesh) {
      chunk.mesh.geometry.dispose();
      chunk.mesh.geometry = geometry;
    } else {
      const mesh = new THREE.Mesh(geometry, this.chunkMaterial);
      mesh.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = true;
      chunk.mesh = mesh;
      this.worldGroup.add(mesh);
    }
    chunk.dirty = false;
  }

  private streamChunks(): void {
    const pcx = Math.floor(this.px / CHUNK_SIZE);
    const pcz = Math.floor(this.pz / CHUNK_SIZE);

    if (pcx !== this.lastPlayerChunkX || pcz !== this.lastPlayerChunkZ) {
      this.lastPlayerChunkX = pcx;
      this.lastPlayerChunkZ = pcz;

      const unloadDist = RENDER_RADIUS_CHUNKS + 2;
      for (const [key, chunk] of this.chunks) {
        if (Math.abs(chunk.cx - pcx) > unloadDist || Math.abs(chunk.cz - pcz) > unloadDist) {
          if (chunk.mesh) {
            this.worldGroup.remove(chunk.mesh);
            chunk.mesh.geometry.dispose();
          }
          this.chunks.delete(key);
        }
      }
    }

    const pending: Array<{ cx: number; cz: number; dist: number }> = [];
    for (let dz = -RENDER_RADIUS_CHUNKS; dz <= RENDER_RADIUS_CHUNKS; dz++) {
      for (let dx = -RENDER_RADIUS_CHUNKS; dx <= RENDER_RADIUS_CHUNKS; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const existing = this.chunks.get(chunkKey(cx, cz));
        if (!existing || existing.dirty || !existing.mesh) {
          pending.push({ cx, cz, dist: dx * dx + dz * dz });
        }
      }
    }
    if (pending.length === 0) return;
    pending.sort((a, b) => a.dist - b.dist);

    const budget = Math.min(pending.length, MAX_CHUNKS_PER_FRAME);
    for (let i = 0; i < budget; i++) {
      const { cx, cz } = pending[i];
      const existed = this.chunks.has(chunkKey(cx, cz));
      this.ensureChunkData(cx, cz);
      this.rebuildChunkMesh(cx, cz);
      if (!existed) {
        const dirs = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];
        for (const [ox, oz] of dirs) {
          const n = this.chunks.get(chunkKey(cx + ox, cz + oz));
          if (n && n.mesh) n.dirty = true;
        }
      }
    }
  }

  private raycastVoxel(): RaycastHit | null {
    _rayOrigin.copy(this.camera.position);
    this.camera.getWorldDirection(_rayDir).normalize();

    let x = Math.floor(_rayOrigin.x);
    let y = Math.floor(_rayOrigin.y);
    let z = Math.floor(_rayOrigin.z);

    const stepX = _rayDir.x >= 0 ? 1 : -1;
    const stepY = _rayDir.y >= 0 ? 1 : -1;
    const stepZ = _rayDir.z >= 0 ? 1 : -1;

    const tDeltaX = _rayDir.x !== 0 ? Math.abs(1 / _rayDir.x) : 1e30;
    const tDeltaY = _rayDir.y !== 0 ? Math.abs(1 / _rayDir.y) : 1e30;
    const tDeltaZ = _rayDir.z !== 0 ? Math.abs(1 / _rayDir.z) : 1e30;

    let tMaxX =
      _rayDir.x !== 0
        ? (stepX > 0 ? x + 1 - _rayOrigin.x : _rayOrigin.x - x) * tDeltaX
        : 1e30;
    let tMaxY =
      _rayDir.y !== 0
        ? (stepY > 0 ? y + 1 - _rayOrigin.y : _rayOrigin.y - y) * tDeltaY
        : 1e30;
    let tMaxZ =
      _rayDir.z !== 0
        ? (stepZ > 0 ? z + 1 - _rayOrigin.z : _rayOrigin.z - z) * tDeltaZ
        : 1e30;

    let nx = 0;
    let ny = 0;
    let nz = 0;
    let dist = 0;

    while (dist <= PLAYER_REACH) {
      if (y >= 0 && y < WORLD_HEIGHT) {
        const blockId = this.getVoxel(x, y, z);
        if (blockId !== BlockId.Air) {
          return { x, y, z, nx, ny, nz, blockId };
        }
      }

      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        dist = tMaxX;
        tMaxX += tDeltaX;
        x += stepX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        dist = tMaxY;
        tMaxY += tDeltaY;
        y += stepY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        z += stepZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }

    return null;
  }

  private spawnBlockParticles(
    wx: number,
    wy: number,
    wz: number,
    blockId: BlockId,
    biome: BiomeId,
  ): void {
    let baseR = 0.42;
    let baseG = 0.68;
    let baseB = 0.28;
    if (
      blockId === BlockId.Stone ||
      blockId === BlockId.StoneSlab ||
      blockId === BlockId.StoneStairs ||
      blockId === BlockId.Furnace
    ) {
      baseR = 0.56;
      baseG = 0.57;
      baseB = 0.6;
    } else if (blockId === BlockId.IronOre) {
      baseR = 0.72;
      baseG = 0.62;
      baseB = 0.54;
    } else if (blockId === BlockId.CoalOre) {
      baseR = 0.2;
      baseG = 0.21;
      baseB = 0.24;
    } else if (blockId === BlockId.Clay || blockId === BlockId.Sculpture) {
      baseR = 0.61;
      baseG = 0.65;
      baseB = 0.71;
    } else if (blockId === BlockId.Rail) {
      baseR = 0.68;
      baseG = 0.7;
      baseB = 0.74;
    } else if (blockId === BlockId.Cushion || isBedBlock(blockId)) {
      baseR = 0.82;
      baseG = 0.28;
      baseB = 0.26;
    } else if (blockId === BlockId.Wool) {
      baseR = 0.94;
      baseG = 0.93;
      baseB = 0.89;
    } else if (blockId === BlockId.Dirt || blockId === BlockId.Farmland) {
      baseR = 0.53;
      baseG = 0.37;
      baseB = 0.24;
    } else if (blockId === BlockId.Sand || biome === BiomeId.Sand) {
      baseR = 0.88;
      baseG = 0.78;
      baseB = 0.52;
    } else if (blockId === BlockId.StonyGrass) {
      baseR = 0.48;
      baseG = 0.55;
      baseB = 0.42;
    } else if (blockId === BlockId.Log) {
      baseR = 0.42;
      baseG = 0.31;
      baseB = 0.19;
    } else if (
      blockId === BlockId.Wood ||
      blockId === BlockId.OakSlab ||
      blockId === BlockId.OakStairs ||
      blockId === BlockId.CraftingTable ||
      blockId === BlockId.Sign ||
      isDoorBlock(blockId)
    ) {
      baseR = 0.7;
      baseG = 0.54;
      baseB = 0.32;
    } else if (blockId === BlockId.Leaves) {
      baseR = 0.28;
      baseG = 0.54;
      baseB = 0.2;
    }

    for (let i = 0; i < 12; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const shade = 0.78 + Math.random() * 0.38;
      this.particles.push({
        x: wx + 0.15 + Math.random() * 0.7,
        y: wy + 0.15 + Math.random() * 0.7,
        z: wz + 0.15 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * 3.8,
        vy: 1.6 + Math.random() * 3.2,
        vz: (Math.random() - 0.5) * 3.8,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.35,
        scale: 0.65 + Math.random() * 0.55,
        r: Math.min(1, baseR * shade),
        g: Math.min(1, baseG * shade),
        b: Math.min(1, baseB * shade),
      });
    }
  }

  private updateParticles(dt: number): void {
    let count = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(p.scale * (0.45 + 0.55 * t));
      _dummy.rotation.set(p.life * 6, p.life * 4.5, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(count, _dummy.matrix);
      _color.setRGB(p.r, p.g, p.b);
      this.particleMesh.setColorAt(count, _color);
      count++;
    }
    this.particleMesh.count = count;
    if (count > 0) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private consumeToolDurability(brokenBlock: BlockId): void {
    if (this.playMode !== 'survival') return;
    const slot = this.slots[this.selectedSlot];
    if (!slot) return;
    const def = ITEM_DEFS[slot.itemId];
    if (def.maxDurability === undefined) return;

    // Matching real Minecraft: swords take 2 durability when breaking non-leaf blocks
    const loss = def.toolKind === 'sword' && brokenBlock !== BlockId.Leaves ? 2 : 1;
    const current = slot.durability ?? def.maxDurability;
    const next = current - loss;
    if (next <= 0) {
      this.slots[this.selectedSlot] = null;
      this.audio.playToolBreak();
    } else {
      slot.durability = next;
    }
  }

  private completeBreakBlock(hit: RaycastHit, canHarvest: boolean): void {
    const biome = this.worldGen.getBiomeAt(hit.x, hit.z);
    if (!this.setVoxel(hit.x, hit.y, hit.z, BlockId.Air)) return;

    // Clear orientation metadata when breaking slabs, stairs, doors, beds, furnaces, or rails
    const key = `${hit.x},${hit.y},${hit.z}`;
    const prevMeta = this.blockMeta.get(key) ?? 0;
    if (hasMetaBlock(hit.blockId)) {
      this.blockMeta.delete(key);
    }

    // Breaking either half of a 2-block Oak Door clears its paired half too
    if (isDoorBlock(hit.blockId)) {
      const otherY = hit.blockId === BlockId.OakDoor ? hit.y + 1 : hit.y - 1;
      const expectedOther = hit.blockId === BlockId.OakDoor ? BlockId.OakDoorTop : BlockId.OakDoor;
      if (this.getVoxel(hit.x, otherY, hit.z) === expectedOther) {
        this.blockMeta.delete(`${hit.x},${otherY},${hit.z}`);
        this.setVoxel(hit.x, otherY, hit.z, BlockId.Air);
        this.callbacks.onLocalBlockEdit?.(hit.x, otherY, hit.z, BlockId.Air, 0);
      }
    }

    // Breaking either half of a 2-block Bed clears its paired half too
    if (isBedBlock(hit.blockId)) {
      const [dx, dz] = getBedOffset(prevMeta);
      const otherX = hit.blockId === BlockId.Bed ? hit.x + dx : hit.x - dx;
      const otherZ = hit.blockId === BlockId.Bed ? hit.z + dz : hit.z - dz;
      const expectedOther = hit.blockId === BlockId.Bed ? BlockId.BedHead : BlockId.Bed;
      if (this.getVoxel(otherX, hit.y, otherZ) === expectedOther) {
        this.blockMeta.delete(`${otherX},${hit.y},${otherZ}`);
        this.setVoxel(otherX, hit.y, otherZ, BlockId.Air);
        this.callbacks.onLocalBlockEdit?.(otherX, hit.y, otherZ, BlockId.Air, 0);
      }
    }

    // Retain carved/painted sculpture data when breaking a sculpture block
    let carriedSculptureData: string | undefined;
    if (hit.blockId === BlockId.Sculpture) {
      const savedState = this.sculptures.get(key);
      if (savedState && !isDefaultSculpture(savedState)) {
        carriedSculptureData = serializeSculpture(savedState);
      }
      this.removeSculptureAt(hit.x, hit.y, hit.z);
      this.saveSculpturesToLocalStorage();
      this.callbacks.onLocalSculptureDelete?.(hit.x, hit.y, hit.z);
    }

    // Return stored furnace items when breaking a furnace
    if (hit.blockId === BlockId.Furnace) {
      const st = this.furnaces.get(key);
      if (st) {
        const stacks = [st.input, st.fuel, st.output];
        for (const s of stacks) {
          if (!s || s.count <= 0) continue;
          const leftover = this.playMode === 'survival'
            ? this.addItemToInventory(s.itemId, s.count, s.durability, s.sculptureData)
            : 0;
          if (leftover > 0) {
            this.spawnDroppedItem(
              s.itemId,
              leftover,
              hit.x + 0.5,
              hit.y + 0.5,
              hit.z + 0.5,
              (Math.random() - 0.5) * 1.6,
              2.4,
              (Math.random() - 0.5) * 1.6,
              0.3,
              s.durability,
              s.sculptureData,
            );
          }
        }
        this.furnaces.delete(key);
        if (this.activeFurnaceKey === key) this.activeFurnaceKey = null;
      }
    }

    // Return stored chest items when breaking a chest
    if (hit.blockId === BlockId.Chest) {
      const cSlots = this.chests.get(key);
      if (cSlots) {
        for (const s of cSlots) {
          if (!s || s.count <= 0) continue;
          const leftover = this.playMode === 'survival'
            ? this.addItemToInventory(s.itemId, s.count, s.durability, s.sculptureData)
            : 0;
          if (leftover > 0) {
            this.spawnDroppedItem(
              s.itemId,
              leftover,
              hit.x + 0.5,
              hit.y + 0.5,
              hit.z + 0.5,
              (Math.random() - 0.5) * 1.6,
              2.4,
              (Math.random() - 0.5) * 1.6,
              0.3,
              s.durability,
              s.sculptureData,
            );
          }
        }
        this.chests.delete(key);
        if (this.activeChestKey === key) this.activeChestKey = null;
      }
    }

    // Remove 3D sign mesh if breaking a sign
    if (hit.blockId === BlockId.Sign) {
      const k = signKey(hit.x, hit.y, hit.z);
      const sign = this.signs.get(k);
      if (sign) {
        this.signGroupRoot.remove(sign.group);
        disposeSignMesh(sign);
        this.signs.delete(k);
      }
      this.callbacks.onLocalSignDelete?.(hit.x, hit.y, hit.z);
    }

    this.callbacks.onLocalBlockEdit?.(hit.x, hit.y, hit.z, BlockId.Air, 0);

    if (this.playMode === 'survival') {
      this.consumeToolDurability(hit.blockId);
      const dropItemId = blockToItemId(hit.blockId);
      if (canHarvest && dropItemId !== null) {
        const leftover = this.addItemToInventory(dropItemId, 1, undefined, carriedSculptureData);
        if (leftover > 0) {
          this.spawnDroppedItem(
            dropItemId,
            leftover,
            hit.x + 0.5,
            hit.y + 0.5,
            hit.z + 0.5,
            (Math.random() - 0.5) * 1.4,
            2.4,
            (Math.random() - 0.5) * 1.4,
            0.35,
            undefined,
            carriedSculptureData,
          );
        }
      }
      this.emitHud();
    } else if (carriedSculptureData) {
      // In Creative too, preserve a broken carved/painted sculpture so it can be placed back down
      const alreadyHas = this.slots.some(
        (s) => s?.itemId === ItemId.Sculpture && s.sculptureData === carriedSculptureData,
      );
      if (!alreadyHas) {
        this.addItemToInventory(ItemId.Sculpture, 1, undefined, carriedSculptureData);
        this.emitHud();
      }
    }
    this.swingSeq += 1;
    this.spawnBlockParticles(hit.x, hit.y, hit.z, hit.blockId, biome);
    this.audio.playBreak(hit.blockId, biome);
    this.resetMining();
    this.breakCooldown = 0.14;
    if (this.playMode === 'survival') {
      this.hungerExhaustion += 0.16;
    }
  }

  private updateMining(dt: number): void {
    this.breakCooldown = Math.max(0, this.breakCooldown - dt);

    if (
      this.playMode !== 'survival' ||
      (!this.isMouseLeftDown && !this.touchBreakHeld) ||
      this.uiScreen !== 'none' ||
      (this.dragMoved && !this.touchBreakHeld) ||
      !this.currentTarget
    ) {
      this.resetMining();
      return;
    }

    if (this.breakCooldown > 0) return;

    const hit = this.currentTarget;
    const key = `${hit.x},${hit.y},${hit.z}`;
    if (key !== this.miningTargetKey) {
      this.miningTargetKey = key;
      this.miningProgress = 0;
      this.miningHitSoundTimer = 0;
    }

    const activeSlot = this.slots[this.selectedSlot];
    const { seconds, canHarvest } = getBlockBreakTime(hit.blockId, activeSlot?.itemId ?? null);
    this.miningProgress += dt / Math.max(0.08, seconds);
    this.miningHitSoundTimer -= dt;

    if (this.miningHitSoundTimer <= 0) {
      this.miningHitSoundTimer = 0.22;
      this.swingSeq += 1;
      const biome = this.worldGen.getBiomeAt(hit.x, hit.z);
      this.audio.playHit(hit.blockId, biome);
    }

    // Smooth time-based darkening gradient: fades to 37% dark right before the block breaks
    this.crackMaterial.opacity = Math.min(0.37, Math.max(0, (this.miningProgress / 0.92) * 0.37));
    const bounds = this.getHighlightBounds(hit.x, hit.y, hit.z, hit.blockId);
    const [bx0, by0, bz0, bx1, by1, bz1] = bounds;
    this.crackMesh.scale.set(bx1 - bx0, by1 - by0, bz1 - bz0);
    this.crackMesh.position.set(
      hit.x + (bx0 + bx1) * 0.5,
      hit.y + (by0 + by1) * 0.5,
      hit.z + (bz0 + bz1) * 0.5,
    );
    this.crackMesh.visible = true;

    if (this.miningProgress >= 1) {
      this.completeBreakBlock(hit, canHarvest);
    }
  }

  private getHighlightBounds(
    bx: number,
    by: number,
    bz: number,
    blockId: BlockId,
  ): [number, number, number, number, number, number] {
    if (isSlabBlock(blockId)) {
      return getSlabBounds(this.blockMeta.get(`${bx},${by},${bz}`) ?? 0);
    }
    if (blockId === BlockId.Cushion) {
      return [0.04, 0, 0.04, 0.96, CUSHION_HEIGHT, 0.96];
    }
    if (isBedBlock(blockId)) {
      return [0.02, 0, 0.02, 0.98, BED_HEIGHT, 0.98];
    }
    if (blockId === BlockId.Rail) {
      return [0, 0, 0, 1, 0.14, 1];
    }
    if (isDoorBlock(blockId)) {
      return getDoorBounds(this.blockMeta.get(`${bx},${by},${bz}`) ?? 0);
    }
    return [0, 0, 0, 1, 1, 1];
  }

  private handleRightClickAction(): void {
    const sneaking =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyC');

    // Right-click a minecart entity to mount & ride
    if (!sneaking && this.ridingCartId === null) {
      const cart = this.raycastMinecart();
      if (cart) {
        this.ridingCartId = cart.id;
        this.vx = 0;
        this.vy = 0;
        this.vz = 0;
        this.peakFallSpeed = 0;
        this.flying = false;
        this.audio.playCartMount();
        this.emitHud();
        return;
      }
    }

    const hit = this.currentTarget;

    // Interactive world blocks first (unless sneaking with Shift)
    if (hit && !sneaking) {
      if (hit.blockId === BlockId.CraftingTable) {
        this.openCraftingTable();
        return;
      }
      if (hit.blockId === BlockId.Furnace) {
        this.openFurnace(hit.x, hit.y, hit.z);
        return;
      }
      if (hit.blockId === BlockId.Chest) {
        this.openChest(hit.x, hit.y, hit.z);
        return;
      }
      if (hit.blockId === BlockId.Sculpture) {
        this.openSculptureEditor(hit.x, hit.y, hit.z);
        return;
      }
      if (hit.blockId === BlockId.Sign) {
        this.openSignEditor(signKey(hit.x, hit.y, hit.z));
        return;
      }
      if (isDoorBlock(hit.blockId)) {
        const lowerY = hit.blockId === BlockId.OakDoor ? hit.y : hit.y - 1;
        const lowerKey = `${hit.x},${lowerY},${hit.z}`;
        const upperKey = `${hit.x},${lowerY + 1},${hit.z}`;
        const prevMeta = this.blockMeta.get(lowerKey) ?? 0;
        const nextMeta = prevMeta ^ 4; // Toggle open bit
        const isOpen = (nextMeta & 4) !== 0;

        this.blockMeta.set(lowerKey, nextMeta);
        if (this.getVoxel(hit.x, lowerY + 1, hit.z) === BlockId.OakDoorTop) {
          this.blockMeta.set(upperKey, nextMeta);
          this.callbacks.onLocalBlockEdit?.(hit.x, lowerY + 1, hit.z, BlockId.OakDoorTop, nextMeta);
        }
        this.callbacks.onLocalBlockEdit?.(hit.x, lowerY, hit.z, BlockId.OakDoor, nextMeta);

        const cx = Math.floor(hit.x / CHUNK_SIZE);
        const cz = Math.floor(hit.z / CHUNK_SIZE);
        this.markDirtyAndRebuild(cx, cz);
        this.audio.playDoorToggle(isOpen);
        this.swingSeq += 1;
        return;
      }
      if (isBedBlock(hit.blockId)) {
        this.bedSpawnPoint = { x: hit.x + 0.5, y: hit.y + BED_HEIGHT, z: hit.z + 0.5 };
        const canSleep =
          this.isNightState || (this.timeOfDay >= 0.48 && this.timeOfDay < 0.96);
        if (canSleep) {
          this.timeOfDay = 0.05;
          this.isNightState = false;
          this.health = MAX_HEALTH;
          this.setBedMessage('Good morning! Respawn point set.');
          this.audio.playBounce();
        } else {
          this.setBedMessage('Respawn point set. Sleep at night!');
          this.audio.playStep(BlockId.Wool, BiomeId.Oak);
        }
        this.swingSeq += 1;
        return;
      }
    }

    const activeSlot = this.slots[this.selectedSlot];
    if (activeSlot && activeSlot.count > 0) {
      const def = ITEM_DEFS[activeSlot.itemId];

      // Right-click to eat food (e.g., Porkchop) in Survival when hungry or hurt
      if ((def.healAmount && def.healAmount > 0) || (def.hungerAmount && def.hungerAmount > 0)) {
        const canEat =
          this.playMode === 'survival' &&
          ((def.hungerAmount && this.hunger < MAX_HUNGER) ||
            (def.healAmount && this.health < MAX_HEALTH));
        if (canEat) {
          if (def.hungerAmount) {
            this.hunger = Math.min(MAX_HUNGER, this.hunger + def.hungerAmount);
          }
          if (def.healAmount) {
            this.health = Math.min(MAX_HEALTH, this.health + def.healAmount);
          }
          activeSlot.count -= 1;
          if (activeSlot.count <= 0) this.slots[this.selectedSlot] = null;
          this.swingSeq += 1;
          this.audio.playBounce();
          this.emitHud();
          return;
        }
        if (!hit) return;
      }

      // Right-click while holding an armor piece to quick-equip or swap
      if (def.armorSlot) {
        const key = def.armorSlot;
        const equipped = this.armorSlots[key];
        this.armorSlots[key] = { ...activeSlot, count: 1 };
        if (activeSlot.count > 1) {
          activeSlot.count -= 1;
          if (equipped) {
            this.addItemToInventory(equipped.itemId, equipped.count, equipped.durability);
          }
        } else {
          this.slots[this.selectedSlot] = equipped ? { ...equipped } : null;
        }
        this.swingSeq += 1;
        this.audio.playPlace(BlockId.IronOre, BiomeId.Oak);
        this.emitHud();
        return;
      }

      if (!hit) return;
      // Spawn minecart on a placed rail
      if (activeSlot.itemId === ItemId.Minecart && hit.blockId === BlockId.Rail) {
        const meta = this.blockMeta.get(`${hit.x},${hit.y},${hit.z}`) ?? 0;
        this.spawnMinecart(hit.x, hit.y, hit.z, meta);
        if (this.playMode === 'survival') {
          activeSlot.count -= 1;
          if (activeSlot.count <= 0) this.slots[this.selectedSlot] = null;
        }
        this.swingSeq += 1;
        this.audio.playPlace(BlockId.IronOre, BiomeId.Oak);
        this.emitHud();
        return;
      }

      // Hoe tills Grass or Dirt into Farmland
      if (
        def.toolKind === 'hoe' &&
        (hit.blockId === BlockId.Grass || hit.blockId === BlockId.Dirt || hit.blockId === BlockId.StonyGrass) &&
        hit.y + 1 < WORLD_HEIGHT &&
        this.getVoxel(hit.x, hit.y + 1, hit.z) === BlockId.Air
      ) {
        if (this.setVoxel(hit.x, hit.y, hit.z, BlockId.Farmland)) {
          this.consumeToolDurability(hit.blockId);
          this.callbacks.onLocalBlockEdit?.(hit.x, hit.y, hit.z, BlockId.Farmland, 0);
          this.swingSeq += 1;
          this.audio.playTill();
          this.emitHud();
          return;
        }
      }
    }

    this.placeAtTargetBlock();
  }

  private placeAtTargetBlock(): void {
    const hit = this.currentTarget;
    if (!hit) return;
    const activeSlot = this.slots[this.selectedSlot];
    if (!activeSlot || activeSlot.count <= 0) return;

    const def = ITEM_DEFS[activeSlot.itemId];
    const blockToPlace = def.placeBlockId;
    if (blockToPlace === undefined) return;

    const tx = hit.x + hit.nx;
    const ty = hit.y + hit.ny;
    const tz = hit.z + hit.nz;
    if (ty < 0 || ty >= WORLD_HEIGHT) return;

    // 2-block-tall Oak Door requires clear headroom at ty+1
    if (blockToPlace === BlockId.OakDoor) {
      if (ty + 1 >= WORLD_HEIGHT || this.getVoxel(tx, ty + 1, tz) !== BlockId.Air) {
        return;
      }
    }

    // Compute placement orientation purely from player look direction
    let placeMeta = 0;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    let bedHeadX = tx;
    let bedHeadZ = tz;
    if (blockToPlace === BlockId.Bed) {
      // Head extends away from the player: 0:+Z, 1:-X, 2:-Z, 3:+X
      placeMeta = Math.abs(fx) > Math.abs(fz) ? (fx >= 0 ? 3 : 1) : (fz >= 0 ? 0 : 2);
      const [dx, dz] = getBedOffset(placeMeta);
      bedHeadX = tx + dx;
      bedHeadZ = tz + dz;
      if (this.getVoxel(bedHeadX, ty, bedHeadZ) !== BlockId.Air) {
        return;
      }
    } else if (isSlabBlock(blockToPlace)) {
      this.camera.getWorldDirection(_rayDir).normalize();
      const ax = Math.abs(_rayDir.x);
      const ay = Math.abs(_rayDir.y);
      const az = Math.abs(_rayDir.z);
      if (ay >= ax && ay >= az) {
        placeMeta = _rayDir.y < 0 ? 0 : 1;
      } else if (az >= ax) {
        placeMeta = _rayDir.z >= 0 ? 2 : 3;
      } else {
        placeMeta = _rayDir.x >= 0 ? 4 : 5;
      }
    } else if (isStairBlock(blockToPlace)) {
      placeMeta = Math.abs(fx) > Math.abs(fz) ? (fx >= 0 ? 2 : 3) : (fz >= 0 ? 0 : 1);
    } else if (blockToPlace === BlockId.Furnace || blockToPlace === BlockId.Chest) {
      // Front face points back toward the player
      placeMeta = Math.abs(fx) > Math.abs(fz) ? (fx >= 0 ? 3 : 2) : (fz >= 0 ? 1 : 0);
    } else if (blockToPlace === BlockId.OakDoor) {
      // Closed door sits flush on the hinge facing the player
      placeMeta = Math.abs(fx) > Math.abs(fz) ? (fx >= 0 ? 3 : 2) : (fz >= 0 ? 1 : 0);
    } else if (blockToPlace === BlockId.Rail) {
      // Auto-align with adjacent X/Z rails when available, else player look direction
      const railEastWest =
        this.getVoxel(tx + 1, ty, tz) === BlockId.Rail ||
        this.getVoxel(tx - 1, ty, tz) === BlockId.Rail;
      const railNorthSouth =
        this.getVoxel(tx, ty, tz + 1) === BlockId.Rail ||
        this.getVoxel(tx, ty, tz - 1) === BlockId.Rail;
      if (railEastWest && !railNorthSouth) {
        placeMeta = 1;
      } else if (railNorthSouth && !railEastWest) {
        placeMeta = 0;
      } else {
        placeMeta = Math.abs(fx) > Math.abs(fz) ? 1 : 0;
      }
    }

    if (blockToPlace !== BlockId.Sign && blockToPlace !== BlockId.Rail) {
      const pMinX = this.px - PLAYER_HALF_WIDTH;
      const pMaxX = this.px + PLAYER_HALF_WIDTH;
      const pMinY = this.py;
      const pMaxY = this.py + PLAYER_HEIGHT;
      const pMinZ = this.pz - PLAYER_HALF_WIDTH;
      const pMaxZ = this.pz + PLAYER_HALF_WIDTH;
      let bx0 = 0, by0 = 0, bz0 = 0, bx1 = 1, by1 = 1, bz1 = 1;
      if (isSlabBlock(blockToPlace)) {
        [bx0, by0, bz0, bx1, by1, bz1] = getSlabBounds(placeMeta);
      } else if (blockToPlace === BlockId.Cushion) {
        [bx0, by0, bz0, bx1, by1, bz1] = [0.04, 0, 0.04, 0.96, CUSHION_HEIGHT, 0.96];
      } else if (blockToPlace === BlockId.Bed) {
        [bx0, by0, bz0, bx1, by1, bz1] = [0.02, 0, 0.02, 0.98, BED_HEIGHT, 0.98];
      } else if (blockToPlace === BlockId.OakDoor) {
        [bx0, by0, bz0, bx1, by1, bz1] = getDoorBounds(placeMeta);
      }
      const overlapsPlayer =
        tx + bx0 < pMaxX &&
        tx + bx1 > pMinX &&
        ty + by0 < pMaxY &&
        ty + by1 > pMinY &&
        tz + bz0 < pMaxZ &&
        tz + bz1 > pMinZ;
      if (overlapsPlayer) return;
      if (blockToPlace === BlockId.Bed) {
        const overlapsHead =
          bedHeadX + bx0 < pMaxX &&
          bedHeadX + bx1 > pMinX &&
          ty + by0 < pMaxY &&
          ty + by1 > pMinY &&
          bedHeadZ + bz0 < pMaxZ &&
          bedHeadZ + bz1 > pMinZ;
        if (overlapsHead) return;
      }
    }

    const metaKey = `${tx},${ty},${tz}`;
    const prevMeta = this.blockMeta.get(metaKey);
    if (hasMetaBlock(blockToPlace)) {
      this.blockMeta.set(metaKey, placeMeta);
    } else {
      this.blockMeta.delete(metaKey);
    }

    if (this.setVoxel(tx, ty, tz, blockToPlace)) {
      if (blockToPlace === BlockId.OakDoor) {
        this.blockMeta.set(`${tx},${ty + 1},${tz}`, placeMeta);
        this.setVoxel(tx, ty + 1, tz, BlockId.OakDoorTop);
        this.callbacks.onLocalBlockEdit?.(tx, ty + 1, tz, BlockId.OakDoorTop, placeMeta);
      }
      if (blockToPlace === BlockId.Bed) {
        this.blockMeta.set(`${bedHeadX},${ty},${bedHeadZ}`, placeMeta);
        this.setVoxel(bedHeadX, ty, bedHeadZ, BlockId.BedHead);
        this.callbacks.onLocalBlockEdit?.(bedHeadX, ty, bedHeadZ, BlockId.BedHead, placeMeta);
      }
      if (blockToPlace === BlockId.Furnace) {
        this.getOrCreateFurnace(tx, ty, tz);
      }
      if (blockToPlace === BlockId.Chest) {
        this.getOrCreateChest(tx, ty, tz);
      }
      if (blockToPlace === BlockId.Sculpture) {
        const restored = activeSlot.sculptureData
          ? deserializeSculpture(activeSlot.sculptureData)
          : null;
        if (restored) {
          this.ensureSculptureMesh(tx, ty, tz, restored);
          this.saveSculpturesToLocalStorage();
          this.scheduleSculptureSave(metaKey);
          this.flushPendingSculptureSaves();
        } else {
          this.ensureSculptureMesh(tx, ty, tz);
        }
      }

      if (this.playMode === 'survival') {
        activeSlot.count -= 1;
        if (activeSlot.count <= 0) {
          this.slots[this.selectedSlot] = null;
        }
      }
      this.swingSeq += 1;
      const biome = this.worldGen.getBiomeAt(tx, tz);
      this.audio.playPlace(blockToPlace, biome);

      this.callbacks.onLocalBlockEdit?.(tx, ty, tz, blockToPlace, placeMeta);

      if (blockToPlace === BlockId.Sign) {
        const wallMounted = hit.ny === 0;
        let signYaw = 0;
        if (wallMounted) {
          signYaw = Math.atan2(hit.nx, hit.nz);
        } else {
          const rawYaw = Math.atan2(this.px - (tx + 0.5), this.pz - (tz + 0.5));
          signYaw = Math.round(rawYaw / (Math.PI / 4)) * (Math.PI / 4);
        }
        const key = signKey(tx, ty, tz);
        const signData = createSignMesh(
          tx,
          ty,
          tz,
          ['', '', '', ''],
          signYaw,
          wallMounted,
          this.signWoodMat,
          this.signBoardGeo,
          this.signPostGeo,
          this.signFaceGeo,
        );
        this.signs.set(key, signData);
        this.signGroupRoot.add(signData.group);
        this.callbacks.onLocalSignEdit?.(tx, ty, tz, ['', '', '', ''], signYaw, wallMounted);
        this.openSignEditor(key);
        return;
      }

      this.emitHud();
    } else {
      if (prevMeta === undefined) {
        this.blockMeta.delete(metaKey);
      } else {
        this.blockMeta.set(metaKey, prevMeta);
      }
    }
  }

  private getVoxelBounds(
    bx: number,
    by: number,
    bz: number,
  ): [number, number, number, number, number, number] | null {
    const b = this.getVoxel(bx, by, bz);
    if (b === BlockId.Air || b === BlockId.Sign || b === BlockId.Rail) return null;
    if (isSlabBlock(b)) {
      const meta = this.blockMeta.get(`${bx},${by},${bz}`) ?? 0;
      return getSlabBounds(meta);
    }
    if (b === BlockId.Cushion) {
      return [0.04, 0, 0.04, 0.96, CUSHION_HEIGHT, 0.96];
    }
    if (isBedBlock(b)) {
      return [0.02, 0, 0.02, 0.98, BED_HEIGHT, 0.98];
    }
    if (isDoorBlock(b)) {
      const meta = this.blockMeta.get(`${bx},${by},${bz}`) ?? 0;
      return getDoorBounds(meta);
    }
    return [0, 0, 0, 1, 1, 1];
  }

  private hasSupportUnder(x: number, y: number, z: number): boolean {
    const pMinX = x - PLAYER_HALF_WIDTH;
    const pMaxX = x + PLAYER_HALF_WIDTH;
    const pMinZ = z - PLAYER_HALF_WIDTH;
    const pMaxZ = z + PLAYER_HALF_WIDTH;
    const minX = Math.floor(pMinX);
    const maxX = Math.floor(pMaxX);
    const minZ = Math.floor(pMinZ);
    const maxZ = Math.floor(pMaxZ);
    const baseY = Math.floor(y - 0.05);
    for (let by = baseY; by >= Math.max(0, baseY - 1); by--) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          const bounds = this.getVoxelBounds(bx, by, bz);
          if (!bounds) continue;
          const [x0, , z0, x1, , z1] = bounds;
          if (bx + x0 < pMaxX && bx + x1 > pMinX && bz + z0 < pMaxZ && bz + z1 > pMinZ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private spawnMobBurst(x: number, y: number, z: number, r: number, g: number, b: number): void {
    for (let i = 0; i < 10; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      this.particles.push({
        x: x + (Math.random() - 0.5) * 0.45,
        y: y + (Math.random() - 0.5) * 0.45,
        z: z + (Math.random() - 0.5) * 0.45,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 1.6 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * 4.2,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.25,
        scale: 0.55 + Math.random() * 0.45,
        r,
        g,
        b,
      });
    }
  }

  private getHeldAttackDamage(): number {
    const slot = this.slots[this.selectedSlot];
    if (!slot) return 2;
    switch (slot.itemId) {
      case ItemId.StoneSword:
      case ItemId.IronAxe:
        return 7;
      case ItemId.StoneAxe:
        return 5.5;
      case ItemId.WoodenSword:
        return 5;
      case ItemId.WoodenAxe:
        return 4;
      default: {
        const def = ITEM_DEFS[slot.itemId];
        if (def.toolKind === 'pickaxe' || def.toolKind === 'shovel') return 3;
        return 2;
      }
    }
  }

  private tryAttackMob(): boolean {
    this.camera.getWorldDirection(_rayDir).normalize();
    const maxDist = Math.min(PLAYER_REACH - 1.2, 5.2);
    const blockDist = this.currentTarget
      ? Math.hypot(
          this.currentTarget.x + 0.5 - this.camera.position.x,
          this.currentTarget.y + 0.5 - this.camera.position.y,
          this.currentTarget.z + 0.5 - this.camera.position.z,
        )
      : maxDist + 1;
    const hit = this.mobs.raycastAttack(
      this.camera.position,
      _rayDir,
      Math.min(maxDist, blockDist + 0.35),
    );
    if (!hit) return false;
    const dmg = this.getHeldAttackDamage();
    this.mobs.damageMob(hit.mobId, dmg, _rayDir.x, _rayDir.z);
    if (this.playMode === 'survival') {
      const slot = this.slots[this.selectedSlot];
      if (slot && ITEM_DEFS[slot.itemId].maxDurability !== undefined) {
        this.consumeToolDurability(BlockId.Stone);
      }
    }
    this.swingSeq += 1;
    this.emitHud();
    return true;
  }

  private getHighestSurfaceUnder(x: number, y: number, z: number): number {
    const pMinX = x - PLAYER_HALF_WIDTH;
    const pMaxX = x + PLAYER_HALF_WIDTH;
    const pMinZ = z - PLAYER_HALF_WIDTH;
    const pMaxZ = z + PLAYER_HALF_WIDTH;
    const minX = Math.floor(pMinX);
    const maxX = Math.floor(pMaxX);
    const minZ = Math.floor(pMinZ);
    const maxZ = Math.floor(pMaxZ);
    const baseY = Math.floor(y);
    let highest = baseY;
    for (let by = Math.max(0, baseY - 1); by <= Math.min(WORLD_HEIGHT - 1, baseY + 1); by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          const bounds = this.getVoxelBounds(bx, by, bz);
          if (!bounds) continue;
          const [x0, , z0, x1, y1, z1] = bounds;
          if (bx + x0 < pMaxX && bx + x1 > pMinX && bz + z0 < pMaxZ && bz + z1 > pMinZ) {
            const top = by + y1;
            if (top <= this.py + 0.56 && top > highest) {
              highest = top;
            }
          }
        }
      }
    }
    return highest;
  }

  private collidesAt(x: number, y: number, z: number): boolean {
    const pMinX = x - PLAYER_HALF_WIDTH;
    const pMaxX = x + PLAYER_HALF_WIDTH;
    const pMinZ = z - PLAYER_HALF_WIDTH;
    const pMaxZ = z + PLAYER_HALF_WIDTH;
    const minX = Math.floor(pMinX);
    const maxX = Math.floor(pMaxX);
    const minY = Math.floor(y);
    const maxY = Math.floor(y + PLAYER_HEIGHT - 0.001);
    const minZ = Math.floor(pMinZ);
    const maxZ = Math.floor(pMaxZ);

    for (let by = minY; by <= maxY; by++) {
      if (by < 0 || by >= WORLD_HEIGHT) continue;
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          const bounds = this.getVoxelBounds(bx, by, bz);
          if (!bounds) continue;
          const [x0, y0, z0, x1, y1, z1] = bounds;
          if (
            bx + x0 < pMaxX - 0.001 &&
            bx + x1 > pMinX + 0.001 &&
            by + y0 < y + PLAYER_HEIGHT - 0.001 &&
            by + y1 > y + 0.001 &&
            bz + z0 < pMaxZ - 0.001 &&
            bz + z1 > pMinZ + 0.001
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private shouldAutoJump(dirX: number, dirZ: number): boolean {
    if (!this.autoJump || this.flying || !this.onGround || this.autoJumpCooldown > 0) {
      return false;
    }
    const probeDist = PLAYER_HALF_WIDTH + 0.34;
    const fx = Math.floor(this.px + dirX * probeDist);
    const fz = Math.floor(this.pz + dirZ * probeDist);
    const footY = Math.floor(this.py + 0.05);

    const f0 = this.getVoxel(fx, footY, fz);
    if (f0 === BlockId.Air || f0 === BlockId.Sign || f0 === BlockId.Rail || isDoorBlock(f0)) {
      return false;
    }
    const f1 = this.getVoxel(fx, footY + 1, fz);
    if (f1 !== BlockId.Air && f1 !== BlockId.Sign && f1 !== BlockId.Rail) return false;
    const f2 = this.getVoxel(fx, footY + 2, fz);
    if (f2 !== BlockId.Air && f2 !== BlockId.Sign && f2 !== BlockId.Rail) return false;
    const pxBlock = Math.floor(this.px);
    const pzBlock = Math.floor(this.pz);
    const h2 = this.getVoxel(pxBlock, footY + 2, pzBlock);
    if (h2 !== BlockId.Air && h2 !== BlockId.Sign && h2 !== BlockId.Rail) return false;
    return true;
  }

  private updatePlayer(dt: number): void {
    // Riding minecart physics & steering along rails
    if (this.ridingCartId !== null) {
      const cart = this.minecarts.find((c) => c.id === this.ridingCartId);
      if (!cart) {
        this.ridingCartId = null;
        this.emitHud();
      } else {
        if (
          this.keys.has('ShiftLeft') ||
          this.keys.has('ShiftRight') ||
          this.keys.has('Space')
        ) {
          this.ridingCartId = null;
          this.py = cart.y + 0.72;
          this.vy = 2.6;
          this.onGround = false;
          this.emitHud();
        } else {
          let throttle = 0;
          if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
          if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;

          const bx = Math.floor(cart.x);
          const by = Math.floor(cart.y + 0.05);
          const bz = Math.floor(cart.z);
          if (this.getVoxel(bx, by, bz) === BlockId.Rail && throttle !== 0) {
            const meta = this.blockMeta.get(`${bx},${by},${bz}`) ?? 0;
            const alongX = (meta & 1) === 1;
            const fx = -Math.sin(this.yaw);
            const fz = -Math.cos(this.yaw);
            const maxCartSpeed = 8.5;
            if (alongX) {
              const dirSign = fx >= 0 ? 1 : -1;
              cart.vx = THREE.MathUtils.damp(cart.vx, throttle * dirSign * maxCartSpeed, 6, dt);
              cart.vz = 0;
            } else {
              const dirSign = fz >= 0 ? 1 : -1;
              cart.vz = THREE.MathUtils.damp(cart.vz, throttle * dirSign * maxCartSpeed, 6, dt);
              cart.vx = 0;
            }
          }

          this.px = cart.x;
          this.py = cart.y + 0.16;
          this.pz = cart.z;
          this.camera.rotation.set(this.pitch, this.yaw, 0);
          this.camera.position.set(this.px, this.py + 1.18, this.pz);
          this.currentTarget = this.raycastVoxel();
          this.highlightBox.visible = false;
          return;
        }
      }
    }

    let inputFwd = this.touchMoveFwd;
    let inputSide = this.touchMoveRight;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputSide += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputSide -= 1;
    inputFwd = THREE.MathUtils.clamp(inputFwd, -1, 1);
    inputSide = THREE.MathUtils.clamp(inputSide, -1, 1);

    const crouching = !this.flying && (this.keys.has('KeyC') || this.touchCrouchActive);
    this.crouching = crouching;
    const sprinting = !crouching && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && this.hunger > 6;

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, inputFwd);
    _moveDir.addScaledVector(_right, inputSide);
    if (_moveDir.lengthSq() > 1) _moveDir.normalize();

    const moving = _moveDir.lengthSq() > 0.01;
    const targetSpeed = this.flying
      ? sprinting
        ? FLY_SPRINT_SPEED
        : FLY_SPEED
      : crouching
        ? WALK_SPEED * 0.42
        : sprinting
          ? SPRINT_SPEED
          : WALK_SPEED;

    const accel = this.flying ? 12 : this.onGround ? 18 : 6.5;
    this.vx = THREE.MathUtils.damp(this.vx, _moveDir.x * targetSpeed, accel, dt);
    this.vz = THREE.MathUtils.damp(this.vz, _moveDir.z * targetSpeed, accel, dt);

    const wasOnGround = this.onGround;
    this.autoJumpCooldown = Math.max(0, this.autoJumpCooldown - dt);
    if (this.hurtFlash > 0) {
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.8);
    }

    if (this.flying) {
      let inputY = 0;
      if (this.keys.has('Space')) inputY += 1;
      if (this.keys.has('KeyC') || this.keys.has('ControlLeft')) inputY -= 1;
      this.vy = THREE.MathUtils.damp(this.vy, inputY * targetSpeed * 0.72, 10, dt);
      this.onGround = false;
      this.peakFallSpeed = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

      if (!crouching && moving && this.shouldAutoJump(_moveDir.x, _moveDir.z)) {
        this.vy = JUMP_SPEED;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.autoJumpCooldown = 0.22;
        this.hungerExhaustion += 0.14;
        this.audio.playJump();
      } else if ((this.jumpBufferTimer > 0 || this.touchJumpHeld) && (this.onGround || this.coyoteTimer > 0)) {
        this.vy = JUMP_SPEED;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.hungerExhaustion += 0.18;
        this.audio.playJump();
      }

      // Survival hunger drain, high-hunger health regen, and starvation damage
      if (this.playMode === 'survival') {
        if (moving) {
          this.hungerExhaustion += (sprinting ? 0.28 : 0.08) * dt;
        } else {
          this.hungerExhaustion += 0.015 * dt;
        }
        if (this.hungerExhaustion >= 4.0) {
          this.hungerExhaustion -= 4.0;
          if (this.hunger > 0) {
            this.hunger = Math.max(0, this.hunger - 1);
            this.emitHud();
          }
        }
        if (this.hunger >= 18 && this.health < MAX_HEALTH) {
          this.hungerRegenTimer += dt;
          if (this.hungerRegenTimer >= 4.0) {
            this.hungerRegenTimer = 0;
            this.health = Math.min(MAX_HEALTH, this.health + 1);
            this.hungerExhaustion += 1.0;
            this.emitHud();
          }
        } else {
          this.hungerRegenTimer = 0;
        }
        if (this.hunger === 0) {
          this.hungerStarveTimer += dt;
          if (this.hungerStarveTimer >= 4.5) {
            this.hungerStarveTimer = 0;
            if (this.health > 1) {
              this.health = Math.max(1, this.health - 1);
              this.hurtFlash = 0.5;
              this.audio.playHurt();
              this.emitHud();
            }
          }
        } else {
          this.hungerStarveTimer = 0;
        }
      }

      this.vy -= GRAVITY * dt;
      if (this.vy < -48) this.vy = -48;
      if (this.vy < -this.peakFallSpeed) this.peakFallSpeed = -this.vy;
    }

    const nextX = this.px + this.vx * dt;
    const blockLedgeX = crouching && this.onGround && !this.hasSupportUnder(nextX, this.py, this.pz);
    if (!blockLedgeX && !this.collidesAt(nextX, this.py, this.pz)) {
      this.px = nextX;
    } else if (
      !blockLedgeX &&
      this.onGround &&
      !this.flying &&
      !this.collidesAt(nextX, this.py + 0.55, this.pz)
    ) {
      // Smooth 0.5-block step-up onto slabs and stairs
      this.px = nextX;
      this.py += 0.5;
    } else {
      this.vx = 0;
    }

    const nextZ = this.pz + this.vz * dt;
    const blockLedgeZ = crouching && this.onGround && !this.hasSupportUnder(this.px, this.py, nextZ);
    if (!blockLedgeZ && !this.collidesAt(this.px, this.py, nextZ)) {
      this.pz = nextZ;
    } else if (
      !blockLedgeZ &&
      this.onGround &&
      !this.flying &&
      !this.collidesAt(this.px, this.py + 0.55, nextZ)
    ) {
      this.pz = nextZ;
      this.py += 0.5;
    } else {
      this.vz = 0;
    }

    const nextY = this.py + this.vy * dt;
    if (!this.collidesAt(this.px, nextY, this.pz)) {
      this.py = nextY;
      this.onGround = false;
    } else {
      if (this.vy < 0) {
        const feetBlockY = Math.floor(nextY);
        this.py = this.getHighestSurfaceUnder(this.px, nextY, this.pz);
        const cushionAtFeet = this.getVoxel(Math.floor(this.px), feetBlockY, Math.floor(this.pz));
        const cushionJustBelow = this.getVoxel(
          Math.floor(this.px),
          Math.floor(this.py - 0.05),
          Math.floor(this.pz),
        );
        const landedOnCushion =
          cushionAtFeet === BlockId.Cushion || cushionJustBelow === BlockId.Cushion;

        if (landedOnCushion) {
          // Cushions completely negate fall damage and give a soft plush bounce
          if (this.peakFallSpeed > 3.2) {
            this.vy = Math.min(6.4, Math.max(2.6, this.peakFallSpeed * 0.48));
            this.onGround = false;
            this.peakFallSpeed = 0;
            this.audio.playBounce();
          } else {
            this.vy = 0;
            this.peakFallSpeed = 0;
            this.onGround = true;
            this.coyoteTimer = 0.11;
          }
        } else {
          if (!wasOnGround && this.vy < -5.5) {
            const under = this.getVoxel(Math.floor(this.px), feetBlockY, Math.floor(this.pz));
            const biome = this.worldGen.getBiomeAt(this.px, this.pz);
            this.audio.playLand(under, biome);

            if (this.playMode === 'survival' && this.peakFallSpeed > 15.5) {
              const dmg = Math.floor((this.peakFallSpeed - 13.5) * 0.72);
              if (dmg > 0) this.applyDamage(dmg);
            }
          }
          this.peakFallSpeed = 0;
          this.onGround = true;
          this.coyoteTimer = 0.11;
          this.vy = 0;
        }
      } else {
        this.py = Math.floor(nextY + PLAYER_HEIGHT) - PLAYER_HEIGHT - 0.001;
        this.vy = 0;
      }
    }

    if (this.py < VOID_RESPAWN_Y) {
      if (this.playMode === 'survival') {
        this.applyDamage(MAX_HEALTH);
      } else {
        this.respawn();
      }
    }

    let bobY = 0;
    let bobX = 0;
    if (this.onGround && moving) {
      const horizSpeed = Math.hypot(this.vx, this.vz);
      this.bobPhase += horizSpeed * dt * 1.9;
      bobY = Math.sin(this.bobPhase * 2) * 0.048;
      bobX = Math.cos(this.bobPhase) * 0.022;

      this.stepDist += horizSpeed * dt;
      const stepStride = sprinting ? 2.6 : 2.15;
      if (this.stepDist >= stepStride) {
        this.stepDist = 0;
        const under = this.getVoxel(
          Math.floor(this.px),
          Math.floor(this.py - 0.15),
          Math.floor(this.pz),
        );
        const biome = this.worldGen.getBiomeAt(this.px, this.pz);
        this.audio.playStep(under, biome);
      }
    } else {
      this.bobPhase = 0;
    }

    const targetEye = crouching ? 1.27 : PLAYER_EYE_HEIGHT;
    this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, targetEye, 14, dt);

    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.position.set(
      this.px + _right.x * bobX,
      this.py + this.currentEyeHeight + bobY,
      this.pz + _right.z * bobX,
    );

    const targetFov = moving && sprinting ? SPRINT_FOV : BASE_FOV;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    this.currentTarget = this.raycastVoxel();
    if (this.currentTarget) {
      this.highlightBox.visible = true;
      const [x0, y0, z0, x1, y1, z1] = this.getHighlightBounds(
        this.currentTarget.x,
        this.currentTarget.y,
        this.currentTarget.z,
        this.currentTarget.blockId,
      );
      this.highlightBox.scale.set(x1 - x0, y1 - y0, z1 - z0);
      this.highlightBox.position.set(
        this.currentTarget.x + (x0 + x1) * 0.5,
        this.currentTarget.y + (y0 + y1) * 0.5,
        this.currentTarget.z + (z0 + z1) * 0.5,
      );
    } else {
      this.highlightBox.visible = false;
    }

    this.updateMining(dt);
  }

  private applyMenuCamera(dt: number): void {
    this.menuOrbitAngle += dt * 0.085;
    const radius = 38;
    const cx = Math.cos(this.menuOrbitAngle) * radius;
    const cz = Math.sin(this.menuOrbitAngle) * radius;
    const groundY = this.worldGen.sampleColumn(Math.round(cx), Math.round(cz)).height;
    const cy = Math.max(groundY + 15, 50) + Math.sin(this.menuOrbitAngle * 2) * 3;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 32, 0);
    this.highlightBox.visible = false;
    this.crackMesh.visible = false;
  }

  private updateSkyAnchors(dt = 0): void {
    if (this.mode === 'playing' && dt > 0) {
      this.timeOfDay = (this.timeOfDay + dt / DAY_CYCLE_SECONDS) % 1;
    }
    this.isNightState = this.timeOfDay >= 0.54 && this.timeOfDay < 0.94;

    const angle = this.timeOfDay * Math.PI * 2;
    const sunElev = Math.sin(angle);
    const sunHoriz = Math.cos(angle);
    const dayFactor = smoothstep(-0.18, 0.24, sunElev);
    const duskFactor = Math.max(0, 1 - Math.abs(sunElev) / 0.28);

    // Sky dome + fog + background blending
    _tmpColorA.setHex(NIGHT_ZENITH_HEX);
    _tmpColorB.setHex(SKY_ZENITH_HEX);
    this.skyUniforms.uZenith.value.copy(_tmpColorA).lerp(_tmpColorB, dayFactor);

    _tmpColorA.setHex(NIGHT_HORIZON_HEX);
    _tmpColorB.setHex(SKY_HORIZON_HEX);
    _tmpColorA.lerp(_tmpColorB, dayFactor);
    _tmpColorC.setHex(DUSK_HORIZON_HEX);
    this.skyUniforms.uHorizon.value.copy(_tmpColorA).lerp(_tmpColorC, duskFactor * 0.65);

    _tmpColorA.setHex(NIGHT_VOID_HEX);
    _tmpColorB.setHex(SKY_VOID_HEX);
    this.skyUniforms.uVoid.value.copy(_tmpColorA).lerp(_tmpColorB, dayFactor);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.skyUniforms.uHorizon.value);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.skyUniforms.uHorizon.value);
      this.scene.fog.density = 0.0088 + (1 - dayFactor) * 0.0038;
    }

    // Hemisphere ambient lighting
    _tmpColorA.setHex(0x28385e);
    _tmpColorB.setHex(0x9ed1ff);
    this.hemiLight.color.copy(_tmpColorA).lerp(_tmpColorB, dayFactor);
    _tmpColorA.setHex(0x161922);
    _tmpColorB.setHex(0x7b6d52);
    this.hemiLight.groundColor.copy(_tmpColorA).lerp(_tmpColorB, dayFactor);
    this.hemiLight.intensity = 0.30 + dayFactor * 0.62;

    // Cloud tint
    _tmpColorA.setHex(0x253048);
    _tmpColorB.setHex(0xf6f9fc);
    this.cloudsMat.color.copy(_tmpColorA).lerp(_tmpColorB, dayFactor);
    _tmpColorA.setHex(0x0c1424);
    _tmpColorB.setHex(0xdcebf7);
    this.cloudsMat.emissive.copy(_tmpColorA).lerp(_tmpColorB, dayFactor);
    this.cloudsMat.emissiveIntensity = 0.14 + dayFactor * 0.1;

    // Sun & Moon opposite orbital arcs around the player
    const orbitR = 190;
    const tiltZ = 0.35;
    const sx = sunHoriz * orbitR;
    const sy = sunElev * orbitR;
    const sz = sunHoriz * orbitR * tiltZ;

    this.skyDome.position.copy(this.camera.position);
    this.sunGroup.position.set(
      this.camera.position.x + sx,
      this.camera.position.y + sy,
      this.camera.position.z + sz,
    );
    this.sunGroup.lookAt(this.camera.position);
    this.sunGroup.visible = sy > -24;

    this.moonGroup.position.set(
      this.camera.position.x - sx,
      this.camera.position.y - sy,
      this.camera.position.z - sz,
    );
    this.moonGroup.lookAt(this.camera.position);
    this.moonGroup.visible = -sy > -24;

    // Star dome fades in smoothly at dusk/night
    this.starPoints.position.copy(this.camera.position);
    this.starPoints.rotation.y = this.timeOfDay * 0.4;
    const starAlpha = Math.max(0, Math.min(1, (1 - dayFactor) * 1.15 - 0.1));
    this.starMaterial.opacity = starAlpha;
    this.starPoints.visible = starAlpha > 0.02;

    // Directional sun / moonlight
    const isSunLit = sunElev >= -0.05;
    if (isSunLit) {
      _tmpColorA.setHex(0xffb56e);
      _tmpColorB.setHex(0xfff1d4);
      this.sunLight.color.copy(_tmpColorA).lerp(_tmpColorB, dayFactor);
      this.sunLight.intensity = 0.35 + dayFactor * 1.5;
    } else {
      this.sunLight.color.setHex(0x9bb7e0);
      this.sunLight.intensity = 0.38;
    }

    if (!this.isSoftwareGl) {
      const snapX = Math.floor(this.camera.position.x / 4) * 4;
      const snapZ = Math.floor(this.camera.position.z / 4) * 4;
      this.sunLight.target.position.set(snapX, 28, snapZ);
      const lx = isSunLit ? sunHoriz * 82 : -sunHoriz * 70;
      const ly = Math.max(26, Math.abs(sunElev) * 95);
      const lz = isSunLit ? sz * 0.45 : -sz * 0.45;
      this.sunLight.position.set(snapX + lx, 28 + ly, snapZ + lz);
    }
  }

  private emitHud(): void {
    const biome = this.worldGen.getBiomeAt(this.px, this.pz);
    const match =
      this.uiScreen === 'inventory' || this.uiScreen === 'crafting_table'
        ? matchCraftingRecipe(this.craftGrid, this.craftGridSize)
        : null;
    const furnace =
      this.uiScreen === 'furnace' && this.activeFurnaceKey
        ? this.furnaces.get(this.activeFurnaceKey) ?? null
        : null;

    this.callbacks.onHudUpdate({
      mode: this.mode,
      uiScreen: this.uiScreen,
      playMode: this.playMode,
      pointerLocked: this.pointerLocked,
      seed: this.worldGen.seed,
      selectedSlot: this.selectedSlot,
      slots: cloneSlots(this.slots),
      craftGrid: cloneSlots(this.craftGrid),
      craftGridSize: this.craftGridSize,
      craftResult: match ? { ...match.output } : null,
      furnaceInput: furnace?.input ? { ...furnace.input } : null,
      furnaceFuel: furnace?.fuel ? { ...furnace.fuel } : null,
      furnaceOutput: furnace?.output ? { ...furnace.output } : null,
      furnaceBurnRatio:
        furnace && furnace.maxBurnTime > 0
          ? Math.max(0, Math.min(1, furnace.burnTime / furnace.maxBurnTime))
          : 0,
      furnaceSmeltRatio: furnace ? Math.max(0, Math.min(1, furnace.smeltProgress)) : 0,
      chestSlots: this.activeChestKey
        ? cloneSlots(this.chests.get(this.activeChestKey) ?? Array.from({ length: 27 }, () => null))
        : [],
      ridingCart: this.ridingCartId !== null,
      heldStack: this.heldStack ? { ...this.heldStack } : null,
      inventoryOpen: this.uiScreen === 'inventory' || this.uiScreen === 'crafting_table',
      editingSignKey: this.editingSignKey,
      editingSignLines: [...this.editingSignLines] as [string, string, string, string],
      editingSculptureKey: this.activeSculptureKey,
      logCount: this.getTotalItemCount(ItemId.Log),
      health: this.health,
      maxHealth: MAX_HEALTH,
      hunger: this.hunger,
      maxHunger: MAX_HUNGER,
      hurtFlash: this.hurtFlash,
      autoJump: this.autoJump,
      biome,
      biomeLabel: BIOME_LABELS[biome],
      x: Math.floor(this.px),
      y: Math.floor(this.py) - Y_COORDINATE_OFFSET,
      z: Math.floor(this.pz),
      flying: this.flying,
      soundEnabled: this.audio.enabled,
      fps: this.currentFps,
      hasTarget: this.currentTarget !== null,
      targetBlock: this.currentTarget ? this.currentTarget.blockId : BlockId.Air,
      miningProgress: this.miningProgress,
      isMining: this.crackMesh.visible,
      swingSeq: this.swingSeq,
      contextLost: this.contextLost,
      isNight: this.isNightState,
      bedMessage: this.bedMessage,
      crouching: this.crouching,
      armorSlots: {
        helmet: this.armorSlots.helmet ? { ...this.armorSlots.helmet } : null,
        chestplate: this.armorSlots.chestplate ? { ...this.armorSlots.chestplate } : null,
        leggings: this.armorSlots.leggings ? { ...this.armorSlots.leggings } : null,
        boots: this.armorSlots.boots ? { ...this.armorSlots.boots } : null,
      },
      armorDefense: this.getArmorDefense(),
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (this.contextLost || !gl || gl.isContextLost()) {
      this.frameId = window.setTimeout(cb, 250);
      return;
    }
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.isDisposed || this.contextLost || gl.isContextLost()) {
          if (sync && !gl.isContextLost()) gl.deleteSync(sync);
          if (!this.isDisposed) this.frameId = window.setTimeout(cb, 250);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(): void {
    if (this.isDisposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.05);

    this.fpsAccum += rawDt;
    this.fpsSamples++;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsSamples / Math.max(0.001, this.fpsAccum));
      this.fpsAccum = 0;
      this.fpsSamples = 0;
    }

    if (this.mode === 'playing' && this.uiScreen === 'none') {
      this.updatePlayer(dt);
    } else if (this.mode === 'menu') {
      this.applyMenuCamera(dt);
    }

    if (this.bedMessageTimer > 0) {
      this.bedMessageTimer -= dt;
      if (this.bedMessageTimer <= 0) {
        this.bedMessage = '';
        this.emitHud();
      }
    }

    this.streamChunks();
    this.updateFurnaces(dt);
    this.updateMinecarts(dt);
    if (this.mode === 'playing') {
      this.mobs.update(
        dt,
        this.px,
        this.py,
        this.pz,
        this.isNightState,
        this.playMode === 'survival',
      );
    }
    this.updateCloudMatrices(dt);
    this.updateParticles(dt);
    this.updateDroppedItems(dt);
    this.remotePlayers.update(dt);
    this.updateSkyAnchors(dt);

    const gl = this.renderer.getContext();
    if (!this.contextLost && gl && !gl.isContextLost()) {
      this.renderer.render(this.scene, this.camera);
    }

    if (now - this.lastHudMs > 120) {
      this.lastHudMs = now;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }

    if (this.mode !== 'playing') {
      if (e.code === 'Escape' && this.mode === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (this.uiScreen === 'sign_editor' || this.uiScreen === 'sculpture_editor') {
      if (e.code === 'Escape' && this.uiScreen === 'sculpture_editor') {
        this.closeUiScreen(true);
      }
      return;
    }

    if (e.code === 'KeyQ' && !e.repeat) {
      e.preventDefault();
      if (this.heldStack) {
        this.dropHeldStack();
      } else if (this.uiScreen === 'none') {
        this.dropSelected(e.ctrlKey || e.shiftKey);
      }
      return;
    }

    if (e.code === 'KeyB' && !e.repeat) {
      if (this.playMode === 'creative' && (this.uiScreen === 'none' || this.uiScreen === 'creative_menu')) {
        e.preventDefault();
        this.toggleCreativeMenu();
      }
      // Strictly no-op in Survival mode
      return;
    }

    if (e.code === 'Tab' && !e.repeat) {
      e.preventDefault();
      this.toggleInventory();
      return;
    }

    if (e.code === 'Escape' && !e.repeat) {
      if (this.uiScreen !== 'none') {
        this.closeUiScreen(true);
      } else {
        this.pauseGame();
      }
      return;
    }

    if (this.uiScreen !== 'none') {
      if (e.code === 'KeyV' && !e.repeat) this.craftPlanksFromLog();
      if (e.code === 'KeyP' && !e.repeat) this.pauseGame();
      return;
    }

    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === 'Space' && !e.repeat) {
      const now = performance.now();
      if (this.playMode === 'creative' && now - this.lastSpaceTap < 270) {
        this.toggleFly();
        this.lastSpaceTap = 0;
      } else {
        this.lastSpaceTap = now;
        this.jumpBufferTimer = 0.12;
      }
    }

    if (e.code.startsWith('Digit')) {
      const digit = Number(e.code.slice(5));
      if (digit >= 1 && digit <= HOTBAR_SIZE) {
        this.setSelectedSlot(digit - 1);
      }
    }
    if (e.code === 'KeyF' && !e.repeat) this.toggleFly();
    if (e.code === 'KeyR' && !e.repeat) this.respawn();
    if (e.code === 'KeyG' && !e.repeat) this.resetWorld();
    if (e.code === 'KeyP' && !e.repeat) this.pauseGame();
    if (e.code === 'KeyM' && !e.repeat) this.toggleSound();
    if (e.code === 'KeyV' && !e.repeat) this.craftPlanksFromLog();

    this.keys.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handlePointerLockChange(): void {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (!locked && this.mode === 'playing') {
      this.keys.clear();
      this.isMouseLeftDown = false;
      this.resetMining();
    }
    this.emitHud();
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.mode !== 'playing' || this.uiScreen !== 'none') return;

    if (this.pointerLocked) {
      const sens = 0.0022;
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2 + 0.03, Math.PI / 2 - 0.03);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2.2) {
        this.dragMoved = true;
        this.resetMining();
      }
      const sens = 0.0046;
      this.yaw -= dx * sens;
      this.pitch -= dy * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI / 2 + 0.03, Math.PI / 2 - 0.03);
    }
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.mode !== 'playing' || this.uiScreen !== 'none') return;
    this.audio.unlock();

    if (this.pointerLocked) {
      if (e.button === 0) {
        if (this.tryAttackMob()) {
          return;
        }
        const hitCart = this.raycastMinecart();
        if (hitCart) {
          this.removeMinecart(hitCart.id, true);
          this.swingSeq += 1;
          return;
        }
        if (this.playMode === 'creative') {
          if (this.currentTarget) this.completeBreakBlock(this.currentTarget, false);
        } else {
          this.isMouseLeftDown = true;
          this.swingSeq += 1;
        }
      } else if (e.button === 2) {
        this.handleRightClickAction();
      }
      return;
    }

    this.pointerDownBtn = e.button;
    this.isDraggingLook = true;
    this.dragMoved = false;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (e.button === 0 && this.playMode === 'survival') {
      this.isMouseLeftDown = true;
      this.swingSeq += 1;
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.isMouseLeftDown = false;
      this.resetMining();
    }

    if (this.mode !== 'playing' || this.uiScreen !== 'none') return;
    if (!this.pointerLocked && this.isDraggingLook) {
      const wasClick = !this.dragMoved;
      const btn = this.pointerDownBtn;
      this.isDraggingLook = false;
      this.pointerDownBtn = -1;

      if (wasClick) {
        if (btn === 0) {
          if (this.tryAttackMob()) {
            this.requestLock();
            return;
          }
          const hitCart = this.raycastMinecart();
          if (hitCart) {
            this.removeMinecart(hitCart.id, true);
            this.swingSeq += 1;
            this.requestLock();
            return;
          }
          if (this.playMode === 'creative' && this.currentTarget) {
            this.completeBreakBlock(this.currentTarget, false);
          }
          this.requestLock();
        } else if (btn === 2 && e.button === 2) {
          this.handleRightClickAction();
        }
      }
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.mode !== 'playing' || this.uiScreen !== 'none') return;
    if (Math.abs(e.deltaY) < 4) return;
    const step = e.deltaY > 0 ? 1 : -1;
    this.setSelectedSlot(this.selectedSlot + step);
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    window.removeEventListener('wheel', this.handleWheelBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChangeBound);

    const dom = this.renderer.domElement;
    dom.removeEventListener('mousedown', this.handleMouseDownBound);
    dom.removeEventListener('contextmenu', this.handleContextMenuBound);
    dom.removeEventListener('webglcontextlost', this.handleContextLostBound);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.exitLock();
    this.remotePlayers.dispose();
    this.mobs.dispose();
    this.clearSigns();
    this.flushPendingSculptureSaves();
    this.clearSculptures();
    this.sculptureMaterial.dispose();
    this.clearMinecarts();
    this.minecartOuterMat.dispose();
    this.minecartInnerMat.dispose();
    this.minecartWheelMat.dispose();
    this.signWoodMat.dispose();
    this.signBoardGeo.dispose();
    this.signPostGeo.dispose();
    this.signFaceGeo.dispose();

    this.clearDroppedItems();
    for (const geo of this.itemBlockGeos.values()) geo.dispose();
    this.itemBlockGeos.clear();
    for (const mat of this.itemSpriteMats.values()) {
      mat.map?.dispose();
      mat.dispose();
    }
    this.itemSpriteMats.clear();
    this.spritePlaneGeo.dispose();

    this.clearChunks();
    this.textures.dispose();
    this.chunkMaterial.dispose();
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.starPoints.geometry.dispose();
    this.starMaterial.dispose();
    this.cloudsMesh.geometry.dispose();
    this.cloudsMat.dispose();
    this.highlightBox.geometry.dispose();
    (this.highlightBox.material as THREE.Material).dispose();
    this.crackMesh.geometry.dispose();
    this.crackMaterial.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.audio.dispose();

    this.envRenderTarget?.dispose();
    this.scene.environment = null;
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
