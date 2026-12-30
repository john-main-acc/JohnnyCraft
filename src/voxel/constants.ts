export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 64; // Exactly 64 blocks from the void (internal y = 0..63)
export const Y_COORDINATE_OFFSET = 32; // Display coordinate 0 corresponds to internal y = 32 (-32..+31)
export const CHUNK_VOLUME = CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE;
export const HOTBAR_SIZE = 9;
export const BACKPACK_SIZE = 27;
export const INVENTORY_SIZE = HOTBAR_SIZE + BACKPACK_SIZE; // 0..8 = hotbar, 9..35 = backpack
export const MAX_STACK_SIZE = 64;

export enum BlockId {
  Air = 0,
  Grass = 1,
  Stone = 2,
  StonyGrass = 3,
  Log = 4,
  Wood = 5,
  Leaves = 6,
  Dirt = 7,
  Sand = 8,
  CraftingTable = 9,
  Sign = 10,
  OakSlab = 11,
  StoneSlab = 12,
  OakStairs = 13,
  StoneStairs = 14,
}

export enum ItemId {
  Grass = 'grass',
  Dirt = 'dirt',
  Sand = 'sand',
  Stone = 'stone',
  StonyGrass = 'stony_grass',
  Log = 'log',
  Wood = 'wood',
  Leaves = 'leaves',
  OakSlab = 'oak_slab',
  StoneSlab = 'stone_slab',
  OakStairs = 'oak_stairs',
  StoneStairs = 'stone_stairs',
  CraftingTable = 'crafting_table',
  Sign = 'sign',
  Stick = 'stick',
  WoodenPickaxe = 'wooden_pickaxe',
  StonePickaxe = 'stone_pickaxe',
  WoodenSword = 'wooden_sword',
  StoneSword = 'stone_sword',
}

export type ToolKind = 'pickaxe' | 'sword';

export interface ItemDef {
  id: ItemId;
  name: string;
  maxStack: number;
  maxDurability?: number;
  placeBlockId?: BlockId;
  toolKind?: ToolKind;
  toolTier?: number; // 1 = wood, 2 = stone
  miningMultiplier?: number;
}

export interface InventorySlot {
  itemId: ItemId;
  count: number;
  durability?: number;
}

// Backwards-compatible alias for hotbar components
export type HotbarSlot = InventorySlot;

export const ITEM_DEFS: Record<ItemId, ItemDef> = {
  [ItemId.Grass]: { id: ItemId.Grass, name: 'Grass Block', maxStack: 64, placeBlockId: BlockId.Grass },
  [ItemId.Dirt]: { id: ItemId.Dirt, name: 'Dirt', maxStack: 64, placeBlockId: BlockId.Dirt },
  [ItemId.Sand]: { id: ItemId.Sand, name: 'Sand', maxStack: 64, placeBlockId: BlockId.Sand },
  [ItemId.Stone]: { id: ItemId.Stone, name: 'Stone', maxStack: 64, placeBlockId: BlockId.Stone },
  [ItemId.StonyGrass]: {
    id: ItemId.StonyGrass,
    name: 'Stony Grass',
    maxStack: 64,
    placeBlockId: BlockId.StonyGrass,
  },
  [ItemId.Log]: { id: ItemId.Log, name: 'Oak Log', maxStack: 64, placeBlockId: BlockId.Log },
  [ItemId.Wood]: { id: ItemId.Wood, name: 'Oak Planks', maxStack: 64, placeBlockId: BlockId.Wood },
  [ItemId.Leaves]: { id: ItemId.Leaves, name: 'Oak Leaves', maxStack: 64, placeBlockId: BlockId.Leaves },
  [ItemId.OakSlab]: { id: ItemId.OakSlab, name: 'Oak Slab', maxStack: 64, placeBlockId: BlockId.OakSlab },
  [ItemId.StoneSlab]: { id: ItemId.StoneSlab, name: 'Stone Slab', maxStack: 64, placeBlockId: BlockId.StoneSlab },
  [ItemId.OakStairs]: { id: ItemId.OakStairs, name: 'Oak Stairs', maxStack: 64, placeBlockId: BlockId.OakStairs },
  [ItemId.StoneStairs]: { id: ItemId.StoneStairs, name: 'Stone Stairs', maxStack: 64, placeBlockId: BlockId.StoneStairs },
  [ItemId.CraftingTable]: {
    id: ItemId.CraftingTable,
    name: 'Crafting Table',
    maxStack: 64,
    placeBlockId: BlockId.CraftingTable,
  },
  [ItemId.Sign]: { id: ItemId.Sign, name: 'Oak Sign', maxStack: 16, placeBlockId: BlockId.Sign },
  [ItemId.Stick]: { id: ItemId.Stick, name: 'Stick', maxStack: 64 },
  [ItemId.WoodenPickaxe]: {
    id: ItemId.WoodenPickaxe,
    name: 'Wooden Pickaxe',
    maxStack: 1,
    maxDurability: 59,
    toolKind: 'pickaxe',
    toolTier: 1,
    miningMultiplier: 4.0,
  },
  [ItemId.StonePickaxe]: {
    id: ItemId.StonePickaxe,
    name: 'Stone Pickaxe',
    maxStack: 1,
    maxDurability: 131,
    toolKind: 'pickaxe',
    toolTier: 2,
    miningMultiplier: 6.5,
  },
  [ItemId.WoodenSword]: {
    id: ItemId.WoodenSword,
    name: 'Wooden Sword',
    maxStack: 1,
    maxDurability: 59,
    toolKind: 'sword',
    toolTier: 1,
    miningMultiplier: 2.2,
  },
  [ItemId.StoneSword]: {
    id: ItemId.StoneSword,
    name: 'Stone Sword',
    maxStack: 1,
    maxDurability: 131,
    toolKind: 'sword',
    toolTier: 2,
    miningMultiplier: 2.8,
  },
};

export function blockToItemId(blockId: BlockId): ItemId | null {
  switch (blockId) {
    case BlockId.Grass:
      return ItemId.Grass;
    case BlockId.Dirt:
      return ItemId.Dirt;
    case BlockId.Sand:
      return ItemId.Sand;
    case BlockId.Stone:
      return ItemId.Stone;
    case BlockId.StonyGrass:
      return ItemId.StonyGrass;
    case BlockId.Log:
      return ItemId.Log;
    case BlockId.Wood:
      return ItemId.Wood;
    case BlockId.Leaves:
      return ItemId.Leaves;
    case BlockId.OakSlab:
      return ItemId.OakSlab;
    case BlockId.StoneSlab:
      return ItemId.StoneSlab;
    case BlockId.OakStairs:
      return ItemId.OakStairs;
    case BlockId.StoneStairs:
      return ItemId.StoneStairs;
    case BlockId.CraftingTable:
      return ItemId.CraftingTable;
    case BlockId.Sign:
      return ItemId.Sign;
    default:
      return null;
  }
}

export function isSlabBlock(blockId: BlockId): boolean {
  return blockId === BlockId.OakSlab || blockId === BlockId.StoneSlab;
}

export function isStairBlock(blockId: BlockId): boolean {
  return blockId === BlockId.OakStairs || blockId === BlockId.StoneStairs;
}

export function isBlockOpaque(blockId: BlockId): boolean {
  return (
    blockId !== BlockId.Air &&
    blockId !== BlockId.Sign &&
    blockId !== BlockId.OakSlab &&
    blockId !== BlockId.StoneSlab &&
    blockId !== BlockId.OakStairs &&
    blockId !== BlockId.StoneStairs
  );
}

export function getBlockBreakTime(blockId: BlockId, toolItemId: ItemId | null): {
  seconds: number;
  canHarvest: boolean;
} {
  const def = toolItemId ? ITEM_DEFS[toolItemId] : null;
  switch (blockId) {
    case BlockId.Leaves: {
      if (def?.toolKind === 'sword') return { seconds: 0.14, canHarvest: true };
      return { seconds: 0.28, canHarvest: true };
    }
    case BlockId.Grass:
    case BlockId.Dirt:
    case BlockId.Sand:
      return { seconds: 0.42, canHarvest: true };
    case BlockId.Log:
    case BlockId.Wood:
    case BlockId.OakSlab:
    case BlockId.OakStairs:
    case BlockId.CraftingTable:
      return { seconds: 0.85, canHarvest: true };
    case BlockId.Sign:
      return { seconds: 0.55, canHarvest: true };
    case BlockId.Stone:
    case BlockId.StoneSlab:
    case BlockId.StoneStairs:
    case BlockId.StonyGrass: {
      if (def?.toolKind === 'pickaxe' && def.miningMultiplier) {
        return { seconds: Math.max(0.28, 3.0 / def.miningMultiplier), canHarvest: true };
      }
      return { seconds: 2.6, canHarvest: false };
    }
    default:
      return { seconds: 0.2, canHarvest: false };
  }
}

export function makeSlot(itemId: ItemId, count = 1, durability?: number): InventorySlot {
  const def = ITEM_DEFS[itemId];
  if (def.maxDurability !== undefined) {
    return {
      itemId,
      count: 1,
      durability: durability !== undefined ? durability : def.maxDurability,
    };
  }
  return { itemId, count: Math.min(count, def.maxStack) };
}

export enum BiomeId {
  Sand = 0,
  Oak = 1,
  Mountains = 2,
}

export type PlayMode = 'survival' | 'creative';

export const BIOME_LABELS: Record<BiomeId, string> = {
  [BiomeId.Sand]: 'Sand',
  [BiomeId.Oak]: 'Oak',
  [BiomeId.Mountains]: 'Mountains',
};

export const CREATIVE_PALETTE: ItemId[] = [
  ItemId.Grass,
  ItemId.Dirt,
  ItemId.Sand,
  ItemId.Stone,
  ItemId.StonyGrass,
  ItemId.Log,
  ItemId.Wood,
  ItemId.Leaves,
  ItemId.OakSlab,
  ItemId.StoneSlab,
  ItemId.OakStairs,
  ItemId.StoneStairs,
  ItemId.CraftingTable,
  ItemId.Sign,
  ItemId.Stick,
  ItemId.WoodenPickaxe,
  ItemId.StonePickaxe,
  ItemId.WoodenSword,
  ItemId.StoneSword,
];

// Active chunk radius around the player (radius 5 => 11x11 = 121 chunks = 176x176 blocks visible)
export const RENDER_RADIUS_CHUNKS = 5;
export const MAX_CHUNKS_PER_FRAME = 6;

// Player physics & camera constants
export const PLAYER_HALF_WIDTH = 0.3;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_EYE_HEIGHT = 1.62;
export const GRAVITY = 28;
export const JUMP_SPEED = 9.4;
export const WALK_SPEED = 5.6;
export const SPRINT_SPEED = 9.2;
export const FLY_SPEED = 14.5;
export const FLY_SPRINT_SPEED = 26.0;
export const PLAYER_REACH = 7.5;
export const VOID_RESPAWN_Y = -14;
export const MAX_HEALTH = 20; // 10 hearts (2 hp each)

// Base FOV settings
export const BASE_FOV = 72;
export const SPRINT_FOV = 79;

// Atlas layout (4 columns x 4 rows of 16x16 pixel tiles)
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 4;
export const TILE_PX = 16;

export enum TileIndex {
  GrassTop = 0,
  GrassSide = 1,
  DirtBottom = 2,
  Stone = 3,
  SandTop = 4,
  SandSide = 5,
  StonyGrassTop = 6,
  StonyGrassSide = 7,
  LogSide = 8,
  LogTop = 9,
  WoodPlanks = 10,
  Leaves = 11,
  CraftingTableTop = 12,
  CraftingTableFront = 13,
  CraftingTableSide = 14,
  SignWood = 15,
}
