import { InventorySlot, ITEM_DEFS, ItemId, makeSlot } from './constants';

export interface CraftingRecipe {
  id: string;
  label: string;
  output: ItemId;
  count: number;
  width: number;
  height: number;
  // Pattern flattened row-major of length width*height; null = empty slot
  pattern: Array<ItemId | null>;
  shapeless?: boolean;
  needsTable: boolean;
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'planks_from_log',
    label: 'Oak Planks',
    output: ItemId.Wood,
    count: 4,
    width: 1,
    height: 1,
    pattern: [ItemId.Log],
    shapeless: true,
    needsTable: false,
  },
  {
    id: 'sticks',
    label: 'Sticks',
    output: ItemId.Stick,
    count: 4,
    width: 1,
    height: 2,
    pattern: [ItemId.Wood, ItemId.Wood],
    needsTable: false,
  },
  {
    id: 'crafting_table',
    label: 'Crafting Table',
    output: ItemId.CraftingTable,
    count: 1,
    width: 2,
    height: 2,
    pattern: [ItemId.Wood, ItemId.Wood, ItemId.Wood, ItemId.Wood],
    needsTable: false,
  },
  {
    id: 'wooden_pickaxe',
    label: 'Wooden Pickaxe',
    output: ItemId.WoodenPickaxe,
    count: 1,
    width: 3,
    height: 3,
    pattern: [
      ItemId.Wood, ItemId.Wood, ItemId.Wood,
      null, ItemId.Stick, null,
      null, ItemId.Stick, null,
    ],
    needsTable: true,
  },
  {
    id: 'stone_pickaxe',
    label: 'Stone Pickaxe',
    output: ItemId.StonePickaxe,
    count: 1,
    width: 3,
    height: 3,
    pattern: [
      ItemId.Stone, ItemId.Stone, ItemId.Stone,
      null, ItemId.Stick, null,
      null, ItemId.Stick, null,
    ],
    needsTable: true,
  },
  {
    id: 'wooden_sword',
    label: 'Wooden Sword',
    output: ItemId.WoodenSword,
    count: 1,
    width: 1,
    height: 3,
    pattern: [ItemId.Wood, ItemId.Wood, ItemId.Stick],
    needsTable: true,
  },
  {
    id: 'stone_sword',
    label: 'Stone Sword',
    output: ItemId.StoneSword,
    count: 1,
    width: 1,
    height: 3,
    pattern: [ItemId.Stone, ItemId.Stone, ItemId.Stick],
    needsTable: true,
  },
  {
    id: 'oak_sign',
    label: 'Oak Sign',
    output: ItemId.Sign,
    count: 3,
    width: 3,
    height: 3,
    pattern: [
      ItemId.Wood, ItemId.Wood, ItemId.Wood,
      ItemId.Wood, ItemId.Wood, ItemId.Wood,
      null, ItemId.Stick, null,
    ],
    needsTable: true,
  },
  {
    id: 'oak_slab',
    label: 'Oak Slab',
    output: ItemId.OakSlab,
    count: 6,
    width: 3,
    height: 1,
    pattern: [ItemId.Wood, ItemId.Wood, ItemId.Wood],
    needsTable: true,
  },
  {
    id: 'stone_slab',
    label: 'Stone Slab',
    output: ItemId.StoneSlab,
    count: 6,
    width: 3,
    height: 1,
    pattern: [ItemId.Stone, ItemId.Stone, ItemId.Stone],
    needsTable: true,
  },
  {
    id: 'oak_stairs',
    label: 'Oak Stairs',
    output: ItemId.OakStairs,
    count: 4,
    width: 3,
    height: 3,
    pattern: [
      ItemId.Wood, null, null,
      ItemId.Wood, ItemId.Wood, null,
      ItemId.Wood, ItemId.Wood, ItemId.Wood,
    ],
    needsTable: true,
  },
  {
    id: 'stone_stairs',
    label: 'Stone Stairs',
    output: ItemId.StoneStairs,
    count: 4,
    width: 3,
    height: 3,
    pattern: [
      ItemId.Stone, null, null,
      ItemId.Stone, ItemId.Stone, null,
      ItemId.Stone, ItemId.Stone, ItemId.Stone,
    ],
    needsTable: true,
  },
  {
    id: 'furnace',
    label: 'Furnace',
    output: ItemId.Furnace,
    count: 1,
    width: 3,
    height: 3,
    pattern: [
      ItemId.Stone, ItemId.Stone, ItemId.Stone,
      ItemId.Stone, null, ItemId.Stone,
      ItemId.Stone, ItemId.Stone, ItemId.Stone,
    ],
    needsTable: true,
  },
  {
    id: 'wooden_shovel',
    label: 'Wooden Shovel',
    output: ItemId.WoodenShovel,
    count: 1,
    width: 1,
    height: 3,
    pattern: [ItemId.Wood, ItemId.Stick, ItemId.Stick],
    needsTable: true,
  },
  {
    id: 'stone_shovel',
    label: 'Stone Shovel',
    output: ItemId.StoneShovel,
    count: 1,
    width: 1,
    height: 3,
    pattern: [ItemId.Stone, ItemId.Stick, ItemId.Stick],
    needsTable: true,
  },
  {
    id: 'iron_shovel',
    label: 'Iron Shovel',
    output: ItemId.IronShovel,
    count: 1,
    width: 1,
    height: 3,
    pattern: [ItemId.IronIngot, ItemId.Stick, ItemId.Stick],
    needsTable: true,
  },
  {
    id: 'wooden_hoe',
    label: 'Wooden Hoe',
    output: ItemId.WoodenHoe,
    count: 1,
    width: 2,
    height: 3,
    pattern: [
      ItemId.Wood, ItemId.Wood,
      null, ItemId.Stick,
      null, ItemId.Stick,
    ],
    needsTable: true,
  },
  {
    id: 'stone_hoe',
    label: 'Stone Hoe',
    output: ItemId.StoneHoe,
    count: 1,
    width: 2,
    height: 3,
    pattern: [
      ItemId.Stone, ItemId.Stone,
      null, ItemId.Stick,
      null, ItemId.Stick,
    ],
    needsTable: true,
  },
  {
    id: 'iron_hoe',
    label: 'Iron Hoe',
    output: ItemId.IronHoe,
    count: 1,
    width: 2,
    height: 3,
    pattern: [
      ItemId.IronIngot, ItemId.IronIngot,
      null, ItemId.Stick,
      null, ItemId.Stick,
    ],
    needsTable: true,
  },
  {
    id: 'rail',
    label: 'Rail',
    output: ItemId.Rail,
    count: 16,
    width: 3,
    height: 3,
    pattern: [
      ItemId.IronIngot, null, ItemId.IronIngot,
      ItemId.IronIngot, ItemId.Stick, ItemId.IronIngot,
      ItemId.IronIngot, null, ItemId.IronIngot,
    ],
    needsTable: true,
  },
  {
    id: 'minecart',
    label: 'Minecart',
    output: ItemId.Minecart,
    count: 1,
    width: 3,
    height: 2,
    pattern: [
      ItemId.IronIngot, null, ItemId.IronIngot,
      ItemId.IronIngot, ItemId.IronIngot, ItemId.IronIngot,
    ],
    needsTable: true,
  },
  {
    id: 'cushion',
    label: 'Cushion',
    output: ItemId.Cushion,
    count: 3,
    width: 3,
    height: 2,
    pattern: [
      ItemId.Leaves, ItemId.Leaves, ItemId.Leaves,
      ItemId.Wood, ItemId.Wood, ItemId.Wood,
    ],
    needsTable: true,
  },
  {
    id: 'oak_door',
    label: 'Oak Door',
    output: ItemId.OakDoor,
    count: 3,
    width: 2,
    height: 3,
    pattern: [
      ItemId.Wood, ItemId.Wood,
      ItemId.Wood, ItemId.Wood,
      ItemId.Wood, ItemId.Wood,
    ],
    needsTable: true,
  },
  {
    id: 'sculpture',
    label: 'Sculpture',
    output: ItemId.Sculpture,
    count: 1,
    width: 2,
    height: 2,
    pattern: [
      ItemId.Clay, ItemId.Clay,
      ItemId.Clay, ItemId.Clay,
    ],
    needsTable: false,
  },
  {
    id: 'wooden_axe',
    label: 'Wooden Axe',
    output: ItemId.WoodenAxe,
    count: 1,
    width: 2,
    height: 3,
    pattern: [
      ItemId.Wood, ItemId.Wood,
      ItemId.Wood, ItemId.Stick,
      null, ItemId.Stick,
    ],
    needsTable: true,
  },
  {
    id: 'stone_axe',
    label: 'Stone Axe',
    output: ItemId.StoneAxe,
    count: 1,
    width: 2,
    height: 3,
    pattern: [
      ItemId.Stone, ItemId.Stone,
      ItemId.Stone, ItemId.Stick,
      null, ItemId.Stick,
    ],
    needsTable: true,
  },
  {
    id: 'iron_axe',
    label: 'Iron Axe',
    output: ItemId.IronAxe,
    count: 1,
    width: 2,
    height: 3,
    pattern: [
      ItemId.IronIngot, ItemId.IronIngot,
      ItemId.IronIngot, ItemId.Stick,
      null, ItemId.Stick,
    ],
    needsTable: true,
  },
  {
    id: 'bed',
    label: 'Red Bed',
    output: ItemId.Bed,
    count: 1,
    width: 3,
    height: 2,
    pattern: [
      ItemId.Wool, ItemId.Wool, ItemId.Wool,
      ItemId.Wood, ItemId.Wood, ItemId.Wood,
    ],
    needsTable: true,
  },
  {
    id: 'iron_helmet',
    label: 'Iron Helmet',
    output: ItemId.IronHelmet,
    count: 1,
    width: 3,
    height: 2,
    pattern: [
      ItemId.IronIngot, ItemId.IronIngot, ItemId.IronIngot,
      ItemId.IronIngot, null, ItemId.IronIngot,
    ],
    needsTable: true,
  },
  {
    id: 'iron_chestplate',
    label: 'Iron Chestplate',
    output: ItemId.IronChestplate,
    count: 1,
    width: 3,
    height: 3,
    pattern: [
      ItemId.IronIngot, null, ItemId.IronIngot,
      ItemId.IronIngot, ItemId.IronIngot, ItemId.IronIngot,
      ItemId.IronIngot, ItemId.IronIngot, ItemId.IronIngot,
    ],
    needsTable: true,
  },
  {
    id: 'iron_leggings',
    label: 'Iron Leggings',
    output: ItemId.IronLeggings,
    count: 1,
    width: 3,
    height: 3,
    pattern: [
      ItemId.IronIngot, ItemId.IronIngot, ItemId.IronIngot,
      ItemId.IronIngot, null, ItemId.IronIngot,
      ItemId.IronIngot, null, ItemId.IronIngot,
    ],
    needsTable: true,
  },
  {
    id: 'iron_boots',
    label: 'Iron Boots',
    output: ItemId.IronBoots,
    count: 1,
    width: 3,
    height: 2,
    pattern: [
      ItemId.IronIngot, null, ItemId.IronIngot,
      ItemId.IronIngot, null, ItemId.IronIngot,
    ],
    needsTable: true,
  },
  {
    id: 'chest',
    label: 'Chest',
    output: ItemId.Chest,
    count: 1,
    width: 3,
    height: 3,
    pattern: [
      ItemId.Wood, ItemId.Wood, ItemId.Wood,
      ItemId.Wood, null, ItemId.Wood,
      ItemId.Wood, ItemId.Wood, ItemId.Wood,
    ],
    needsTable: true,
  },
];

export const FURNACE_SMELT_SECONDS = 3.2;

export function getSmeltResult(itemId: ItemId): ItemId | null {
  switch (itemId) {
    case ItemId.RawIron:
    case ItemId.IronOre:
      return ItemId.IronIngot;
    case ItemId.Porkchop:
      return ItemId.CookedPorkchop;
    default:
      return null;
  }
}

export function getFuelBurnSeconds(itemId: ItemId): number {
  switch (itemId) {
    case ItemId.Coal:
      return 28;
    case ItemId.Wood:
    case ItemId.Log:
    case ItemId.CraftingTable:
    case ItemId.OakStairs:
      return 12;
    case ItemId.OakDoor:
    case ItemId.Sign:
      return 9;
    case ItemId.OakSlab:
    case ItemId.Cushion:
    case ItemId.Wool:
      return 6;
    case ItemId.Stick:
    case ItemId.Leaves:
    case ItemId.WoodenPickaxe:
    case ItemId.WoodenAxe:
    case ItemId.WoodenSword:
    case ItemId.WoodenShovel:
    case ItemId.WoodenHoe:
      return 4.5;
    default:
      return 0;
  }
}

export interface CraftMatch {
  recipeId: string;
  output: InventorySlot;
  consumeIndices: number[]; // indices inside the flat grid array that lose 1 count
}

function getTrimmedGrid(
  grid: Array<InventorySlot | null>,
  gridSize: number,
): { minX: number; minY: number; w: number; h: number; nonEmpty: number[] } | null {
  let minX = gridSize;
  let minY = gridSize;
  let maxX = -1;
  let maxY = -1;
  const nonEmpty: number[] = [];

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const idx = y * gridSize + x;
      const slot = grid[idx];
      if (slot && slot.count > 0) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        nonEmpty.push(idx);
      }
    }
  }

  if (nonEmpty.length === 0) return null;
  return {
    minX,
    minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
    nonEmpty,
  };
}

export function matchCraftingRecipe(
  grid: Array<InventorySlot | null>,
  gridSize: 2 | 3,
): CraftMatch | null {
  const bounds = getTrimmedGrid(grid, gridSize);
  if (!bounds) return null;

  // Special Minecraft repair recipe: 2 identical damaged tools combine durability + 5% bonus
  if (bounds.nonEmpty.length === 2) {
    const a = grid[bounds.nonEmpty[0]];
    const b = grid[bounds.nonEmpty[1]];
    if (a && b && a.itemId === b.itemId) {
      const def = ITEM_DEFS[a.itemId];
      if (def.maxDurability !== undefined) {
        const da = a.durability ?? def.maxDurability;
        const db = b.durability ?? def.maxDurability;
        const bonus = Math.floor(def.maxDurability * 0.05);
        const repaired = Math.min(def.maxDurability, da + db + bonus);
        return {
          recipeId: `repair_${a.itemId}`,
          output: makeSlot(a.itemId, 1, repaired),
          consumeIndices: [...bounds.nonEmpty],
        };
      }
    }
  }

  for (const recipe of CRAFTING_RECIPES) {
    if (recipe.shapeless) {
      if (bounds.nonEmpty.length !== recipe.pattern.length) continue;
      const needed = [...recipe.pattern].filter((x): x is ItemId => x !== null);
      const present = bounds.nonEmpty.map((idx) => grid[idx]!.itemId);
      if (needed.length !== present.length) continue;
      const sortedNeed = [...needed].sort();
      const sortedHave = [...present].sort();
      if (sortedNeed.every((item, i) => item === sortedHave[i])) {
        return {
          recipeId: recipe.id,
          output: makeSlot(recipe.output, recipe.count),
          consumeIndices: [...bounds.nonEmpty],
        };
      }
      continue;
    }

    // Shaped match (exact bounding box)
    if (bounds.w !== recipe.width || bounds.h !== recipe.height) continue;

    let matchNormal = true;
    let matchMirror = true;
    const consume: number[] = [];

    for (let ry = 0; ry < recipe.height; ry++) {
      for (let rx = 0; rx < recipe.width; rx++) {
        const idx = (bounds.minY + ry) * gridSize + (bounds.minX + rx);
        const actual = grid[idx]?.itemId ?? null;
        const expectNormal = recipe.pattern[ry * recipe.width + rx];
        const expectMirror = recipe.pattern[ry * recipe.width + (recipe.width - 1 - rx)];
        if (actual !== expectNormal) matchNormal = false;
        if (actual !== expectMirror) matchMirror = false;
        if (actual !== null) consume.push(idx);
      }
    }

    if (matchNormal || matchMirror) {
      return {
        recipeId: recipe.id,
        output: makeSlot(recipe.output, recipe.count),
        consumeIndices: consume,
      };
    }
  }

  return null;
}
