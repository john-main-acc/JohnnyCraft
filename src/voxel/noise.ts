export function sanitizeSeedName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '');
}

export function nameToSeed(name: string): number {
  let hash = 0;
  name = name.toLowerCase();

  for (let i = 0; i < name.length; i++) {
    hash = (hash * 37 + name.charCodeAt(i)) >>> 0;
  }

  return hash;
}

// Fast deterministic seeded PRNG (Mulberry32)
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast 2D integer hash returning [0, 1)
export function hash2D(x: number, z: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Deterministic gradient vectors for smooth 2D Perlin-style noise
const GRAD_X = [1, -1, 1, -1, 1, -1, 0, 0];
const GRAD_Y = [1, 1, -1, -1, 0, 0, 1, -1];

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function grad2(ix: number, iz: number, dx: number, dz: number, perm: Uint8Array): number {
  const g = perm[(perm[ix & 255] + (iz & 255)) & 255] & 7;
  return GRAD_X[g] * dx + GRAD_Y[g] * dz;
}

export class SeededNoise2D {
  private readonly perm: Uint8Array;

  constructor(seed: number) {
    this.perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      this.perm[i] = i;
    }
    const rng = mulberry32(seed);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = this.perm[i];
      this.perm[i] = this.perm[j];
      this.perm[j] = tmp;
    }
  }

  sample(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const u = fade(fx);
    const v = fade(fz);

    const n00 = grad2(ix, iz, fx, fz, this.perm);
    const n10 = grad2(ix + 1, iz, fx - 1, fz, this.perm);
    const n01 = grad2(ix, iz + 1, fx, fz - 1, this.perm);
    const n11 = grad2(ix + 1, iz + 1, fx - 1, fz - 1, this.perm);

    return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
  }

  // Returns approximately [-1, 1]
  fbm(x: number, z: number, octaves: number, lacunarity = 2.02, gain = 0.5): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.sample(x * freq, z * freq);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  // Returns approximately [0, 1] with sharp mountain ridges
  ridged(x: number, z: number, octaves: number, lacunarity = 2.08, gain = 0.52): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.sample(x * freq, z * freq));
      sum += amp * n * n;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
