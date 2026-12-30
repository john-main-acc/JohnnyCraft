import * as THREE from 'three';

export const SCULPTURE_RES = 16;
export const SCULPTURE_VOLUME = SCULPTURE_RES * SCULPTURE_RES * SCULPTURE_RES; // 4,096 voxels
export const SCULPTURE_PACKED_BYTES = SCULPTURE_VOLUME / 8; // 512 bytes
export const SCULPTURE_B64_LENGTH = 684; // base64(512 bytes), ends in '='
export const SCULPTURE_COLORS_B64_LENGTH = 5464; // base64(4096 bytes), ends in '=='
export const MAX_SCULPTURE_COLORS = 31; // voxel values 1..31 map to palette[0..30]

export const DEFAULT_SCULPTURE_PALETTE: string[] = [
  '#9aa4b2', // 1: Clay (default)
  '#f4f1ea', // 2: White
  '#7a828c', // 3: Slate
  '#2b2e33', // 4: Charcoal
  '#d14949', // 5: Red
  '#e37a36', // 6: Orange
  '#e8c448', // 7: Yellow
  '#84c44e', // 8: Lime
  '#3d854b', // 9: Green
  '#3ba8b0', // 10: Cyan
  '#4677c9', // 11: Blue
  '#8456c4', // 12: Purple
  '#db76a8', // 13: Pink
  '#875838', // 14: Brown
  '#f0b84b', // 15: Gold
];

export interface SculptureState {
  /** Length 4,096: 0 = empty, 1..31 = palette index + 1 */
  voxels: Uint8Array;
  /** Length 1..31 lowercase '#rrggbb' colors */
  palette: string[];
}

export function normalizeHexColor(hex: string): string {
  const clean = typeof hex === 'string' ? hex.trim().toLowerCase() : '';
  return /^#[0-9a-f]{6}$/.test(clean) ? clean : DEFAULT_SCULPTURE_PALETTE[0];
}

export function sculptureIndex(x: number, y: number, z: number): number {
  return (z * SCULPTURE_RES + y) * SCULPTURE_RES + x;
}

export function cloneSculptureState(state: SculptureState): SculptureState {
  return {
    voxels: new Uint8Array(state.voxels),
    palette: [...state.palette],
  };
}

/** Creates a full 16×16×16 regular cube of clay pixels (all 4,096 voxels filled with default clay). */
export function createDefaultSculpture(): SculptureState {
  const voxels = new Uint8Array(SCULPTURE_VOLUME);
  voxels.fill(1);
  return {
    voxels,
    palette: [...DEFAULT_SCULPTURE_PALETTE],
  };
}

export function isDefaultSculpture(state: SculptureState): boolean {
  if (state.palette.length === 0) return true;
  if (normalizeHexColor(state.palette[0]) !== DEFAULT_SCULPTURE_PALETTE[0]) return false;
  for (let i = 0; i < SCULPTURE_VOLUME; i++) {
    if (state.voxels[i] !== 1) return false;
  }
  return true;
}

export function countSculptureVoxels(data: Uint8Array | SculptureState): number {
  const voxels = data instanceof Uint8Array ? data : data.voxels;
  let count = 0;
  for (let i = 0; i < SCULPTURE_VOLUME; i++) {
    if (voxels[i] !== 0) count++;
  }
  return count;
}

/** Finds or adds a hex color in the sculpture palette (up to 31 colors). */
export function resolveSculptureColor(
  palette: string[],
  hex: string,
): { palette: string[]; colorValue: number } {
  const norm = normalizeHexColor(hex);
  const existingIdx = palette.findIndex((c) => normalizeHexColor(c) === norm);
  if (existingIdx !== -1) {
    return { palette, colorValue: existingIdx + 1 };
  }
  if (palette.length < MAX_SCULPTURE_COLORS) {
    const next = [...palette, norm];
    return { palette: next, colorValue: next.length };
  }
  // Palette full (31): replace the last custom slot
  const next = [...palette];
  next[MAX_SCULPTURE_COLORS - 1] = norm;
  return { palette: next, colorValue: MAX_SCULPTURE_COLORS };
}

/** Packs occupancy bitmask (voxels[i] !== 0) into a 684-char base64 string (512 bytes). */
export function encodeSculptureB64(data: Uint8Array): string {
  const packed = new Uint8Array(SCULPTURE_PACKED_BYTES);
  const len = Math.min(data.length, SCULPTURE_VOLUME);
  for (let i = 0; i < len; i++) {
    if (data[i] !== 0) {
      packed[i >> 3] |= 1 << (i & 7);
    }
  }
  let bin = '';
  for (let i = 0; i < SCULPTURE_PACKED_BYTES; i++) {
    bin += String.fromCharCode(packed[i]);
  }
  return btoa(bin);
}

/** Packs per-voxel palette indices (0..31) into a 5,464-char base64 string (4,096 bytes). */
export function encodeSculptureColorsB64(data: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < SCULPTURE_VOLUME; i++) {
    const val = i < data.length ? Math.min(MAX_SCULPTURE_COLORS, data[i]) : 0;
    bin += String.fromCharCode(val);
  }
  return btoa(bin);
}

/** Decodes legacy 684-char occupancy bitset OR full colored data (voxelsB64 + optional colorsB64 + palette). */
export function decodeSculpturePayload(
  voxelsB64: string,
  colorsB64?: string,
  rawPalette?: unknown,
): SculptureState | null {
  if (typeof voxelsB64 !== 'string' || voxelsB64.length !== SCULPTURE_B64_LENGTH) return null;
  try {
    const bin = atob(voxelsB64);
    if (bin.length !== SCULPTURE_PACKED_BYTES) return null;

    const palette: string[] = [];
    if (Array.isArray(rawPalette) && rawPalette.length >= 1) {
      const limit = Math.min(rawPalette.length, MAX_SCULPTURE_COLORS);
      for (let i = 0; i < limit; i++) {
        const entry = rawPalette[i];
        palette.push(typeof entry === 'string' ? normalizeHexColor(entry) : DEFAULT_SCULPTURE_PALETTE[0]);
      }
    } else {
      palette.push(...DEFAULT_SCULPTURE_PALETTE);
    }

    const voxels = new Uint8Array(SCULPTURE_VOLUME);
    let hasColors = false;
    if (typeof colorsB64 === 'string' && colorsB64.length === SCULPTURE_COLORS_B64_LENGTH) {
      const cBin = atob(colorsB64);
      if (cBin.length === SCULPTURE_VOLUME) {
        hasColors = true;
        for (let i = 0; i < SCULPTURE_VOLUME; i++) {
          const byte = bin.charCodeAt(i >> 3);
          const occupied = (byte & (1 << (i & 7))) !== 0;
          if (!occupied) {
            voxels[i] = 0;
          } else {
            const cVal = cBin.charCodeAt(i);
            voxels[i] = cVal >= 1 && cVal <= palette.length ? cVal : 1;
          }
        }
      }
    }

    if (!hasColors) {
      for (let i = 0; i < SCULPTURE_PACKED_BYTES; i++) {
        const byte = bin.charCodeAt(i);
        const base = i << 3;
        for (let bit = 0; bit < 8; bit++) {
          if ((byte & (1 << bit)) !== 0) {
            voxels[base + bit] = 1;
          }
        }
      }
    }

    return { voxels, palette };
  } catch {
    return null;
  }
}

/** Backwards-compatible wrapper decoding a 684-char occupancy base64 string into a SculptureState. */
export function decodeSculptureB64(b64: string): SculptureState | null {
  return decodeSculpturePayload(b64);
}

/** Serializes a SculptureState (voxels + colors + palette) into a compact string for inventory/localStorage. */
export function serializeSculpture(state: SculptureState): string {
  return JSON.stringify({
    v: encodeSculptureB64(state.voxels),
    c: encodeSculptureColorsB64(state.voxels),
    p: state.palette,
  });
}

/** Deserializes either the new JSON colored string or a legacy 684-char base64 bitset. */
export function deserializeSculpture(raw: string): SculptureState | null {
  if (typeof raw !== 'string' || !raw) return null;
  if (raw.length === SCULPTURE_B64_LENGTH && raw[0] !== '{') {
    return decodeSculpturePayload(raw);
  }
  try {
    const parsed = JSON.parse(raw) as { v?: unknown; c?: unknown; p?: unknown };
    if (typeof parsed?.v !== 'string') return null;
    return decodeSculpturePayload(
      parsed.v,
      typeof parsed.c === 'string' ? parsed.c : undefined,
      parsed.p,
    );
  } catch {
    return null;
  }
}

function hexToLinearRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(normalizeHexColor(hex));
  return [c.r, c.g, c.b];
}

interface SubFace {
  dir: [number, number, number];
  shade: number;
  corners: Array<[number, number, number]>;
}

const SUB_FACES: SubFace[] = [
  { dir: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.58, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, 1], shade: 0.88, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], shade: 0.78, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { dir: [1, 0, 0], shade: 0.74, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], shade: 0.69, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
];

function clayHash(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) & 255) / 255;
}

/**
 * Builds a neighbor-culled BufferGeometry for a 16×16×16 (4,096-voxel) painted clay sculpture.
 * When centered is true, the cube spans [-0.5, 0.5]^3; otherwise [0, 1]^3 in world block space.
 */
export function buildSculptureGeometry(
  state: SculptureState,
  centered = false,
): THREE.BufferGeometry {
  const { voxels, palette } = state;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const inv = 1 / SCULPTURE_RES;
  const offset = centered ? -0.5 : 0;
  let vertCount = 0;

  const paletteRgb = palette.map((hex) => hexToLinearRgb(hex));
  const fallbackRgb = hexToLinearRgb(DEFAULT_SCULPTURE_PALETTE[0]);

  for (let z = 0; z < SCULPTURE_RES; z++) {
    for (let y = 0; y < SCULPTURE_RES; y++) {
      const rowBase = (z * SCULPTURE_RES + y) * SCULPTURE_RES;
      for (let x = 0; x < SCULPTURE_RES; x++) {
        const val = voxels[rowBase + x];
        if (val === 0) continue;

        const rgb = paletteRgb[val - 1] ?? fallbackRgb;
        const grain = 0.94 + clayHash(x, y, z) * 0.1;
        const rBase = rgb[0] * grain;
        const gBase = rgb[1] * grain;
        const bBase = rgb[2] * grain;

        for (let f = 0; f < 6; f++) {
          const face = SUB_FACES[f];
          const nx = x + face.dir[0];
          const ny = y + face.dir[1];
          const nz = z + face.dir[2];

          if (
            nx >= 0 &&
            nx < SCULPTURE_RES &&
            ny >= 0 &&
            ny < SCULPTURE_RES &&
            nz >= 0 &&
            nz < SCULPTURE_RES &&
            voxels[sculptureIndex(nx, ny, nz)] !== 0
          ) {
            continue;
          }

          const s = face.shade;
          const cr = rBase * s;
          const cg = gBase * s;
          const cb = bBase * s;

          for (let c = 0; c < 4; c++) {
            const corner = face.corners[c];
            positions.push(
              offset + (x + corner[0]) * inv,
              offset + (y + corner[1]) * inv,
              offset + (z + corner[2]) * inv,
            );
            normals.push(face.dir[0], face.dir[1], face.dir[2]);
            colors.push(cr, cg, cb);
          }
          indices.push(vertCount, vertCount + 1, vertCount + 2, vertCount, vertCount + 2, vertCount + 3);
          vertCount += 4;
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export function createSculptureMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
}
