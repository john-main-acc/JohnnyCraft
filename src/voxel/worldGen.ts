import { BiomeId, BlockId, CHUNK_SIZE, CHUNK_VOLUME, WORLD_HEIGHT } from './constants';
import { SeededNoise2D, clamp, hash2D, smoothstep } from './noise';

export interface ColumnSample {
  height: number; // Integer top voxel Y in [0, WORLD_HEIGHT - 1]
  biome: BiomeId;
  sandWeight: number;
  oakWeight: number;
  mountainWeight: number;
  soilDepth: number;
}

export class WorldGenerator {
  readonly seed: number;
  private readonly biomeNoise: SeededNoise2D;
  private readonly mountainMaskNoise: SeededNoise2D;
  private readonly detailNoise: SeededNoise2D;
  private readonly ridgeNoise: SeededNoise2D;
  private readonly duneNoise: SeededNoise2D;

  private readonly offsetX: number;
  private readonly offsetZ: number;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.biomeNoise = new SeededNoise2D(seed + 17);
    this.mountainMaskNoise = new SeededNoise2D(seed + 131);
    this.detailNoise = new SeededNoise2D(seed + 547);
    this.ridgeNoise = new SeededNoise2D(seed + 911);
    this.duneNoise = new SeededNoise2D(seed + 1423);

    const anchor = this.findBiomeJunctionOffset();
    this.offsetX = anchor.x;
    this.offsetZ = anchor.z;
  }

  private sampleRawWeights(sx: number, sz: number): { sand: number; oak: number; mountain: number } {
    const moisture = this.biomeNoise.fbm(sx * 0.0082, sz * 0.0082, 3);
    const elevationField = this.mountainMaskNoise.fbm(sx * 0.0074 + 41.3, sz * 0.0074 - 27.9, 3);

    const mountain = smoothstep(0.08, 0.34, elevationField);
    const drySplit = smoothstep(-0.04, -0.26, moisture);
    const lowland = 1 - mountain;
    const sand = lowland * drySplit;
    const oak = lowland * (1 - drySplit);

    return { sand, oak, mountain };
  }

  private findBiomeJunctionOffset(): { x: number; z: number } {
    let bestX = 0;
    let bestZ = 0;
    let bestScore = -1;

    for (let z = -120; z <= 120; z += 16) {
      for (let x = -120; x <= 120; x += 16) {
        let hasSand = false;
        let hasOak = false;
        let hasMountain = false;
        for (let dz = -36; dz <= 36; dz += 18) {
          for (let dx = -36; dx <= 36; dx += 18) {
            const w = this.sampleRawWeights(x + dx, z + dz);
            if (w.sand > 0.55) hasSand = true;
            if (w.oak > 0.55) hasOak = true;
            if (w.mountain > 0.55) hasMountain = true;
          }
        }
        const center = this.sampleRawWeights(x, z);
        const diversity = (hasSand ? 1 : 0) + (hasOak ? 1 : 0) + (hasMountain ? 1 : 0);
        const score = diversity * 10 + center.oak * 2.5 - center.mountain * 0.6;
        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestZ = z;
        }
      }
    }

    return { x: bestX, z: bestZ };
  }

  sampleColumn(worldX: number, worldZ: number): ColumnSample {
    const sx = worldX + this.offsetX;
    const sz = worldZ + this.offsetZ;

    const raw = this.sampleRawWeights(sx, sz);

    // 1. Sand biome: rolling dunes around internal y = 20..27 (display Y = -12..-5)
    const dunePrimary = Math.sin(sx * 0.085 + this.duneNoise.fbm(sx * 0.025, sz * 0.025, 2) * 3.8);
    const duneSoft = this.detailNoise.fbm(sx * 0.022, sz * 0.022, 3);
    const sandHeight = 22.5 + dunePrimary * 2.1 + duneSoft * 4.2;

    // 2. Oak biome: lush rolling meadows around internal y = 28..37 (display Y = -4..+5)
    const rolling = this.detailNoise.fbm(sx * 0.018 + 11.4, sz * 0.018 - 7.1, 4);
    const smallBump = this.detailNoise.fbm(sx * 0.055, sz * 0.055, 2);
    const oakHeight = 31.2 + rolling * 7.2 + smallBump * 2.0;

    // 3. Mountains biome: steep stone crags rising up to internal y = 61 (display Y = +29, 64 blocks from void!)
    const ridgeMain = this.ridgeNoise.ridged(sx * 0.017 - 3.7, sz * 0.017 + 19.2, 4);
    const ridgeCrag = this.detailNoise.fbm(sx * 0.045, sz * 0.045, 3);
    const mountainHeight = 36 + Math.pow(ridgeMain, 1.25) * 25.5 + ridgeCrag * 3.8;

    const blendedHeight =
      raw.sand * sandHeight + raw.oak * oakHeight + raw.mountain * mountainHeight;

    const height = clamp(Math.round(blendedHeight), 4, WORLD_HEIGHT - 2);

    let biome: BiomeId = BiomeId.Oak;
    if (raw.mountain >= raw.oak && raw.mountain >= raw.sand) {
      biome = BiomeId.Mountains;
    } else if (raw.sand >= raw.oak) {
      biome = BiomeId.Sand;
    }

    let soilDepth = 4;
    if (biome === BiomeId.Mountains) {
      soilDepth = height >= 47 ? 0 : height >= 40 ? 1 : 2;
    } else if (biome === BiomeId.Sand) {
      soilDepth = 4;
    } else {
      soilDepth = height >= 42 ? 2 : 4;
    }

    return {
      height,
      biome,
      sandWeight: raw.sand,
      oakWeight: raw.oak,
      mountainWeight: raw.mountain,
      soilDepth,
    };
  }

  getBiomeAt(worldX: number, worldZ: number): BiomeId {
    return this.sampleColumn(Math.floor(worldX), Math.floor(worldZ)).biome;
  }

  private getCellTreeCoords(cellX: number, cellZ: number): { wx: number; wz: number } {
    const wx = cellX * 7 + 1 + Math.floor(hash2D(cellX, cellZ, this.seed + 3019) * 5);
    const wz = cellZ * 7 + 1 + Math.floor(hash2D(cellX, cellZ, this.seed + 3041) * 5);
    return { wx, wz };
  }

  private getRawTreeAtCell(cellX: number, cellZ: number): {
    wx: number;
    wz: number;
    baseY: number;
    trunkHeight: number;
    canopyStyle: number;
    priority: number;
  } | null {
    const spawnChance = hash2D(cellX, cellZ, this.seed + 3001);
    if (spawnChance > 0.72) return null;

    const { wx, wz } = this.getCellTreeCoords(cellX, cellZ);
    if (wx * wx + wz * wz < 25) return null;

    const col = this.sampleColumn(wx, wz);
    if (col.biome !== BiomeId.Oak || col.soilDepth < 2) return null;
    if (col.height < 12 || col.height > WORLD_HEIGHT - 10) return null;

    const hN = this.sampleColumn(wx, wz - 1).height;
    const hS = this.sampleColumn(wx, wz + 1).height;
    const hE = this.sampleColumn(wx + 1, wz).height;
    const hW = this.sampleColumn(wx - 1, wz).height;
    if (
      Math.abs(hN - col.height) > 2 ||
      Math.abs(hS - col.height) > 2 ||
      Math.abs(hE - col.height) > 2 ||
      Math.abs(hW - col.height) > 2
    ) {
      return null;
    }

    const trunkHeight = 4 + Math.floor(hash2D(wx, wz, this.seed + 3067) * 3);
    const canopyStyle = Math.floor(hash2D(wx, wz, this.seed + 3089) * 4);
    const priority = hash2D(cellX, cellZ, this.seed + 3109);
    return { wx, wz, baseY: col.height + 1, trunkHeight, canopyStyle, priority };
  }

  private getTreeAtColumn(wx: number, wz: number): { baseY: number; trunkHeight: number; canopyStyle: number } | null {
    const cellX = Math.floor(wx / 7);
    const cellZ = Math.floor(wz / 7);
    const target = this.getCellTreeCoords(cellX, cellZ);
    if (wx !== target.wx || wz !== target.wz) return null;

    const self = this.getRawTreeAtCell(cellX, cellZ);
    if (!self) return null;

    // Each canopy extends +-2 blocks, so require Chebyshev distance >= 6
    // to guarantee at least a 1-block air gap (no touching or clustered leaves).
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        const other = this.getRawTreeAtCell(cellX + dx, cellZ + dz);
        if (!other) continue;
        if (Math.abs(other.wx - self.wx) < 6 && Math.abs(other.wz - self.wz) < 6) {
          const otherWins =
            other.priority < self.priority ||
            (other.priority === self.priority &&
              (other.wx < self.wx || (other.wx === self.wx && other.wz < self.wz)));
          if (otherWins) return null;
        }
      }
    }

    return { baseY: self.baseY, trunkHeight: self.trunkHeight, canopyStyle: self.canopyStyle };
  }

  private placeBlockIfInChunk(
    voxels: Uint8Array,
    baseX: number,
    baseZ: number,
    wx: number,
    y: number,
    wz: number,
    blockId: BlockId,
    onlyIfAir: boolean,
  ): void {
    if (y < 0 || y >= WORLD_HEIGHT) return;
    const lx = wx - baseX;
    const lz = wz - baseZ;
    if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) return;
    const idx = voxelIndex(lx, y, lz);
    if (onlyIfAir && voxels[idx] !== BlockId.Air) return;
    voxels[idx] = blockId;
  }

  generateChunkVoxels(cx: number, cz: number): {
    voxels: Uint8Array;
    biomes: Uint8Array;
    heights: Uint8Array;
  } {
    const voxels = new Uint8Array(CHUNK_VOLUME);
    const biomes = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);
    const heights = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);

    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    // 1. Base terrain strata:
    //    - Sand biome: 4 blocks of real Sand over Stone
    //    - Oak biome: 1 block of Grass over 3 blocks of real Dirt over Stone
    //    - Mountains: exposed Stone peaks, Stony Grass cap over Dirt ledges on mid-slopes
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const col = this.sampleColumn(wx, wz);
        const colIdx = lz * CHUNK_SIZE + lx;
        biomes[colIdx] = col.biome;
        heights[colIdx] = col.height;

        const stoneTop = Math.max(0, col.height - col.soilDepth);
        const columnOffset = colIdx * WORLD_HEIGHT;

        for (let y = 0; y <= col.height; y++) {
          if (y === 0 || y <= stoneTop) {
            voxels[columnOffset + y] = BlockId.Stone;
          } else if (col.biome === BiomeId.Sand) {
            voxels[columnOffset + y] = BlockId.Sand;
          } else if (col.biome === BiomeId.Mountains) {
            voxels[columnOffset + y] = y === col.height ? BlockId.StonyGrass : BlockId.Dirt;
          } else {
            voxels[columnOffset + y] = y === col.height ? BlockId.Grass : BlockId.Dirt;
          }
        }
      }
    }

    // 2. Deterministic Oak trees bridging chunk borders cleanly
    for (let wz = baseZ - 2; wz < baseZ + CHUNK_SIZE + 2; wz++) {
      for (let wx = baseX - 2; wx < baseX + CHUNK_SIZE + 2; wx++) {
        const tree = this.getTreeAtColumn(wx, wz);
        if (!tree) continue;

        const { baseY, trunkHeight, canopyStyle } = tree;
        const topY = baseY + trunkHeight;

        for (let dy = -2; dy <= -1; dy++) {
          const ly = topY + dy;
          for (let dz = -2; dz <= 2; dz++) {
            for (let dx = -2; dx <= 2; dx++) {
              if (Math.abs(dx) === 2 && Math.abs(dz) === 2) {
                const cornerHash = hash2D(wx + dx, wz + dz, this.seed + dy * 13 + canopyStyle);
                if (dy === -1 || cornerHash > 0.42) continue;
              }
              this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, ly, wz + dz, BlockId.Leaves, true);
            }
          }
        }

        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, topY, wz + dz, BlockId.Leaves, true);
          }
        }

        const crownY = topY + 1;
        this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, crownY, wz, BlockId.Leaves, true);
        this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + 1, crownY, wz, BlockId.Leaves, true);
        this.placeBlockIfInChunk(voxels, baseX, baseZ, wx - 1, crownY, wz, BlockId.Leaves, true);
        this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, crownY, wz + 1, BlockId.Leaves, true);
        this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, crownY, wz - 1, BlockId.Leaves, true);

        for (let y = baseY; y < topY; y++) {
          this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, y, wz, BlockId.Log, false);
        }
      }
    }

    return { voxels, biomes, heights };
  }

  findSpawnPosition(): { x: number; y: number; z: number; yaw: number } {
    const col = this.sampleColumn(0, 0);
    let bestDirX = 0;
    let bestDirZ = -1;
    let maxPeak = -1;
    for (let a = 0; a < 16; a++) {
      const angle = (a / 16) * Math.PI * 2;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      const h = this.sampleColumn(Math.round(dx * 54), Math.round(dz * 54)).height;
      if (h > maxPeak) {
        maxPeak = h;
        bestDirX = dx;
        bestDirZ = dz;
      }
    }
    const yaw = Math.atan2(-bestDirX, -bestDirZ);
    return {
      x: 0.5,
      y: col.height + 1.05,
      z: 0.5,
      yaw,
    };
  }
}

export function voxelIndex(lx: number, y: number, lz: number): number {
  return (lz * CHUNK_SIZE + lx) * WORLD_HEIGHT + y;
}
