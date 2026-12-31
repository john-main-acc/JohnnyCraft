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

function drawShovelIcon(headDark: string, headMid: string, headLight: string): string {
  return drawSpriteIcon((px) => {
    for (let i = 0; i < 9; i++) {
      const x = 3 + i;
      const y = 12 - i;
      px(x, y, i % 2 === 0 ? '#8c6438' : '#704d28');
      px(x, y - 1, '#4a3117');
      px(x + 1, y, '#3d2812');
    }
    const head: Array<[number, number, string]> = [
      [10, 2, headDark], [11, 2, headLight], [12, 2, headLight], [13, 2, headDark],
      [9, 3, headDark], [10, 3, headLight], [11, 3, headMid], [12, 3, headLight], [13, 3, headMid], [14, 3, headDark],
      [9, 4, headDark], [10, 4, headMid], [11, 4, headLight], [12, 4, headMid], [13, 4, headDark],
      [10, 5, headDark], [11, 5, headMid], [12, 5, headDark],
      [11, 6, headDark],
    ];
    for (const [x, y, col] of head) px(x, y, col);
  });
}

function drawHoeIcon(headDark: string, headMid: string, headLight: string): string {
  return drawSpriteIcon((px) => {
    for (let i = 0; i < 9; i++) {
      const x = 3 + i;
      const y = 12 - i;
      px(x, y, i % 2 === 0 ? '#8c6438' : '#704d28');
      px(x, y - 1, '#4a3117');
      px(x + 1, y, '#3d2812');
    }
    const blade: Array<[number, number, string]> = [
      [6, 2, headDark], [7, 2, headLight], [8, 2, headLight], [9, 2, headMid], [10, 2, headMid], [11, 2, headDark],
      [7, 3, headDark], [8, 3, headMid], [9, 3, headLight], [10, 3, headMid], [11, 3, headLight], [12, 3, headDark],
      [10, 4, headDark], [11, 4, headMid], [12, 4, headMid],
      [11, 5, headDark], [12, 5, headDark],
    ];
    for (const [x, y, col] of blade) px(x, y, col);
  });
}

function drawAxeIcon(headDark: string, headMid: string, headLight: string): string {
  return drawSpriteIcon((px) => {
    for (let i = 0; i < 10; i++) {
      const x = 2 + i;
      const y = 13 - i;
      px(x, y, i % 2 === 0 ? '#6e4b28' : '#855a30');
      if (i > 0) px(x + 1, y, '#4a3118');
    }
    const head: Array<[number, number, string]> = [
      [8, 1, headDark], [9, 1, headLight], [10, 1, headLight],
      [7, 2, headDark], [8, 2, headMid], [9, 2, headLight], [10, 2, headMid], [11, 2, headDark],
      [6, 3, headDark], [7, 3, headLight], [8, 3, headMid], [9, 3, headLight], [10, 3, headMid], [11, 3, headMid], [12, 3, headDark],
      [6, 4, headDark], [7, 4, headMid], [8, 4, headMid], [9, 4, headDark], [11, 4, headMid], [12, 4, headDark],
      [7, 5, headDark], [8, 5, headDark],
      [11, 5, headDark], [12, 5, headDark],
    ];
    for (const [x, y, col] of head) px(x, y, col);
  });
}

function drawCoalIcon(): string {
  return drawSpriteIcon((px) => {
    const pts: Array<[number, number, string]> = [
      [6, 3, '#17191c'], [7, 3, '#2d3138'], [8, 3, '#3b4049'], [9, 3, '#1f2226'],
      [4, 4, '#17191c'], [5, 4, '#2a2e34'], [6, 4, '#444a54'], [7, 4, '#363b44'], [8, 4, '#26292f'], [9, 4, '#2f343c'], [10, 4, '#191b1f'],
      [3, 5, '#141618'], [4, 5, '#2b2f36'], [5, 5, '#3e444e'], [6, 5, '#292d34'], [7, 5, '#1d2025'], [8, 5, '#393e47'], [9, 5, '#2b2f36'], [10, 5, '#21242a'], [11, 5, '#141618'],
      [3, 6, '#141618'], [4, 6, '#23262c'], [5, 6, '#32373f'], [6, 6, '#4d5460'], [7, 6, '#31363e'], [8, 6, '#22252b'], [9, 6, '#353a42'], [10, 6, '#202328'], [11, 6, '#141618'],
      [3, 7, '#121416'], [4, 7, '#1e2126'], [5, 7, '#2c3037'], [6, 7, '#343941'], [7, 7, '#262a30'], [8, 7, '#1b1e23'], [9, 7, '#2b2f36'], [10, 7, '#1c1e23'], [11, 7, '#121416'],
      [4, 8, '#121416'], [5, 8, '#1c1f24'], [6, 8, '#282c32'], [7, 8, '#32373f'], [8, 8, '#22252a'], [9, 8, '#1a1d21'], [10, 8, '#141618'],
      [5, 9, '#121416'], [6, 9, '#1f2228'], [7, 9, '#24282e'], [8, 9, '#1b1e22'], [9, 9, '#141618'],
      [6, 10, '#101214'], [7, 10, '#181a1f'], [8, 10, '#121416'],
    ];
    for (const [x, y, col] of pts) px(x, y, col);
  });
}

function drawRawIronIcon(): string {
  return drawSpriteIcon((px) => {
    const pts: Array<[number, number, string]> = [
      [6, 4, '#6b5344'], [7, 4, '#b88f74'], [8, 4, '#d8b498'], [9, 4, '#8b6e58'],
      [5, 5, '#6b5344'], [6, 5, '#c49d82'], [7, 5, '#e8cbb4'], [8, 5, '#c8a388'], [9, 5, '#7e6352'], [10, 5, '#5b463a'],
      [4, 6, '#5e493d'], [5, 6, '#9c7d67'], [6, 6, '#d9b59a'], [7, 6, '#9d8270'], [8, 6, '#e2c4ab'], [9, 6, '#b8947a'], [10, 6, '#7a6150'], [11, 6, '#544237'],
      [4, 7, '#524036'], [5, 7, '#c7a48a'], [6, 7, '#e8ccb6'], [7, 7, '#876d5d'], [8, 7, '#c4a288'], [9, 7, '#997a64'], [10, 7, '#755c4c'], [11, 7, '#4c3b32'],
      [5, 8, '#5b483d'], [6, 8, '#9f7f69'], [7, 8, '#cfa98e'], [8, 8, '#9e806b'], [9, 8, '#775e4e'], [10, 8, '#564338'],
      [5, 9, '#4c3c33'], [6, 9, '#856b58'], [7, 9, '#a68771'], [8, 9, '#7a6151'], [9, 9, '#574439'],
      [6, 10, '#493930'], [7, 10, '#695345'], [8, 10, '#59463b'],
    ];
    for (const [x, y, col] of pts) px(x, y, col);
  });
}

function drawIronIngotIcon(): string {
  return drawSpriteIcon((px) => {
    for (let x = 3; x <= 12; x++) px(x, 6, x < 10 ? '#e6e9ee' : '#c6ccd4');
    for (let x = 2; x <= 13; x++) {
      px(x, 7, x === 2 || x === 13 ? '#6d737c' : x < 9 ? '#f2f4f7' : '#cfd4dc');
      px(x, 8, x === 2 || x === 13 ? '#595f68' : x < 10 ? '#c9cfd8' : '#a4acb8');
      px(x, 9, x === 2 || x === 13 ? '#4b5058' : '#8f96a2');
    }
    for (let x = 3; x <= 12; x++) px(x, 10, '#5d636c');
    for (let x = 4; x <= 11; x++) px(x, 5, '#7c838d');
  });
}

function drawRailIcon(): string {
  return drawSpriteIcon((px) => {
    // Horizontal wooden sleepers
    for (const y of [3, 7, 11, 14]) {
      for (let x = 2; x <= 13; x++) {
        px(x, y, (x + y) % 3 === 0 ? '#78552e' : '#946b3c');
        px(x, y + 1, '#593e20');
      }
    }
    // Two vertical iron rails
    for (let y = 1; y <= 15; y++) {
      px(4, y, '#cfd5de');
      px(5, y, '#7f8792');
      px(10, y, '#cfd5de');
      px(11, y, '#7f8792');
    }
  });
}

function drawMinecartIcon(): string {
  return drawSpriteIcon((px) => {
    // Outer iron tub rim & shading
    for (let x = 2; x <= 13; x++) {
      px(x, 5, x === 2 || x === 13 ? '#5b616a' : '#9ca3ae');
      px(x, 6, x === 2 || x === 13 ? '#4e545d' : '#656c76');
    }
    for (let y = 7; y <= 10; y++) {
      for (let x = 2; x <= 13; x++) {
        if (x === 2 || x === 13) px(x, y, '#525860');
        else if (x === 3 || x === 12) px(x, y, '#b5bcc7');
        else px(x, y, y === 10 ? '#68707a' : y === 7 ? '#8c949e' : '#7b828c');
      }
    }
    for (let x = 3; x <= 12; x++) px(x, 11, '#4c525b');
    // Subtle dark interior recess
    for (let x = 4; x <= 11; x++) px(x, 6, '#393e46');
    // Wheels
    px(4, 12, '#3a3f46'); px(5, 12, '#3a3f46');
    px(10, 12, '#3a3f46'); px(11, 12, '#3a3f46');
  });
}

function drawDoorIcon(): string {
  return drawSpriteIcon((px) => {
    for (let y = 1; y <= 14; y++) {
      for (let x = 4; x <= 11; x++) {
        if (x === 4 || x === 11 || y === 1 || y === 14) {
          px(x, y, '#6d4b26');
        } else if (y >= 3 && y <= 6 && (x === 6 || x === 9)) {
          px(x, y, '#3f2e1d'); // window hole outline
        } else if (y >= 3 && y <= 6 && x >= 6 && x <= 9) {
          px(x, y, '#c9dde9'); // window light pane
        } else if (y === 8 && x === 10) {
          px(x, y, '#e6c15c'); // brass knob
        } else if ((y === 4 || y === 12) && x === 4) {
          px(x, y, '#585d66'); // hinge
        } else if (y >= 9 && y <= 12 && (x === 6 || x === 9)) {
          px(x, y, '#7f5930');
        } else {
          px(x, y, (x + y) % 2 === 0 ? '#b7894e' : '#aa7c44');
        }
      }
    }
  });
}

function drawPorkchopIcon(cooked: boolean): string {
  return drawSpriteIcon((px) => {
    const outline = cooked ? '#4f2814' : '#8f3f4a';
    const light = cooked ? '#b5744a' : '#e38a94';
    const dark = cooked ? '#8c5230' : '#d57480';
    const fat = cooked ? '#d9b589' : '#f4d9d9';
    for (let y = 5; y <= 12; y++) {
      for (let x = 2; x <= 13; x++) {
        const dx = x - 7.5;
        const dy = y - 8.5;
        const d = (dx * dx) / 28 + (dy * dy) / 14;
        if (d <= 1.0) {
          if (d >= 0.72) px(x, y, outline);
          else if ((x >= 8 && x <= 11 && y >= 7 && y <= 9) || (x === 6 && y === 8)) px(x, y, fat);
          else px(x, y, (x + y) % 2 === 0 ? light : dark);
        }
      }
    }
    px(10, 10, '#f5f2ea'); px(11, 10, '#e8e2d4');
    px(11, 11, '#f5f2ea'); px(12, 11, '#c8bfa9');
  });
}

function drawIronHelmetIcon(): string {
  return drawSpriteIcon((px) => {
    for (let y = 3; y <= 11; y++) {
      for (let x = 3; x <= 12; x++) {
        if (y === 3 && (x === 3 || x === 12)) continue;
        if (y >= 8 && x >= 5 && x <= 10) {
          if (y === 8 && (x === 7 || x === 8)) px(x, y, '#d5dbe3'); // nose guard
          continue;
        }
        const edge = y === 3 || y === 11 || x === 3 || x === 12 || (y === 7 && x >= 5 && x <= 10);
        const hi = (y === 4 || x === 4 || x === 5) && !edge;
        px(x, y, edge ? '#59606b' : hi ? '#f0f3f8' : '#b8c0cc');
      }
    }
  });
}

function drawIronChestplateIcon(): string {
  return drawSpriteIcon((px) => {
    for (let y = 2; y <= 13; y++) {
      for (let x = 2; x <= 13; x++) {
        // Neck hole
        if (y <= 4 && x >= 6 && x <= 9) continue;
        // Side sleeves end at y=7
        if (y >= 8 && (x <= 3 || x >= 12)) continue;
        const edge =
          y === 2 || y === 13 || x === 2 || x === 13 ||
          (y === 7 && (x <= 3 || x >= 12)) ||
          (y >= 8 && (x === 4 || x === 11)) ||
          (y === 5 && x >= 6 && x <= 9) ||
          (y <= 4 && (x === 5 || x === 10));
        const hi = !edge && (x === 5 || x === 6 || y === 6 || y === 9);
        px(x, y, edge ? '#555c66' : hi ? '#edf1f7' : '#b4bcc8');
      }
    }
  });
}

function drawIronLeggingsIcon(): string {
  return drawSpriteIcon((px) => {
    for (let y = 2; y <= 13; y++) {
      for (let x = 3; x <= 12; x++) {
        // Gap between legs
        if (y >= 6 && x >= 7 && x <= 8) continue;
        const edge =
          y === 2 || y === 13 || x === 3 || x === 12 ||
          (y >= 6 && (x === 6 || x === 9)) ||
          (y === 5 && x >= 7 && x <= 8);
        const hi = !edge && (y === 3 || x === 4 || x === 10);
        px(x, y, edge ? '#555c66' : hi ? '#edf1f7' : '#b4bcc8');
      }
    }
  });
}

function drawIronBootsIcon(): string {
  return drawSpriteIcon((px) => {
    for (let y = 6; y <= 13; y++) {
      for (let x = 2; x <= 13; x++) {
        // Gap between boots
        if (x >= 7 && x <= 8) continue;
        // Ankle cut above toes
        if (y <= 9 && (x === 2 || x === 13)) continue;
        const edge =
          y === 13 || y === 6 ||
          (x === 6 || x === 9) ||
          (y >= 10 && (x === 2 || x === 13)) ||
          (y <= 9 && (x === 3 || x === 12)) ||
          (y === 9 && (x === 2 || x === 13));
        const hi = !edge && (y === 7 || y === 11 || x === 4 || x === 11);
        px(x, y, edge ? '#555c66' : hi ? '#edf1f7' : '#b4bcc8');
      }
    }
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

  // Tile 16: Iron Ore (stone embedded with metallic tan-iron nuggets)
  paintTile(ctx, TileIndex.IronOre, (px, py) => {
    const speck = hash2D(px >> 1, py >> 1, 1601);
    const fine = hash2D(px, py, 1602);
    const inCluster =
      (px >= 2 && px <= 5 && py >= 2 && py <= 5 && speck > 0.35) ||
      (px >= 9 && px <= 13 && py >= 4 && py <= 7 && speck > 0.42) ||
      (px >= 4 && px <= 8 && py >= 10 && py <= 13 && speck > 0.38) ||
      (px >= 10 && px <= 13 && py >= 10 && py <= 12 && speck > 0.52);
    if (inCluster && fine > 0.16) {
      const sheen = fine > 0.72 ? 26 : fine < 0.32 ? -24 : 0;
      return rgb(198 + sheen, 162 + sheen * 0.85, 134 + sheen * 0.72);
    }
    const grain = (hash2D(px, py, 601) - 0.5) * 22;
    const base = 128 + grain;
    return rgb(base * 0.98, base * 0.99, base * 1.03);
  });

  // Tile 17: Furnace Front (unlit recessed hearth & firebox)
  paintTile(ctx, TileIndex.FurnaceFront, (px, py) => {
    const border = px === 0 || px === 15 || py === 0 || py === 15;
    if (border) return rgb(86, 88, 92);
    const inTopOpening = px >= 3 && px <= 12 && py >= 3 && py <= 7;
    const inBottomAsh = px >= 3 && px <= 12 && py >= 10 && py <= 13;
    if (inTopOpening || inBottomAsh) {
      const depth = hash2D(px, py, 1702) * 14;
      return rgb(34 + depth, 34 + depth, 38 + depth);
    }
    const midBar = py === 8 || py === 9;
    const n = (hash2D(px, py, 1701) - 0.5) * 22;
    const b = (midBar ? 112 : 126) + n;
    return rgb(b, b, b * 1.02);
  });

  // Tile 18: Furnace Front Lit (warm amber-orange glow inside firebox)
  paintTile(ctx, TileIndex.FurnaceFrontLit, (px, py) => {
    const border = px === 0 || px === 15 || py === 0 || py === 15;
    if (border) return rgb(86, 88, 92);
    const inFire = px >= 4 && px <= 11 && py >= 10 && py <= 13;
    const inTopGlow = px >= 3 && px <= 12 && py >= 3 && py <= 7;
    if (inFire) {
      const flame = hash2D(px, py, 1802);
      if (py >= 12 || flame > 0.62) return rgb(252, 206, 78);
      return rgb(232, 118, 34);
    }
    if (inTopGlow) {
      const depth = hash2D(px, py, 1803) * 18;
      return rgb(68 + depth, 42 + depth * 0.5, 28 + depth * 0.3);
    }
    const n = (hash2D(px, py, 1701) - 0.5) * 20;
    const b = 122 + n;
    return rgb(b + 10, b, b - 4);
  });

  // Tile 19: Furnace Side (reinforced stone blocks)
  paintTile(ctx, TileIndex.FurnaceSide, (px, py) => {
    if (px === 0 || px === 15 || py === 0 || py === 15) return rgb(88, 90, 95);
    const brick = (py % 4 === 0 || (px + Math.floor(py / 4) * 5) % 8 === 0) ? -18 : 0;
    const n = (hash2D(px, py, 1901) - 0.5) * 20;
    const b = 128 + brick + n;
    return rgb(b, b, b * 1.02);
  });

  // Tile 20: Furnace Top (smooth stone cap)
  paintTile(ctx, TileIndex.FurnaceTop, (px, py) => {
    const rim = px === 0 || px === 15 || py === 0 || py === 15 ? -22 : 0;
    const n = (hash2D(px, py, 2001) - 0.5) * 14;
    const b = 142 + rim + n;
    return rgb(b, b * 1.01, b * 1.03);
  });

  // Tile 21: Cushion Top (plush quilted crimson-coral fabric with center button)
  paintTile(ctx, TileIndex.CushionTop, (px, py) => {
    const seam = px === 0 || px === 15 || py === 0 || py === 15;
    const tuftLine = (px === 7 || px === 8) && (py === 7 || py === 8);
    const diag = Math.abs(px - 7.5) + Math.abs(py - 7.5);
    const stitch = (px === 2 || px === 13 || py === 2 || py === 13) && (px + py) % 2 === 0;
    if (tuftLine) return rgb(138, 42, 46);
    if (seam) return rgb(146, 52, 54);
    if (stitch) return rgb(228, 178, 162);
    const puff = Math.max(-12, 16 - diag * 2.2);
    const weave = ((px + py) % 2 === 0 ? 5 : -5) + (hash2D(px, py, 2101) - 0.5) * 10;
    return rgb(198 + puff + weave, 72 + puff * 0.55 + weave * 0.5, 68 + puff * 0.45 + weave * 0.4);
  });

  // Tile 22: Farmland Top (dark plowed soil furrows)
  paintTile(ctx, TileIndex.FarmlandTop, (px, py) => {
    const furrow = py % 4 === 1 || py % 4 === 2 ? -22 : 10;
    const n = (hash2D(px, py, 2201) - 0.5) * 18;
    return rgb(104 + furrow + n, 68 + furrow * 0.72 + n * 0.7, 42 + furrow * 0.5 + n * 0.5);
  });

  // Tile 23: Oak Door Panel (warm vertical oak door boards with iron hinge accents)
  paintTile(ctx, TileIndex.OakDoorPanel, (px, py) => {
    if (px === 0 || px === 15 || py === 0 || py === 15) return rgb(92, 62, 34);
    const board = px % 4 === 0 ? -18 : 0;
    const n = (hash2D(px, py, 2301) - 0.5) * 12;
    return rgb(168 + board + n, 126 + board * 0.75 + n * 0.75, 72 + board * 0.5 + n * 0.5);
  });

  // Tile 24: Coal Ore (stone speckled with crisp jet-black coal clusters)
  paintTile(ctx, TileIndex.CoalOre, (px, py) => {
    const speck = hash2D(px >> 1, py >> 1, 2401);
    const fine = hash2D(px, py, 2402);
    const inCluster =
      (px >= 2 && px <= 5 && py >= 3 && py <= 6 && speck > 0.34) ||
      (px >= 8 && px <= 13 && py >= 2 && py <= 5 && speck > 0.38) ||
      (px >= 4 && px <= 9 && py >= 9 && py <= 13 && speck > 0.34) ||
      (px >= 10 && px <= 13 && py >= 9 && py <= 12 && speck > 0.44);
    if (inCluster && fine > 0.14) {
      const shade = fine > 0.74 ? 22 : fine < 0.3 ? -10 : 0;
      const b = 34 + shade;
      return rgb(b, b + 2, b + 5);
    }
    const grain = (hash2D(px, py, 601) - 0.5) * 22;
    const base = 128 + grain;
    return rgb(base * 0.98, base * 0.99, base * 1.03);
  });

  // Tile 25: Clay (smooth cool grey-blue river clay block)
  paintTile(ctx, TileIndex.Clay, (px, py) => {
    const wave = Math.sin(py * 0.7 + px * 0.3) * 4;
    const n = (hash2D(px, py, 2501) - 0.5) * 14;
    const b = 158 + wave + n;
    return rgb(b * 0.97, b * 1.01, b * 1.07);
  });

  // Tile 26: Sculpture (sculptable clay cube with subtle 16x16 modeling grid border)
  paintTile(ctx, TileIndex.Sculpture, (px, py) => {
    const rim = px === 0 || px === 15 || py === 0 || py === 15 ? -18 : 0;
    const grid = (px % 4 === 0 || py % 4 === 0) ? -5 : 0;
    const n = (hash2D(px, py, 2601) - 0.5) * 10;
    const b = 166 + rim + grid + n;
    return rgb(b * 0.96, b * 1.0, b * 1.06);
  });

  // Tile 27: White Wool (fluffy soft knit fleece)
  paintTile(ctx, TileIndex.Wool, (px, py) => {
    const puff = Math.sin(px * 0.85) * Math.cos(py * 0.85) * 8;
    const n = (hash2D(px, py, 2701) - 0.5) * 16;
    const b = 232 + puff + n;
    return rgb(b, b * 0.985, b * 0.955);
  });

  // Tile 28: Bed Blanket (warm red quilted wool blanket)
  paintTile(ctx, TileIndex.BedBlanket, (px, py) => {
    const fold = px === 0 || px === 15 || py === 0 || py === 15 ? -16 : 0;
    const stitch = (px % 4 === 0 && py % 2 === 0) ? -8 : 0;
    const n = (hash2D(px, py, 2801) - 0.5) * 12;
    return rgb(196 + fold + stitch + n, 52 + fold * 0.4 + n * 0.35, 48 + fold * 0.4 + n * 0.35);
  });

  // Tile 29: Bed Pillow (crisp white pillow with red blanket trim on bottom edge)
  paintTile(ctx, TileIndex.BedPillow, (px, py) => {
    if (py >= 11) {
      const n = (hash2D(px, py, 2901) - 0.5) * 12;
      return rgb(192 + n, 50 + n * 0.4, 46 + n * 0.4);
    }
    const edge = px === 0 || px === 15 || py === 0 ? -18 : 0;
    const puff = Math.sin((px / 15) * Math.PI) * Math.sin((py / 11) * Math.PI) * 12;
    const n = (hash2D(px, py, 2909) - 0.5) * 8;
    const b = 232 + edge + puff + n;
    return rgb(b, b * 0.99, b * 0.96);
  });

  // Tile 30: Bed Side (red blanket overhang over oak plank frame)
  paintTile(ctx, TileIndex.BedSide, (px, py) => {
    const n = (hash2D(px, py, 3001) - 0.5) * 12;
    if (py <= 8) {
      return rgb(178 + n, 46 + n * 0.35, 42 + n * 0.35);
    }
    const seam = py === 9 ? -22 : 0;
    return rgb(156 + seam + n, 114 + seam + n * 0.8, 66 + seam + n * 0.6);
  });

  // Tile 31: Chest Top (warm oak planks framed in dark timber)
  paintTile(ctx, TileIndex.ChestTop, (px, py) => {
    const border = px === 0 || px === 15 || py === 0 || py === 15;
    const inner = px === 1 || px === 14 || py === 1 || py === 14;
    const n = (hash2D(px, py, 3101) - 0.5) * 14;
    if (border) return rgb(58 + n * 0.5, 42 + n * 0.4, 24 + n * 0.3);
    if (inner) return rgb(118 + n * 0.7, 82 + n * 0.5, 38 + n * 0.4);
    const plank = py % 4 === 0 ? -12 : 0;
    return rgb(166 + plank + n, 118 + plank * 0.8 + n * 0.7, 56 + plank * 0.5 + n * 0.5);
  });

  // Tile 32: Chest Side (oak panel with lid seam and dark corner trim)
  paintTile(ctx, TileIndex.ChestSide, (px, py) => {
    const border = px === 0 || px === 15 || py === 0 || py === 15;
    const inner = px === 1 || px === 14 || py === 1 || py === 14;
    const seam = py === 5;
    const n = (hash2D(px, py, 3201) - 0.5) * 14;
    if (border || seam) return rgb(56 + n * 0.4, 40 + n * 0.35, 22 + n * 0.3);
    if (inner) return rgb(112 + n * 0.6, 78 + n * 0.5, 36 + n * 0.4);
    const plank = py % 4 === 0 ? -10 : 0;
    return rgb(156 + plank + n, 110 + plank * 0.8 + n * 0.7, 52 + plank * 0.5 + n * 0.4);
  });

  // Tile 33: Chest Front (oak chest face with dark seam & iron latch)
  paintTile(ctx, TileIndex.ChestFront, (px, py) => {
    // Classic raised silver-iron latch spanning lid seam
    if (px >= 7 && px <= 8 && py >= 4 && py <= 7) {
      if (py === 4) return rgb(228, 232, 236);
      if (py === 7) return rgb(138, 144, 152);
      return rgb(198, 204, 212);
    }
    const border = px === 0 || px === 15 || py === 0 || py === 15;
    const inner = px === 1 || px === 14 || py === 1 || py === 14;
    const seam = py === 5;
    const n = (hash2D(px, py, 3301) - 0.5) * 14;
    if (border || seam) return rgb(56 + n * 0.4, 40 + n * 0.35, 22 + n * 0.3);
    if (inner) return rgb(116 + n * 0.6, 80 + n * 0.5, 38 + n * 0.4);
    const plank = py % 4 === 0 ? -10 : 0;
    return rgb(162 + plank + n, 114 + plank * 0.8 + n * 0.7, 54 + plank * 0.5 + n * 0.4);
  });

  const atlasTexture = new THREE.CanvasTexture(canvas);
  atlasTexture.colorSpace = THREE.SRGBColorSpace;
  atlasTexture.magFilter = THREE.NearestFilter;
  atlasTexture.minFilter = THREE.NearestFilter;
  atlasTexture.generateMipmaps = false;
  atlasTexture.wrapS = THREE.ClampToEdgeWrapping;
  atlasTexture.wrapT = THREE.ClampToEdgeWrapping;
  atlasTexture.anisotropy = Math.max(1, Math.min(4, maxAnisotropy || 1));
  atlasTexture.needsUpdate = true;

  const icons: ItemIcons = {
    [ItemId.Grass]: drawIsometricBlockIcon(canvas, TileIndex.GrassTop, TileIndex.GrassSide, TileIndex.GrassSide),
    [ItemId.Dirt]: drawIsometricBlockIcon(canvas, TileIndex.DirtBottom, TileIndex.DirtBottom, TileIndex.DirtBottom),
    [ItemId.Sand]: drawIsometricBlockIcon(canvas, TileIndex.SandTop, TileIndex.SandSide, TileIndex.SandSide),
    [ItemId.Stone]: drawIsometricBlockIcon(canvas, TileIndex.Stone, TileIndex.Stone, TileIndex.Stone),
    [ItemId.StonyGrass]: drawIsometricBlockIcon(canvas, TileIndex.StonyGrassTop, TileIndex.StonyGrassSide, TileIndex.StonyGrassSide),
    [ItemId.IronOre]: drawIsometricBlockIcon(canvas, TileIndex.IronOre, TileIndex.IronOre, TileIndex.IronOre),
    [ItemId.CoalOre]: drawIsometricBlockIcon(canvas, TileIndex.CoalOre, TileIndex.CoalOre, TileIndex.CoalOre),
    [ItemId.Clay]: drawIsometricBlockIcon(canvas, TileIndex.Clay, TileIndex.Clay, TileIndex.Clay),
    [ItemId.Sculpture]: drawIsometricBlockIcon(canvas, TileIndex.Sculpture, TileIndex.Sculpture, TileIndex.Sculpture),
    [ItemId.Wool]: drawIsometricBlockIcon(canvas, TileIndex.Wool, TileIndex.Wool, TileIndex.Wool),
    [ItemId.Bed]: drawIsometricBlockIcon(canvas, TileIndex.BedPillow, TileIndex.BedSide, TileIndex.BedBlanket),
    [ItemId.Log]: drawIsometricBlockIcon(canvas, TileIndex.LogTop, TileIndex.LogSide, TileIndex.LogSide),
    [ItemId.Wood]: drawIsometricBlockIcon(canvas, TileIndex.WoodPlanks, TileIndex.WoodPlanks, TileIndex.WoodPlanks),
    [ItemId.Leaves]: drawIsometricBlockIcon(canvas, TileIndex.Leaves, TileIndex.Leaves, TileIndex.Leaves),
    [ItemId.CraftingTable]: drawIsometricBlockIcon(
      canvas,
      TileIndex.CraftingTableTop,
      TileIndex.CraftingTableFront,
      TileIndex.CraftingTableSide,
    ),
    [ItemId.Furnace]: drawIsometricBlockIcon(
      canvas,
      TileIndex.FurnaceTop,
      TileIndex.FurnaceFront,
      TileIndex.FurnaceSide,
    ),
    [ItemId.Chest]: drawIsometricBlockIcon(
      canvas,
      TileIndex.ChestTop,
      TileIndex.ChestFront,
      TileIndex.ChestSide,
    ),
    [ItemId.OakDoor]: drawDoorIcon(),
    [ItemId.Cushion]: drawIsometricSlabIcon(canvas, TileIndex.CushionTop),
    [ItemId.Rail]: drawRailIcon(),
    [ItemId.Minecart]: drawMinecartIcon(),
    [ItemId.Sign]: drawSignIcon(),
    [ItemId.Stick]: drawStickIcon(),
    [ItemId.Coal]: drawCoalIcon(),
    [ItemId.RawIron]: drawRawIronIcon(),
    [ItemId.IronIngot]: drawIronIngotIcon(),
    [ItemId.Porkchop]: drawPorkchopIcon(false),
    [ItemId.CookedPorkchop]: drawPorkchopIcon(true),
    [ItemId.IronHelmet]: drawIronHelmetIcon(),
    [ItemId.IronChestplate]: drawIronChestplateIcon(),
    [ItemId.IronLeggings]: drawIronLeggingsIcon(),
    [ItemId.IronBoots]: drawIronBootsIcon(),
    [ItemId.WoodenPickaxe]: drawPickaxeIcon('#5b3e20', '#9b7040', '#c4965b'),
    [ItemId.StonePickaxe]: drawPickaxeIcon('#4f5358', '#8c9096', '#b8bdc4'),
    [ItemId.WoodenAxe]: drawAxeIcon('#5b3e20', '#9b7040', '#c4965b'),
    [ItemId.StoneAxe]: drawAxeIcon('#4f5358', '#8c9096', '#b8bdc4'),
    [ItemId.IronAxe]: drawAxeIcon('#6b727d', '#c7cdd6', '#f2f4f8'),
    [ItemId.WoodenSword]: drawSwordIcon('#5b3e20', '#9b7040', '#c4965b'),
    [ItemId.StoneSword]: drawSwordIcon('#4f5358', '#8c9096', '#b8bdc4'),
    [ItemId.WoodenShovel]: drawShovelIcon('#5b3e20', '#9b7040', '#c4965b'),
    [ItemId.StoneShovel]: drawShovelIcon('#4f5358', '#8c9096', '#b8bdc4'),
    [ItemId.IronShovel]: drawShovelIcon('#6b727d', '#c7cdd6', '#f2f4f8'),
    [ItemId.WoodenHoe]: drawHoeIcon('#5b3e20', '#9b7040', '#c4965b'),
    [ItemId.StoneHoe]: drawHoeIcon('#4f5358', '#8c9096', '#b8bdc4'),
    [ItemId.IronHoe]: drawHoeIcon('#6b727d', '#c7cdd6', '#f2f4f8'),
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
