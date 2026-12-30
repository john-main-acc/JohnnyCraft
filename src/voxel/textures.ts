import * as THREE from 'three';
import { ATLAS_COLS, ATLAS_ROWS, ItemId, TILE_PX, TileIndex } from './constants';
import { hash2D } from './noise';

export type ItemIcons = Record<ItemId, string>;
// Keep alias for compatibility
export type BlockIcons = ItemIcons;

export interface VoxelTextureBundle {
  atlasTexture: THREE.CanvasTexture;
  icons: ItemIcons;
  dispose: () => void;
}

function rgb(r: number, g: number, b: number): string {
  return `rgb(${Math.round(Math.max(0, Math.min(255, r)))},${Math.round(Math.max(0, Math.min(255, g)))},${Math.round(Math.max(0, Math.min(255, b)))})`;
}

function paintTile(
  ctx: CanvasRenderingContext2D,
  tileIndex: TileIndex,
  pixelFn: (px: number, py: number) => string,
) {
  const col = tileIndex % ATLAS_COLS;
  const row = Math.floor(tileIndex / ATLAS_COLS);
  const ox = col * TILE_PX;
  const oy = row * TILE_PX;

  for (let py = 0; py < TILE_PX; py++) {
    for (let px = 0; px < TILE_PX; px++) {
      ctx.fillStyle = pixelFn(px, py);
      ctx.fillRect(ox + px, oy + py, 1, 1);
    }
  }
}

function drawIsometricBlockIcon(
  atlasCanvas: HTMLCanvasElement,
  topTile: TileIndex,
  leftTile: TileIndex,
  rightTile: TileIndex,
): string {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  ctx.imageSmoothingEnabled = false;

  const drawFace = (
    tile: TileIndex,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    shade: number,
  ) => {
    const col = tile % ATLAS_COLS;
    const row = Math.floor(tile / ATLAS_COLS);
    const sx = col * TILE_PX;
    const sy = row * TILE_PX;

    ctx.save();
    ctx.setTransform(
      (bx - ax) / TILE_PX,
      (by - ay) / TILE_PX,
      (cx - ax) / TILE_PX,
      (cy - ay) / TILE_PX,
      ax,
      ay,
    );
    ctx.drawImage(atlasCanvas, sx, sy, TILE_PX, TILE_PX, 0, 0, TILE_PX, TILE_PX);
    if (shade < 1) {
      ctx.fillStyle = `rgba(0,0,0,${1 - shade})`;
      ctx.fillRect(0, 0, TILE_PX, TILE_PX);
    }
    ctx.restore();
  };

  const top = [32, 6];
  const right = [56, 19];
  const bottomMid = [32, 32];
  const left = [8, 19];
  const leftBot = [8, 45];
  const bot = [32, 58];
  const rightBot = [56, 45];

  drawFace(topTile, left[0], left[1], top[0], top[1], bottomMid[0], bottomMid[1], 1.0);
  drawFace(leftTile, left[0], left[1], bottomMid[0], bottomMid[1], leftBot[0], leftBot[1], 0.85);
  drawFace(rightTile, bottomMid[0], bottomMid[1], right[0], right[1], bot[0], bot[1], 0.68);

  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(top[0], top[1]);
  ctx.lineTo(right[0], right[1]);
  ctx.lineTo(rightBot[0], rightBot[1]);
  ctx.lineTo(bot[0], bot[1]);
  ctx.lineTo(leftBot[0], leftBot[1]);
  ctx.lineTo(left[0], left[1]);
  ctx.closePath();
  ctx.stroke();

  return c.toDataURL('image/png');
}

function drawIsometricSlabIcon(atlasCanvas: HTMLCanvasElement, tile: TileIndex): string {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;

  const col = tile % ATLAS_COLS;
  const row = Math.floor(tile / ATLAS_COLS);
  const sx = col * TILE_PX;
  const sy = row * TILE_PX;

  const drawPartialFace = (
    subY: number,
    subH: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    shade: number,
  ) => {
    ctx.save();
    ctx.setTransform(
      (bx - ax) / TILE_PX,
      (by - ay) / TILE_PX,
      (cx - ax) / subH,
      (cy - ay) / subH,
      ax,
      ay,
    );
    ctx.drawImage(atlasCanvas, sx, sy + subY, TILE_PX, subH, 0, 0, TILE_PX, subH);
    if (shade < 1) {
      ctx.fillStyle = `rgba(0,0,0,${1 - shade})`;
      ctx.fillRect(0, 0, TILE_PX, subH);
    }
    ctx.restore();
  };

  // Lowered half-height isometric box
  const top = [32, 19];
  const right = [56, 32];
  const mid = [32, 45];
  const left = [8, 32];
  const leftBot = [8, 45];
  const bot = [32, 58];
  const rightBot = [56, 45];

  drawPartialFace(0, TILE_PX, left[0], left[1], top[0], top[1], mid[0], mid[1], 1.0);
  drawPartialFace(TILE_PX / 2, TILE_PX / 2, left[0], left[1], mid[0], mid[1], leftBot[0], leftBot[1], 0.85);
  drawPartialFace(TILE_PX / 2, TILE_PX / 2, mid[0], mid[1], right[0], right[1], bot[0], bot[1], 0.68);

  ctx.strokeStyle = 'rgba(0,0,0,0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(top[0], top[1]);
  ctx.lineTo(right[0], right[1]);
  ctx.lineTo(rightBot[0], rightBot[1]);
  ctx.lineTo(bot[0], bot[1]);
  ctx.lineTo(leftBot[0], leftBot[1]);
  ctx.lineTo(left[0], left[1]);
  ctx.closePath();
  ctx.stroke();

  return c.toDataURL('image/png');
}

function drawIsometricStairIcon(atlasCanvas: HTMLCanvasElement, tile: TileIndex): string {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;

  const col = tile % ATLAS_COLS;
  const row = Math.floor(tile / ATLAS_COLS);
  const sx = col * TILE_PX;
  const sy = row * TILE_PX;

  // Isometric projection helper: unit cube (u in [0..1] right-down, v in [0..1] left-down, h in [0..1] up)
  const proj = (u: number, v: number, h: number): [number, number] => [
    32 + (u - v) * 24,
    32 + (u + v) * 13 - h * 26,
  ];

  const drawQuad = (
    p0: [number, number],
    p1: [number, number],
    p2: [number, number],
    shade: number,
    srcY = 0,
    srcH = TILE_PX,
    srcX = 0,
    srcW = TILE_PX,
  ) => {
    ctx.save();
    ctx.setTransform(
      (p1[0] - p0[0]) / srcW,
      (p1[1] - p0[1]) / srcW,
      (p2[0] - p0[0]) / srcH,
      (p2[1] - p0[1]) / srcH,
      p0[0],
      p0[1],
    );
    ctx.drawImage(atlasCanvas, sx + srcX, sy + srcY, srcW, srcH, 0, 0, srcW, srcH);
    if (shade < 1) {
      ctx.fillStyle = `rgba(0,0,0,${1 - shade})`;
      ctx.fillRect(0, 0, srcW, srcH);
    }
    ctx.restore();
  };

  // Helper to draw an axis-aligned box [u0..u1, v0..v1, h0..h1]
  const drawIsoBox = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    h0: number,
    h1: number,
  ) => {
    const du = Math.max(1, Math.round((u1 - u0) * TILE_PX));
    const dv = Math.max(1, Math.round((v1 - v0) * TILE_PX));
    const dh = Math.max(1, Math.round((h1 - h0) * TILE_PX));
    const offH = TILE_PX - Math.round(h1 * TILE_PX);

    // Top face (+h)
    drawQuad(proj(u0, v0, h1), proj(u1, v0, h1), proj(u0, v1, h1), 1.0, 0, dv, 0, du);
    // Front-left face (+v)
    drawQuad(proj(u0, v1, h1), proj(u1, v1, h1), proj(u0, v1, h0), 0.85, offH, dh, 0, du);
    // Front-right face (+u)
    drawQuad(proj(u1, v0, h1), proj(u1, v1, h1), proj(u1, v0, h0), 0.68, offH, dh, 0, dv);
  };

  // Bottom full slab (drawn first) + upper back step (drawn on top)
  drawIsoBox(0, 1, 0, 1, 0, 0.5);
  drawIsoBox(0, 1, 0, 0.5, 0.5, 1.0);

  // Subtle silhouette outline around the L-shaped stair profile
  const outline: Array<[number, number]> = [
    proj(0, 0, 1),
    proj(1, 0, 1),
    proj(1, 0.5, 1),
    proj(1, 0.5, 0.5),
    proj(1, 1, 0.5),
    proj(1, 1, 0),
    proj(0, 1, 0),
    proj(0, 1, 0.5),
    proj(0, 0.5, 0.5),
    proj(0, 0.5, 1),
  ];
  ctx.strokeStyle = 'rgba(0,0,0,0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) {
    ctx.lineTo(outline[i][0], outline[i][1]);
  }
  ctx.closePath();
  ctx.stroke();

  return c.toDataURL('image/png');
}

function drawSpriteIcon(draw16: (px: (x: number, y: number, color: string) => void) => void): string {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.clearRect(0, 0, 16, 16);
  draw16((x, y, color) => {
    if (x < 0 || x >= 16 || y < 0 || y >= 16) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  });
  return c.toDataURL('image/png');
}

function drawStickIcon(): string {
  return drawSpriteIcon((px) => {
    for (let i = 0; i < 10; i++) {
      const x = 3 + i;
      const y = 12 - i;
      px(x, y, i % 3 === 0 ? '#9c7344' : '#7a552f');
      px(x, y - 1, '#583b1d');
      px(x + 1, y, '#4a3118');
    }
  });
}

function drawPickaxeIcon(headDark: string, headMid: string, headLight: string): string {
  return drawSpriteIcon((px) => {
    // Handle diagonal
    for (let i = 0; i < 9; i++) {
      const x = 3 + i;
      const y = 12 - i;
      px(x, y, i % 2 === 0 ? '#8c6438' : '#704d28');
      px(x, y - 1, '#4a3117');
      px(x + 1, y, '#3d2812');
    }
    // Classic curved pickaxe head across upper-right corner
    const headPixels: Array<[number, number, string]> = [
      [5, 2, headDark], [6, 2, headLight], [7, 2, headLight], [8, 2, headLight], [9, 2, headMid], [10, 2, headDark],
      [6, 3, headMid], [7, 3, headLight], [8, 3, headMid], [9, 3, headLight], [10, 3, headMid], [11, 3, headMid], [12, 3, headDark],
      [9, 4, headDark], [10, 4, headMid], [11, 4, headLight], [12, 4, headMid], [13, 4, headDark],
      [11, 5, headDark], [12, 5, headMid], [13, 5, headLight],
      [12, 6, headDark], [13, 6, headMid], [14, 6, headDark],
      [13, 7, headDark], [13, 8, headDark], [14, 7, headMid],
      [14, 8, headDark], [14, 9, headDark], [14, 10, headDark],
    ];
    for (const [x, y, col] of headPixels) {
      px(x, y, col);
    }
  });
}

function drawSwordIcon(bladeDark: string, bladeMid: string, bladeLight: string): string {
  return drawSpriteIcon((px) => {
    // Pommel & handle
    px(2, 13, '#4b3117');
    px(2, 12, '#6f4c28');
    px(3, 13, '#3b2612');
    px(3, 12, '#8c6438');
    px(4, 11, '#704d28');
    // Crossguard
    const guard: Array<[number, number, string]> = [
      [3, 8, '#3f2a14'], [4, 9, '#7a552f'], [5, 10, '#8f653b'], [6, 11, '#583b1d'], [7, 12, '#3a2511'],
      [4, 8, '#583b1d'], [5, 9, '#a17746'], [6, 10, '#6e4c27'],
    ];
    for (const [x, y, col] of guard) px(x, y, col);
    // Blade diagonal
    for (let i = 0; i < 8; i++) {
      const x = 6 + i;
      const y = 9 - i;
      px(x, y, bladeMid);
      px(x - 1, y, bladeDark);
      px(x, y + 1, bladeDark);
      px(x, y - 1, bladeLight);
      px(x + 1, y, bladeLight);
    }
    px(13, 2, bladeLight);
    px(14, 2, bladeMid);
    px(14, 1, bladeDark);
    px(13, 1, bladeDark);
    px(14, 3, bladeDark);
  });
}

function drawSignIcon(): string {
  return drawSpriteIcon((px) => {
    // Wooden post
    for (let y = 10; y <= 14; y++) {
      px(7, y, '#6b4d2b');
      px(8, y, '#533a1e');
    }
    // Board background with bevel rim
    for (let y = 3; y <= 10; y++) {
      for (let x = 1; x <= 14; x++) {
        if (y === 3 || y === 10 || x === 1 || x === 14) {
          px(x, y, '#6d4e2b');
        } else if (y === 4 || x === 2) {
          px(x, y, '#caa068');
        } else if (y === 6 || y === 8) {
          px(x, y, '#9c7344');
        } else {
          px(x, y, '#b88c52');
        }
      }
    }
    // Subtle dark "writing" pixels on sign board
    for (const x of [4, 5, 6, 8, 9, 10, 11]) px(x, 5, '#3b2b18');
    for (const x of [4, 5, 7, 8, 9, 11]) px(x, 7, '#3b2b18');
  });
}

export function createVoxelTextureAtlas(maxAnisotropy: number): VoxelTextureBundle {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * TILE_PX;
  canvas.height = ATLAS_ROWS * TILE_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for procedural voxel textures.');
  }

  // Tile 0: Grass Top
  paintTile(ctx, TileIndex.GrassTop, (px, py) => {
    const n1 = hash2D(px, py, 101);
    const n2 = hash2D(px >> 1, py >> 1, 202);
    const tuft = hash2D(px, py, 303);
    const v = (n1 - 0.5) * 24 + (n2 - 0.5) * 18 + (tuft > 0.88 ? 18 : tuft < 0.08 ? -16 : 0);
    return rgb(92 + v * 0.72, 166 + v * 0.95, 68 + v * 0.55);
  });

  // Tile 1: Grass Side
  paintTile(ctx, TileIndex.GrassSide, (px, py) => {
    const fringeNoise = Math.floor(hash2D(px, 0, 404) * 3) + 2;
    const edgeDrop = py === fringeNoise && hash2D(px, py, 405) > 0.35;
    if (py < fringeNoise || edgeDrop) {
      const gv = (hash2D(px, py, 406) - 0.5) * 24;
      const underShadow = py === fringeNoise - 1 && !edgeDrop ? -14 : 0;
      return rgb(90 + gv * 0.7 + underShadow, 160 + gv * 0.92 + underShadow, 66 + gv * 0.55 + underShadow);
    }
    const dv = (hash2D(px, py, 407) - 0.5) * 26;
    const pebble = hash2D(px, py, 408);
    if (pebble > 0.92) {
      return rgb(118 + dv * 0.4, 106 + dv * 0.4, 96 + dv * 0.4);
    }
    const dripShadow = py === fringeNoise ? -18 : 0;
    return rgb(138 + dv + dripShadow, 96 + dv * 0.75 + dripShadow, 64 + dv * 0.55 + dripShadow);
  });

  // Tile 2: Dirt Bottom
  paintTile(ctx, TileIndex.DirtBottom, (px, py) => {
    const dv = (hash2D(px, py, 505) - 0.5) * 28;
    const clump = (hash2D(px >> 1, py >> 1, 506) - 0.5) * 14;
    const pebble = hash2D(px, py, 507);
    if (pebble > 0.9) {
      return rgb(116 + dv * 0.4, 106 + dv * 0.4, 98 + dv * 0.4);
    }
    return rgb(134 + dv + clump, 93 + (dv + clump) * 0.76, 62 + (dv + clump) * 0.55);
  });

  // Tile 3: Stone
  paintTile(ctx, TileIndex.Stone, (px, py) => {
    const grain = (hash2D(px, py, 601) - 0.5) * 22;
    const strata = Math.sin(py * 0.85 + hash2D(px >> 2, py >> 2, 602) * 2.2) * 8;
    const crack = hash2D(px, py >> 1, 603);
    const band = hash2D(px >> 1, py, 604) > 0.82 ? 12 : 0;
    const shade = (crack < 0.08 ? -20 : 0) + band;
    const base = 132 + grain + strata + shade;
    return rgb(base * 0.98, base * 0.99, base * 1.03);
  });

  // Tile 4: Sand Biome Top
  paintTile(ctx, TileIndex.SandTop, (px, py) => {
    const ripple = Math.sin(px * 0.35 + py * 0.72) * 9;
    const grain = (hash2D(px, py, 701) - 0.5) * 18;
    const glint = hash2D(px, py, 702) > 0.91 ? 16 : hash2D(px, py, 702) < 0.06 ? -14 : 0;
    const v = ripple + grain + glint;
    return rgb(224 + v * 0.9, 199 + v * 0.85, 134 + v * 0.72);
  });

  // Tile 5: Sand Biome Side
  paintTile(ctx, TileIndex.SandSide, (px, py) => {
    const layer = py < 3 ? 10 : py % 5 === 0 ? -12 : py % 3 === 0 ? 5 : 0;
    const grain = (hash2D(px, py, 751) - 0.5) * 18;
    const pebble = hash2D(px, py, 752) > 0.93 ? -16 : 0;
    const v = layer + grain + pebble;
    return rgb(212 + v * 0.9, 184 + v * 0.82, 118 + v * 0.68);
  });

  // Tile 6: Stony Grass Top
  paintTile(ctx, TileIndex.StonyGrassTop, (px, py) => {
    const n1 = (hash2D(px, py, 801) - 0.5) * 24;
    const stoneFleck = hash2D(px, py, 802) > 0.78 || hash2D(px >> 1, py >> 1, 803) > 0.84;
    if (stoneFleck) {
      const s = 138 + n1 * 0.75;
      return rgb(s * 0.97, s, s * 1.03);
    }
    return rgb(100 + n1 * 0.75, 144 + n1 * 0.85, 84 + n1 * 0.62);
  });

  // Tile 7: Stony Grass Side
  paintTile(ctx, TileIndex.StonyGrassSide, (px, py) => {
    const fringe = Math.floor(hash2D(px, 0, 851) * 2) + 2;
    if (py < fringe || (py === fringe && hash2D(px, py, 854) > 0.5)) {
      const gv = (hash2D(px, py, 852) - 0.5) * 20;
      return rgb(98 + gv * 0.7, 140 + gv * 0.85, 82 + gv * 0.6);
    }
    const sv = (hash2D(px, py, 853) - 0.5) * 24;
    const pebble = hash2D(px, py, 855) > 0.78 ? 14 : 0;
    return rgb(124 + sv * 0.9 + pebble, 120 + sv * 0.88 + pebble, 114 + sv * 0.84 + pebble);
  });

  // Tile 8: Oak Log Side
  paintTile(ctx, TileIndex.LogSide, (px, py) => {
    const ridge = Math.sin(px * 1.45 + hash2D(px, py >> 2, 901) * 1.4);
    const fissure = (px % 4 === 0 && hash2D(px, py >> 1, 902) > 0.35) ? -22 : 0;
    const grain = (hash2D(px, py, 903) - 0.5) * 16;
    const streak = hash2D(px, py >> 2, 904) > 0.8 ? 12 : 0;
    const v = ridge * 10 + fissure + grain + streak;
    return rgb(104 + v * 0.92, 78 + v * 0.74, 48 + v * 0.52);
  });

  // Tile 9: Oak Log Top
  paintTile(ctx, TileIndex.LogTop, (px, py) => {
    const isBark = px === 0 || px === 15 || py === 0 || py === 15;
    if (isBark) {
      const bv = (hash2D(px, py, 910) - 0.5) * 18;
      return rgb(92 + bv, 68 + bv * 0.75, 42 + bv * 0.55);
    }
    const isInnerEdge = px === 1 || px === 14 || py === 1 || py === 14;
    const dx = Math.abs(px - 7.5);
    const dy = Math.abs(py - 7.5);
    const dist = Math.max(dx, dy);
    const ring = Math.round(dist) % 2 === 0 ? -12 : 10;
    const n = (hash2D(px, py, 911) - 0.5) * 14;
    const rimShade = isInnerEdge ? -14 : 0;
    return rgb(174 + ring + n + rimShade, 138 + (ring + n + rimShade) * 0.82, 86 + (ring + n + rimShade) * 0.58);
  });

  // Tile 10: Oak Wood Planks
  paintTile(ctx, TileIndex.WoodPlanks, (px, py) => {
    const boardIdx = Math.floor(py / 4);
    const isHorizSeam = py % 4 === 3;
    const vertSeamX = (boardIdx * 7 + 3) % 16;
    const isVertSeam = px === vertSeamX;
    const boardTone = (hash2D(0, boardIdx, 950) - 0.5) * 16;
    const grain = (hash2D(px >> 1, py, 951) - 0.5) * 14;
    const fine = (hash2D(px, py, 952) - 0.5) * 8;
    const seamDark = isHorizSeam ? -34 : isVertSeam ? -24 : py % 4 === 0 ? 10 : 0;
    const v = boardTone + grain + fine + seamDark;
    return rgb(178 + v * 0.95, 136 + v * 0.78, 80 + v * 0.52);
  });

  // Tile 11: Oak Leaves
  paintTile(ctx, TileIndex.Leaves, (px, py) => {
    const cluster = hash2D(px >> 1, py >> 1, 980);
    const leaf = hash2D(px, py, 981);
    const crevice = leaf < 0.19;
    if (crevice) {
      return rgb(38 + cluster * 14, 78 + cluster * 20, 26 + cluster * 10);
    }
    const highlight = leaf > 0.82 ? 22 : cluster > 0.72 ? 12 : 0;
    const n = (leaf - 0.5) * 26;
    return rgb(66 + n * 0.7 + highlight * 0.8, 128 + n * 0.9 + highlight, 44 + n * 0.5 + highlight * 0.4);
  });

  // Tile 12: Crafting Table Top (classic 3x3 workbench grid framed in dark wood)
  paintTile(ctx, TileIndex.CraftingTableTop, (px, py) => {
    const isBorder = px < 2 || px > 13 || py < 2 || py > 13;
    const isOuter = px === 0 || px === 15 || py === 0 || py === 15;
    if (isOuter) return rgb(82, 56, 32);
    if (isBorder) {
      const n = (hash2D(px, py, 1201) - 0.5) * 14;
      return rgb(118 + n, 82 + n * 0.7, 48 + n * 0.5);
    }
    const gx = px - 2;
    const gy = py - 2;
    const isGridLine = gx === 4 || gx === 8 || gy === 4 || gy === 8;
    if (isGridLine) return rgb(76, 52, 30);
    const n = (hash2D(px, py, 1202) - 0.5) * 16;
    return rgb(176 + n, 134 + n * 0.8, 82 + n * 0.55);
  });

  // Tile 13: Crafting Table Front (saw + hammer silhouettes on plank panel)
  paintTile(ctx, TileIndex.CraftingTableFront, (px, py) => {
    if (py < 2) return rgb(96, 66, 38);
    if (py === 2) return rgb(70, 48, 28);
    if (px === 0 || px === 15 || py === 15) return rgb(88, 60, 34);
    // Saw hanging on right side
    const isSawBlade = px >= 10 && px <= 13 && py >= 6 && py <= 11;
    const isSawHandle = px >= 10 && px <= 12 && py >= 4 && py <= 5;
    if (isSawHandle) return rgb(72, 46, 26);
    if (isSawBlade) return rgb(170, 176, 182);
    // Square hanging on left side
    if ((px === 3 || px === 4) && py >= 5 && py <= 10) return rgb(156, 162, 168);
    if (py >= 5 && py <= 6 && px >= 3 && px <= 7) return rgb(166, 172, 178);
    const board = py % 4 === 3 ? -18 : 0;
    const n = (hash2D(px, py, 1301) - 0.5) * 14;
    return rgb(166 + board + n, 124 + board * 0.75 + n * 0.75, 72 + board * 0.5 + n * 0.5);
  });

  // Tile 14: Crafting Table Side (vertical tool trim on warm oak boards)
  paintTile(ctx, TileIndex.CraftingTableSide, (px, py) => {
    if (py < 2) return rgb(96, 66, 38);
    if (py === 2) return rgb(70, 48, 28);
    if (px === 0 || px === 15 || py === 15) return rgb(88, 60, 34);
    // Pliers & hammer accent
    if (px >= 4 && px <= 5 && py >= 6 && py <= 11) return rgb(120, 124, 130);
    if (px >= 9 && px <= 11 && py >= 5 && py <= 7) return rgb(138, 142, 148);
    if (px === 10 && py >= 8 && py <= 12) return rgb(94, 66, 38);
    const board = py % 4 === 3 ? -18 : 0;
    const n = (hash2D(px, py, 1401) - 0.5) * 14;
    return rgb(158 + board + n, 118 + board * 0.75 + n * 0.75, 68 + board * 0.5 + n * 0.5);
  });

  // Tile 15: Sign Wood (warm smooth oak board)
  paintTile(ctx, TileIndex.SignWood, (px, py) => {
    const grain = Math.sin(py * 1.1 + hash2D(px >> 2, py, 1501)) * 6;
    const n = (hash2D(px, py, 1502) - 0.5) * 12;
    return rgb(186 + grain + n, 144 + (grain + n) * 0.8, 86 + (grain + n) * 0.55);
  });

  const atlasTexture = new THREE.CanvasTexture(canvas);
  atlasTexture.colorSpace = THREE.SRGBColorSpace;
  atlasTexture.magFilter = THREE.NearestFilter;
  atlasTexture.minFilter = THREE.NearestFilter;
  atlasTexture.generateMipmaps = false;
  atlasTexture.wrapS = THREE.ClampToEdgeWrapping;
  atlasTexture.wrapT = THREE.ClampToEdgeWrapping;
  atlasTexture.anisotropy = Math.min(4, maxAnisotropy || 1);
  atlasTexture.needsUpdate = true;

  const icons: ItemIcons = {
    [ItemId.Grass]: drawIsometricBlockIcon(canvas, TileIndex.GrassTop, TileIndex.GrassSide, TileIndex.GrassSide),
    [ItemId.Dirt]: drawIsometricBlockIcon(canvas, TileIndex.DirtBottom, TileIndex.DirtBottom, TileIndex.DirtBottom),
    [ItemId.Sand]: drawIsometricBlockIcon(canvas, TileIndex.SandTop, TileIndex.SandSide, TileIndex.SandSide),
    [ItemId.Stone]: drawIsometricBlockIcon(canvas, TileIndex.Stone, TileIndex.Stone, TileIndex.Stone),
    [ItemId.StonyGrass]: drawIsometricBlockIcon(canvas, TileIndex.StonyGrassTop, TileIndex.StonyGrassSide, TileIndex.StonyGrassSide),
    [ItemId.Log]: drawIsometricBlockIcon(canvas, TileIndex.LogTop, TileIndex.LogSide, TileIndex.LogSide),
    [ItemId.Wood]: drawIsometricBlockIcon(canvas, TileIndex.WoodPlanks, TileIndex.WoodPlanks, TileIndex.WoodPlanks),
    [ItemId.Leaves]: drawIsometricBlockIcon(canvas, TileIndex.Leaves, TileIndex.Leaves, TileIndex.Leaves),
    [ItemId.CraftingTable]: drawIsometricBlockIcon(
      canvas,
      TileIndex.CraftingTableTop,
      TileIndex.CraftingTableFront,
      TileIndex.CraftingTableSide,
    ),
    [ItemId.Sign]: drawSignIcon(),
    [ItemId.Stick]: drawStickIcon(),
    [ItemId.WoodenPickaxe]: drawPickaxeIcon('#5b3e20', '#9b7040', '#c4965b'),
    [ItemId.StonePickaxe]: drawPickaxeIcon('#4f5358', '#8c9096', '#b8bdc4'),
    [ItemId.WoodenSword]: drawSwordIcon('#5b3e20', '#9b7040', '#c4965b'),
    [ItemId.StoneSword]: drawSwordIcon('#4f5358', '#8c9096', '#b8bdc4'),
    [ItemId.OakSlab]: drawIsometricSlabIcon(canvas, TileIndex.WoodPlanks),
    [ItemId.StoneSlab]: drawIsometricSlabIcon(canvas, TileIndex.Stone),
    [ItemId.OakStairs]: drawIsometricStairIcon(canvas, TileIndex.WoodPlanks),
    [ItemId.StoneStairs]: drawIsometricStairIcon(canvas, TileIndex.Stone),
  };

  return {
    atlasTexture,
    icons,
    dispose: () => {
      atlasTexture.dispose();
    },
  };
}
