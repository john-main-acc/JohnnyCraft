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
  IronOre = 15,
  Furnace = 16,
  Rail = 17,
  Cushion = 18,
  OakDoor = 19,
  OakDoorTop = 20,
  Farmland = 21,
  CoalOre = 22,
  Clay = 23,
  Sculpture = 24,
  Wool = 25,
  Bed = 26,
  BedHead = 27,
  Chest = 28,
}

export enum ItemId {
  Grass = 'grass',
  Dirt = 'dirt',
  Sand = 'sand',
  Stone = 'stone',
  StonyGrass = 'stony_grass',
  IronOre = 'iron_ore',
  Log = 'log',
  Wood = 'wood',
  Leaves = 'leaves',
  OakSlab = 'oak_slab',
  StoneSlab = 'stone_slab',
  OakStairs = 'oak_stairs',
  StoneStairs = 'stone_stairs',
  CraftingTable = 'crafting_table',
  Furnace = 'furnace',
  OakDoor = 'oak_door',
  Cushion = 'cushion',
  Rail = 'rail',
  Minecart = 'minecart',
  Sign = 'sign',
  Stick = 'stick',
  RawIron = 'raw_iron',
  IronIngot = 'iron_ingot',
  WoodenPickaxe = 'wooden_pickaxe',
  StonePickaxe = 'stone_pickaxe',
  WoodenSword = 'wooden_sword',
  StoneSword = 'stone_sword',
  WoodenShovel = 'wooden_shovel',
  StoneShovel = 'stone_shovel',
  IronShovel = 'iron_shovel',
  WoodenHoe = 'wooden_hoe',
  StoneHoe = 'stone_hoe',
  IronHoe = 'iron_hoe',
  CoalOre = 'coal_ore',
  Coal = 'coal',
  Clay = 'clay',
  Sculpture = 'sculpture',
  WoodenAxe = 'wooden_axe',
  StoneAxe = 'stone_axe',
  IronAxe = 'iron_axe',
  Wool = 'wool',
  Bed = 'bed',
  Porkchop = 'porkchop',
  CookedPorkchop = 'cooked_porkchop',
  IronHelmet = 'iron_helmet',
  IronChestplate = 'iron_chestplate',
  IronLeggings = 'iron_leggings',
  IronBoots = 'iron_boots',
  Chest = 'chest',
}

export type ToolKind = 'pickaxe' | 'sword' | 'shovel' | 'hoe' | 'axe';
export type ArmorSlotKey = 'helmet' | 'chestplate' | 'leggings' | 'boots';

export interface ItemDef {
  id: ItemId;
  name: string;
  maxStack: number;
  maxDurability?: number;
  placeBlockId?: BlockId;
  toolKind?: ToolKind;
  toolTier?: number; // 1 = wood, 2 = stone, 3 = iron
  miningMultiplier?: number;
  armorSlot?: ArmorSlotKey;
  armorDefense?: number;
  healAmount?: number;
  hungerAmount?: number;
}

export interface InventorySlot {
  itemId: ItemId;
  count: number;
  durability?: number;
  sculptureData?: string;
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
  [ItemId.IronOre]: { id: ItemId.IronOre, name: 'Iron Ore', maxStack: 64, placeBlockId: BlockId.IronOre },
  [ItemId.CoalOre]: { id: ItemId.CoalOre, name: 'Coal Ore', maxStack: 64, placeBlockId: BlockId.CoalOre },
  [ItemId.Coal]: { id: ItemId.Coal, name: 'Coal', maxStack: 64 },
  [ItemId.Clay]: { id: ItemId.Clay, name: 'Clay', maxStack: 64, placeBlockId: BlockId.Clay },
  [ItemId.Sculpture]: { id: ItemId.Sculpture, name: 'Sculpture', maxStack: 64, placeBlockId: BlockId.Sculpture },
  [ItemId.Wool]: { id: ItemId.Wool, name: 'White Wool', maxStack: 64, placeBlockId: BlockId.Wool },
  [ItemId.Bed]: { id: ItemId.Bed, name: 'Red Bed', maxStack: 1, placeBlockId: BlockId.Bed },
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
  [ItemId.Furnace]: {
    id: ItemId.Furnace,
    name: 'Furnace',
    maxStack: 64,
    placeBlockId: BlockId.Furnace,
  },
  [ItemId.Chest]: {
    id: ItemId.Chest,
    name: 'Chest',
    maxStack: 64,
    placeBlockId: BlockId.Chest,
  },
  [ItemId.OakDoor]: {
    id: ItemId.OakDoor,
    name: 'Oak Door',
    maxStack: 64,
    placeBlockId: BlockId.OakDoor,
  },
  [ItemId.Cushion]: {
    id: ItemId.Cushion,
    name: 'Cushion',
    maxStack: 64,
    placeBlockId: BlockId.Cushion,
  },
  [ItemId.Rail]: {
    id: ItemId.Rail,
    name: 'Rail',
    maxStack: 64,
    placeBlockId: BlockId.Rail,
  },
  [ItemId.Minecart]: {
    id: ItemId.Minecart,
    name: 'Minecart',
    maxStack: 1,
  },
  [ItemId.Sign]: { id: ItemId.Sign, name: 'Oak Sign', maxStack: 16, placeBlockId: BlockId.Sign },
  [ItemId.Stick]: { id: ItemId.Stick, name: 'Stick', maxStack: 64 },
  [ItemId.RawIron]: { id: ItemId.RawIron, name: 'Raw Iron', maxStack: 64 },
  [ItemId.IronIngot]: { id: ItemId.IronIngot, name: 'Iron Ingot', maxStack: 64 },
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
  [ItemId.WoodenShovel]: {
    id: ItemId.WoodenShovel,
    name: 'Wooden Shovel',
    maxStack: 1,
    maxDurability: 59,
    toolKind: 'shovel',
    toolTier: 1,
    miningMultiplier: 2.8,
  },
  [ItemId.StoneShovel]: {
    id: ItemId.StoneShovel,
    name: 'Stone Shovel',
    maxStack: 1,
    maxDurability: 131,
    toolKind: 'shovel',
    toolTier: 2,
    miningMultiplier: 4.2,
  },
  [ItemId.IronShovel]: {
    id: ItemId.IronShovel,
    name: 'Iron Shovel',
    maxStack: 1,
    maxDurability: 250,
    toolKind: 'shovel',
    toolTier: 3,
    miningMultiplier: 6.0,
  },
  [ItemId.WoodenHoe]: {
    id: ItemId.WoodenHoe,
    name: 'Wooden Hoe',
    maxStack: 1,
    maxDurability: 59,
    toolKind: 'hoe',
    toolTier: 1,
    miningMultiplier: 2.0,
  },
  [ItemId.StoneHoe]: {
    id: ItemId.StoneHoe,
    name: 'Stone Hoe',
    maxStack: 1,
    maxDurability: 131,
    toolKind: 'hoe',
    toolTier: 2,
    miningMultiplier: 2.8,
  },
  [ItemId.IronHoe]: {
    id: ItemId.IronHoe,
    name: 'Iron Hoe',
    maxStack: 1,
    maxDurability: 250,
    toolKind: 'hoe',
    toolTier: 3,
    miningMultiplier: 4.0,
  },
  [ItemId.WoodenAxe]: {
    id: ItemId.WoodenAxe,
    name: 'Wooden Axe',
    maxStack: 1,
    maxDurability: 59,
    toolKind: 'axe',
    toolTier: 1,
    miningMultiplier: 3.4,
  },
  [ItemId.StoneAxe]: {
    id: ItemId.StoneAxe,
    name: 'Stone Axe',
    maxStack: 1,
    maxDurability: 131,
    toolKind: 'axe',
    toolTier: 2,
    miningMultiplier: 5.2,
  },
  [ItemId.IronAxe]: {
    id: ItemId.IronAxe,
    name: 'Iron Axe',
    maxStack: 1,
    maxDurability: 250,
    toolKind: 'axe',
    toolTier: 3,
    miningMultiplier: 7.2,
  },
  [ItemId.Porkchop]: {
    id: ItemId.Porkchop,
    name: 'Raw Porkchop',
    maxStack: 64,
    healAmount: 2,
    hungerAmount: 6,
  },
  [ItemId.CookedPorkchop]: {
    id: ItemId.CookedPorkchop,
    name: 'Cooked Porkchop',
    maxStack: 64,
    healAmount: 4,
    hungerAmount: 8,
  },
  [ItemId.IronHelmet]: {
    id: ItemId.IronHelmet,
    name: 'Iron Helmet',
    maxStack: 1,
    maxDurability: 165,
    armorSlot: 'helmet',
    armorDefense: 2,
  },
  [ItemId.IronChestplate]: {
    id: ItemId.IronChestplate,
    name: 'Iron Chestplate',
    maxStack: 1,
    maxDurability: 240,
    armorSlot: 'chestplate',
    armorDefense: 6,
  },
  [ItemId.IronLeggings]: {
    id: ItemId.IronLeggings,
    name: 'Iron Leggings',
    maxStack: 1,
    maxDurability: 225,
    armorSlot: 'leggings',
    armorDefense: 5,
  },
  [ItemId.IronBoots]: {
    id: ItemId.IronBoots,
    name: 'Iron Boots',
    maxStack: 1,
    maxDurability: 195,
    armorSlot: 'boots',
    armorDefense: 2,
  },
};

export function blockToItemId(blockId: BlockId): ItemId | null {
  switch (blockId) {
    case BlockId.Grass:
      return ItemId.Grass;
    case BlockId.Dirt:
    case BlockId.Farmland:
      return ItemId.Dirt;
    case BlockId.Sand:
      return ItemId.Sand;
    case BlockId.Stone:
      return ItemId.Stone;
    case BlockId.StonyGrass:
      return ItemId.StonyGrass;
    case BlockId.IronOre:
      return ItemId.RawIron;
    case BlockId.CoalOre:
      return ItemId.Coal;
    case BlockId.Clay:
      return ItemId.Clay;
    case BlockId.Sculpture:
      return ItemId.Sculpture;
    case BlockId.Wool:
      return ItemId.Wool;
    case BlockId.Bed:
    case BlockId.BedHead:
      return ItemId.Bed;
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
    case BlockId.Furnace:
      return ItemId.Furnace;
    case BlockId.Chest:
      return ItemId.Chest;
    case BlockId.OakDoor:
    case BlockId.OakDoorTop:
      return ItemId.OakDoor;
    case BlockId.Cushion:
      return ItemId.Cushion;
    case BlockId.Rail:
      return ItemId.Rail;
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

export function isDoorBlock(blockId: BlockId): boolean {
  return blockId === BlockId.OakDoor || blockId === BlockId.OakDoorTop;
}

export function isBedBlock(blockId: BlockId): boolean {
  return blockId === BlockId.Bed || blockId === BlockId.BedHead;
}

export function isBlockOpaque(blockId: BlockId): boolean {
  return (
    blockId !== BlockId.Air &&
    blockId !== BlockId.Sign &&
    blockId !== BlockId.OakSlab &&
    blockId !== BlockId.StoneSlab &&
    blockId !== BlockId.OakStairs &&
    blockId !== BlockId.StoneStairs &&
    blockId !== BlockId.Rail &&
    blockId !== BlockId.Cushion &&
    blockId !== BlockId.OakDoor &&
    blockId !== BlockId.OakDoorTop &&
    blockId !== BlockId.Sculpture &&
    blockId !== BlockId.Bed &&
    blockId !== BlockId.BedHead
  );
}

export function getBlockBreakTime(blockId: BlockId, toolItemId: ItemId | null): {
  seconds: number;
  canHarvest: boolean;
} {
  const def = toolItemId ? ITEM_DEFS[toolItemId] : null;
  switch (blockId) {
    case BlockId.Leaves: {
      if (def?.toolKind === 'hoe' && def.miningMultiplier) {
        return { seconds: Math.max(0.08, 0.28 / def.miningMultiplier), canHarvest: true };
      }
      if (def?.toolKind === 'sword') return { seconds: 0.14, canHarvest: true };
      return { seconds: 0.28, canHarvest: true };
    }
    case BlockId.Rail:
      return { seconds: 0.28, canHarvest: true };
    case BlockId.Cushion:
    case BlockId.Wool:
    case BlockId.Bed:
    case BlockId.BedHead:
      return { seconds: 0.35, canHarvest: true };
    case BlockId.Grass:
    case BlockId.Dirt:
    case BlockId.Farmland:
    case BlockId.Sand: {
      if (def?.toolKind === 'shovel' && def.miningMultiplier) {
        return { seconds: Math.max(0.1, 0.48 / def.miningMultiplier), canHarvest: true };
      }
      return { seconds: 0.42, canHarvest: true };
    }
    case BlockId.Log:
    case BlockId.Wood:
    case BlockId.OakSlab:
    case BlockId.OakStairs:
    case BlockId.CraftingTable:
    case BlockId.Chest:
    case BlockId.OakDoor:
    case BlockId.OakDoorTop: {
      if (def?.toolKind === 'axe' && def.miningMultiplier) {
        return { seconds: Math.max(0.14, 0.9 / def.miningMultiplier), canHarvest: true };
      }
      return { seconds: 0.85, canHarvest: true };
    }
    case BlockId.Sign: {
      if (def?.toolKind === 'axe' && def.miningMultiplier) {
        return { seconds: Math.max(0.12, 0.6 / def.miningMultiplier), canHarvest: true };
      }
      return { seconds: 0.55, canHarvest: true };
    }
    case BlockId.Clay: {
      if (def?.toolKind === 'shovel' && def.miningMultiplier) {
        return { seconds: Math.max(0.12, 0.58 / def.miningMultiplier), canHarvest: true };
      }
      return { seconds: 0.55, canHarvest: true };
    }
    case BlockId.Sculpture:
      return { seconds: 0.5, canHarvest: true };
    case BlockId.CoalOre: {
      if (def?.toolKind === 'pickaxe' && (def.toolTier ?? 0) >= 1 && def.miningMultiplier) {
        return { seconds: Math.max(0.4, 3.6 / def.miningMultiplier), canHarvest: true };
      }
      return { seconds: 2.9, canHarvest: false };
    }
    case BlockId.IronOre: {
      if (def?.toolKind === 'pickaxe' && (def.toolTier ?? 0) >= 2 && def.miningMultiplier) {
        return { seconds: Math.max(0.45, 4.4 / def.miningMultiplier), canHarvest: true };
      }
      if (def?.toolKind === 'pickaxe' && def.miningMultiplier) {
        return { seconds: Math.max(0.9, 4.4 / def.miningMultiplier), canHarvest: false };
      }
      return { seconds: 3.4, canHarvest: false };
    }
    case BlockId.Stone:
    case BlockId.StoneSlab:
    case BlockId.StoneStairs:
    case BlockId.Furnace:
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
  ItemId.IronOre,
  ItemId.CoalOre,
  ItemId.Clay,
  ItemId.Sculpture,
  ItemId.Log,
  ItemId.Wood,
  ItemId.Leaves,
  ItemId.OakSlab,
  ItemId.StoneSlab,
  ItemId.OakStairs,
  ItemId.StoneStairs,
  ItemId.CraftingTable,
  ItemId.Furnace,
  ItemId.Chest,
  ItemId.OakDoor,
  ItemId.Cushion,
  ItemId.Wool,
  ItemId.Bed,
  ItemId.Rail,
  ItemId.Minecart,
  ItemId.Sign,
  ItemId.Stick,
  ItemId.Coal,
  ItemId.RawIron,
  ItemId.IronIngot,
  ItemId.Porkchop,
  ItemId.CookedPorkchop,
  ItemId.IronHelmet,
  ItemId.IronChestplate,
  ItemId.IronLeggings,
  ItemId.IronBoots,
  ItemId.WoodenPickaxe,
  ItemId.StonePickaxe,
  ItemId.WoodenAxe,
  ItemId.StoneAxe,
  ItemId.IronAxe,
  ItemId.WoodenSword,
  ItemId.StoneSword,
  ItemId.WoodenShovel,
  ItemId.StoneShovel,
  ItemId.IronShovel,
  ItemId.WoodenHoe,
  ItemId.StoneHoe,
  ItemId.IronHoe,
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
export const MAX_HUNGER = 20; // 10 drumsticks (2 hunger each)

// Base FOV settings
export const BASE_FOV = 72;
export const SPRINT_FOV = 79;

// Atlas layout (4 columns x 9 rows of 16x16 pixel tiles)
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 9;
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
  IronOre = 16,
  FurnaceFront = 17,
  FurnaceFrontLit = 18,
  FurnaceSide = 19,
  FurnaceTop = 20,
  CushionTop = 21,
  FarmlandTop = 22,
  OakDoorPanel = 23,
  CoalOre = 24,
  Clay = 25,
  Sculpture = 26,
  Wool = 27,
  BedBlanket = 28,
  BedPillow = 29,
  BedSide = 30,
  ChestTop = 31,
  ChestSide = 32,
  ChestFront = 33,
}
