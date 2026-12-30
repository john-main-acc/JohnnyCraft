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

export interface LoneHouseSpec {
  id: string;
  wx: number;
  baseY: number; // Interior floor level (blocks sit at baseY, plank floor at baseY - 1)
  wz: number;
  chestX: number;
  chestY: number;
  chestZ: number;
  furnaceX: number;
  furnaceY: number;
  furnaceZ: number;
  bedX: number;
  bedY: number;
  bedZ: number;
  bedHeadX: number;
  bedHeadZ: number;
  doorX: number;
  doorY: number;
  doorZ: number;
}

const HOUSE_REGION_SIZE = 64;

export class WorldGenerator {
  readonly seed: number;
  private readonly biomeNoise: SeededNoise2D;
  private readonly mountainMaskNoise: SeededNoise2D;
  private readonly detailNoise: SeededNoise2D;
  private readonly ridgeNoise: SeededNoise2D;
  private readonly duneNoise: SeededNoise2D;

  private readonly offsetX: number;
  private readonly offsetZ: number;
  private readonly starterHouse: LoneHouseSpec | null;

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
    this.starterHouse = this.findStarterHouse();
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

  private makeHouseSpec(wx: number, baseY: number, wz: number): LoneHouseSpec {
    return {
      id: `house_${wx}_${wz}`,
      wx,
      baseY,
      wz,
      chestX: wx + 1,
      chestY: baseY,
      chestZ: wz + 1,
      furnaceX: wx + 1,
      furnaceY: baseY,
      furnaceZ: wz,
      bedX: wx - 1,
      bedY: baseY,
      bedZ: wz,
      bedHeadX: wx - 1,
      bedHeadZ: wz - 1,
      doorX: wx,
      doorY: baseY,
      doorZ: wz + 2,
    };
  }

  private isFlatEnoughForHouse(wx: number, wz: number, allowAnyBiome = false): number | null {
    const center = this.sampleColumn(wx, wz);
    if (!allowAnyBiome && center.biome === BiomeId.Sand) return null;
    if (center.height < 14 || center.height > WORLD_HEIGHT - 12) return null;
    let minH = center.height;
    let maxH = center.height;
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const h = this.sampleColumn(wx + dx, wz + dz).height;
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
    if (maxH - minH > (allowAnyBiome ? 4 : 3)) return null;
    return center.height + 1;
  }

  private findStarterHouse(): LoneHouseSpec | null {
    let best: { wx: number; wz: number; baseY: number; score: number } | null = null;
    for (let wz = -34; wz <= 34; wz += 4) {
      for (let wx = -34; wx <= 34; wx += 4) {
        const dist = Math.hypot(wx, wz);
        if (dist < 16 || dist > 38) continue;
        const baseY = this.isFlatEnoughForHouse(wx, wz, false);
        if (baseY === null) continue;
        const col = this.sampleColumn(wx, wz);
        const score = (col.biome === BiomeId.Oak ? 10 : 4) - Math.abs(dist - 24) * 0.2;
        if (!best || score > best.score) {
          best = { wx, wz, baseY, score };
        }
      }
    }
    if (!best) {
      for (let r = 18; r <= 34; r += 4) {
        const baseY = this.isFlatEnoughForHouse(r, 0, true);
        if (baseY !== null) {
          return this.makeHouseSpec(r, baseY, 0);
        }
      }
      const fallbackH = this.sampleColumn(20, 0).height + 1;
      return this.makeHouseSpec(20, clamp(fallbackH, 14, WORLD_HEIGHT - 10), 0);
    }
    return this.makeHouseSpec(best.wx, best.baseY, best.wz);
  }

  private getHouseAtRegion(rx: number, rz: number): LoneHouseSpec | null {
    // Skip starter region so we don't crowd the guaranteed starter house
    if (Math.abs(rx) === 0 && Math.abs(rz) === 0) return null;
    const roll = hash2D(rx * 13 + 7, rz * 17 - 3, this.seed + 5519);
    if (roll > 0.58) return null;
    const wx = rx * HOUSE_REGION_SIZE + 12 + Math.floor(hash2D(rx, rz, this.seed + 5623) * (HOUSE_REGION_SIZE - 24));
    const wz = rz * HOUSE_REGION_SIZE + 12 + Math.floor(hash2D(rx, rz, this.seed + 5651) * (HOUSE_REGION_SIZE - 24));
    if (this.starterHouse && Math.hypot(wx - this.starterHouse.wx, wz - this.starterHouse.wz) < 38) {
      return null;
    }
    const baseY = this.isFlatEnoughForHouse(wx, wz, false);
    if (baseY === null) return null;
    return this.makeHouseSpec(wx, baseY, wz);
  }

  public getHousesOverlappingBox(minX: number, minZ: number, maxX: number, maxZ: number): LoneHouseSpec[] {
    const out: LoneHouseSpec[] = [];
    if (
      this.starterHouse &&
      this.starterHouse.wx >= minX &&
      this.starterHouse.wx <= maxX &&
      this.starterHouse.wz >= minZ &&
      this.starterHouse.wz <= maxZ
    ) {
      out.push(this.starterHouse);
    }
    const rMinX = Math.floor(minX / HOUSE_REGION_SIZE);
    const rMaxX = Math.floor(maxX / HOUSE_REGION_SIZE);
    const rMinZ = Math.floor(minZ / HOUSE_REGION_SIZE);
    const rMaxZ = Math.floor(maxZ / HOUSE_REGION_SIZE);
    for (let rz = rMinZ; rz <= rMaxZ; rz++) {
      for (let rx = rMinX; rx <= rMaxX; rx++) {
        const h = this.getHouseAtRegion(rx, rz);
        if (h && h.wx >= minX && h.wx <= maxX && h.wz >= minZ && h.wz <= maxZ) {
          out.push(h);
        }
      }
    }
    return out;
  }

  public getLoneHousesInChunk(cx: number, cz: number): LoneHouseSpec[] {
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    return this.getHousesOverlappingBox(baseX, baseZ, baseX + CHUNK_SIZE - 1, baseZ + CHUNK_SIZE - 1);
  }

  public getStarterHouse(): LoneHouseSpec | null {
    return this.starterHouse;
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

    // Keep trees well clear of lone house footprints
    const nearHouses = this.getHousesOverlappingBox(wx - 7, wz - 7, wx + 7, wz + 7);
    for (const house of nearHouses) {
      if (Math.abs(wx - house.wx) <= 6 && Math.abs(wz - house.wz) <= 6) {
        return null;
      }
    }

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

        const clayPatchSeed = hash2D(Math.floor(wx / 5), Math.floor(wz / 5), this.seed + 9157);
        const hasClayPatch =
          (col.biome === BiomeId.Sand || col.height <= 31) &&
          col.height >= 14 &&
          clayPatchSeed < 0.14 &&
          hash2D(wx * 3 + 5, wz * 3 - 7, this.seed + 9203) < 0.72;

        for (let y = 0; y <= col.height; y++) {
          if (y === 0 || y <= stoneTop) {
            let oreBlock = BlockId.Stone;
            if (y >= 4 && y < col.height) {
              // Deterministic small coal ore veins (2x2x2 tight clusters, ~3.7% per stone block)
              const cvx = Math.floor(wx / 2);
              const cvy = Math.floor(y / 2);
              const cvz = Math.floor(wz / 2);
              const coalSeed = hash2D(cvx * 37 + cvy * 19, cvz * 23 - cvy * 11, this.seed + 8111);
              if (coalSeed < 0.103) {
                const sub = hash2D(wx * 13 + y * 5, wz * 7 - y * 3, this.seed + 8291);
                if (sub < 0.42) oreBlock = BlockId.CoalOre;
              }
              // Deterministic small iron ore veins (2x2x2 tight clusters, y=4..48)
              if (oreBlock === BlockId.Stone && y <= 48) {
                const vx = Math.floor(wx / 2);
                const vy = Math.floor(y / 2);
                const vz = Math.floor(wz / 2);
                const veinSeed = hash2D(vx * 31 + vy * 17, vz * 29 - vy * 13, this.seed + 7123);
                const oreBias = col.biome === BiomeId.Mountains ? 0.044 : 0.032;
                if (veinSeed < oreBias) {
                  const sub = hash2D(wx * 7 + y * 3, wz * 11 - y * 5, this.seed + 7297);
                  if (sub < 0.36) oreBlock = BlockId.IronOre;
                }
              }
            }
            voxels[columnOffset + y] = oreBlock;
          } else if (hasClayPatch && y >= col.height - 1) {
            voxels[columnOffset + y] = BlockId.Clay;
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

    // 3. Deterministic Lone Houses (5x5 outer, 3x3 interior with bed, crafting table, furnace & chest)
    const nearbyHouses = this.getHousesOverlappingBox(
      baseX - 5,
      baseZ - 5,
      baseX + CHUNK_SIZE + 5,
      baseZ + CHUNK_SIZE + 5,
    );
    for (const h of nearbyHouses) {
      const { wx, baseY, wz } = h;

      // Foundation support down to natural terrain so the house never floats
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const tx = wx + dx;
          const tz = wz + dz;
          const colH = this.sampleColumn(tx, tz).height;
          for (let y = Math.min(colH, baseY - 2); y <= baseY - 2; y++) {
            this.placeBlockIfInChunk(voxels, baseX, baseZ, tx, y, tz, BlockId.Dirt, false);
          }
          // Floor (oak planks everywhere under walls & 3x3 interior)
          this.placeBlockIfInChunk(voxels, baseX, baseZ, tx, baseY - 1, tz, BlockId.Wood, false);
        }
      }
      // Small front doorstep
      const stepH = this.sampleColumn(wx, wz + 3).height;
      for (let y = Math.min(stepH, baseY - 2); y <= baseY - 2; y++) {
        this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, y, wz + 3, BlockId.Dirt, false);
      }
      this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, baseY - 1, wz + 3, BlockId.OakSlab, false);
      this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, baseY, wz + 3, BlockId.Air, false);
      this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, baseY + 1, wz + 3, BlockId.Air, false);
      this.placeBlockIfInChunk(voxels, baseX, baseZ, wx, baseY + 2, wz + 3, BlockId.Air, false);

      // Clear interior volume (3x3x3 air clearance)
      for (let y = baseY; y <= baseY + 2; y++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, y, wz + dz, BlockId.Air, false);
          }
        }
      }

      // Perimeter walls (log corner pillars, oak plank walls, small window openings at eye level)
      for (let y = baseY; y <= baseY + 2; y++) {
        for (let dz = -2; dz <= 2; dz++) {
          for (let dx = -2; dx <= 2; dx++) {
            const onWall = Math.abs(dx) === 2 || Math.abs(dz) === 2;
            if (!onWall) continue;
            const isCorner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
            if (isCorner) {
              this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, y, wz + dz, BlockId.Log, false);
            } else if (dx === 0 && dz === 2 && y <= baseY + 1) {
              // Doorway on south (+Z) wall
              continue;
            } else if (y === baseY + 1 && ((dx === 0 && dz === -2) || (dz === 0 && Math.abs(dx) === 2))) {
              // Open window panes on north, east, west walls
              this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, y, wz + dz, BlockId.Air, false);
            } else {
              this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, y, wz + dz, BlockId.Wood, false);
            }
          }
        }
      }

      // Gabled pitched oak roof with 1-block side overhang
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          const adx = Math.abs(dx);
          if (adx === 3) {
            this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, baseY + 3, wz + dz, BlockId.OakSlab, false);
          } else if (adx === 2) {
            this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, baseY + 3, wz + dz, BlockId.Wood, false);
          } else if (adx === 1) {
            this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, baseY + 4, wz + dz, BlockId.Wood, false);
            // Fill gable end triangle on north/south wall
            if (Math.abs(dz) === 2) {
              this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, baseY + 3, wz + dz, BlockId.Wood, false);
            }
          } else {
            this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, baseY + 5, wz + dz, BlockId.Log, false);
            if (Math.abs(dz) === 2) {
              this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, baseY + 3, wz + dz, BlockId.Wood, false);
              this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + dx, baseY + 4, wz + dz, BlockId.Wood, false);
            }
          }
        }
      }

      // Oak Door at south entrance
      this.placeBlockIfInChunk(voxels, baseX, baseZ, h.doorX, h.doorY, h.doorZ, BlockId.OakDoor, false);
      this.placeBlockIfInChunk(voxels, baseX, baseZ, h.doorX, h.doorY + 1, h.doorZ, BlockId.OakDoorTop, false);

      // Required interior furnishings inside the 3x3 room: Bed, Crafting Table, Furnace, Chest
      this.placeBlockIfInChunk(voxels, baseX, baseZ, h.bedX, h.bedY, h.bedZ, BlockId.Bed, false);
      this.placeBlockIfInChunk(voxels, baseX, baseZ, h.bedHeadX, h.bedY, h.bedHeadZ, BlockId.BedHead, false);
      this.placeBlockIfInChunk(voxels, baseX, baseZ, wx + 1, baseY, wz - 1, BlockId.CraftingTable, false);
      this.placeBlockIfInChunk(voxels, baseX, baseZ, h.furnaceX, h.furnaceY, h.furnaceZ, BlockId.Furnace, false);
      this.placeBlockIfInChunk(voxels, baseX, baseZ, h.chestX, h.chestY, h.chestZ, BlockId.Chest, false);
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
