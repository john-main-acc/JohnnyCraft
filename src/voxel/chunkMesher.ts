import * as THREE from 'three';
import {
  ATLAS_COLS,
  ATLAS_ROWS,
  BiomeId,
  BlockId,
  CHUNK_SIZE,
  isBlockOpaque,
  isSlabBlock,
  isStairBlock,
  TileIndex,
  WORLD_HEIGHT,
} from './constants';

interface FaceDef {
  dir: [number, number, number];
  shade: number;
  corners: Array<{
    pos: [number, number, number];
    uv: [number, number];
  }>;
  uAxis: [number, number, number];
  vAxis: [number, number, number];
  uvSigns: Array<[number, number]>;
}

const FACES: FaceDef[] = [
  {
    // +Y Top
    dir: [0, 1, 0],
    shade: 1.0,
    corners: [
      { pos: [0, 1, 1], uv: [0, 0] },
      { pos: [1, 1, 1], uv: [1, 0] },
      { pos: [1, 1, 0], uv: [1, 1] },
      { pos: [0, 1, 0], uv: [0, 1] },
    ],
    uAxis: [1, 0, 0],
    vAxis: [0, 0, 1],
    uvSigns: [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1],
    ],
  },
  {
    // -Y Bottom
    dir: [0, -1, 0],
    shade: 0.56,
    corners: [
      { pos: [0, 0, 0], uv: [0, 0] },
      { pos: [1, 0, 0], uv: [1, 0] },
      { pos: [1, 0, 1], uv: [1, 1] },
      { pos: [0, 0, 1], uv: [0, 1] },
    ],
    uAxis: [1, 0, 0],
    vAxis: [0, 0, 1],
    uvSigns: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  },
  {
    // +Z South
    dir: [0, 0, 1],
    shade: 0.87,
    corners: [
      { pos: [0, 0, 1], uv: [0, 0] },
      { pos: [1, 0, 1], uv: [1, 0] },
      { pos: [1, 1, 1], uv: [1, 1] },
      { pos: [0, 1, 1], uv: [0, 1] },
    ],
    uAxis: [1, 0, 0],
    vAxis: [0, 1, 0],
    uvSigns: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  },
  {
    // -Z North
    dir: [0, 0, -1],
    shade: 0.84,
    corners: [
      { pos: [1, 0, 0], uv: [0, 0] },
      { pos: [0, 0, 0], uv: [1, 0] },
      { pos: [0, 1, 0], uv: [1, 1] },
      { pos: [1, 1, 0], uv: [0, 1] },
    ],
    uAxis: [1, 0, 0],
    vAxis: [0, 1, 0],
    uvSigns: [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ],
  },
  {
    // +X East
    dir: [1, 0, 0],
    shade: 0.78,
    corners: [
      { pos: [1, 0, 1], uv: [0, 0] },
      { pos: [1, 0, 0], uv: [1, 0] },
      { pos: [1, 1, 0], uv: [1, 1] },
      { pos: [1, 1, 1], uv: [0, 1] },
    ],
    uAxis: [0, 0, 1],
    vAxis: [0, 1, 0],
    uvSigns: [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ],
  },
  {
    // -X West
    dir: [-1, 0, 0],
    shade: 0.74,
    corners: [
      { pos: [0, 0, 0], uv: [0, 0] },
      { pos: [0, 0, 1], uv: [1, 0] },
      { pos: [0, 1, 1], uv: [1, 1] },
      { pos: [0, 1, 0], uv: [0, 1] },
    ],
    uAxis: [0, 0, 1],
    vAxis: [0, 1, 0],
    uvSigns: [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  },
];

const AO_LEVELS = [0.46, 0.66, 0.84, 1.0];
const UV_INSET = 0.004;

function computeAO(side1: number, side2: number, corner: number): number {
  if (side1 && side2) return 0;
  return 3 - (side1 + side2 + corner);
}

export function getTileForFace(
  blockId: BlockId,
  _biome: BiomeId,
  faceIndex: number,
  isTopExposed: boolean,
): TileIndex {
  switch (blockId) {
    case BlockId.Stone:
      return TileIndex.Stone;
    case BlockId.Dirt:
      return TileIndex.DirtBottom;
    case BlockId.Sand:
      return faceIndex === 0 || faceIndex === 1 ? TileIndex.SandTop : TileIndex.SandSide;
    case BlockId.StonyGrass:
      if (faceIndex === 0) return TileIndex.StonyGrassTop;
      if (faceIndex === 1) return TileIndex.DirtBottom;
      return isTopExposed ? TileIndex.StonyGrassSide : TileIndex.DirtBottom;
    case BlockId.Log:
      return faceIndex === 0 || faceIndex === 1 ? TileIndex.LogTop : TileIndex.LogSide;
    case BlockId.Wood:
    case BlockId.OakSlab:
    case BlockId.OakStairs:
      return TileIndex.WoodPlanks;
    case BlockId.StoneSlab:
    case BlockId.StoneStairs:
      return TileIndex.Stone;
    case BlockId.Leaves:
      return TileIndex.Leaves;
    case BlockId.CraftingTable:
      if (faceIndex === 0) return TileIndex.CraftingTableTop;
      if (faceIndex === 1) return TileIndex.WoodPlanks;
      if (faceIndex === 2 || faceIndex === 3) return TileIndex.CraftingTableFront;
      return TileIndex.CraftingTableSide;
    case BlockId.Sign:
      return TileIndex.SignWood;
    case BlockId.Grass:
    default:
      if (faceIndex === 0) return TileIndex.GrassTop;
      if (faceIndex === 1) return TileIndex.DirtBottom;
      return isTopExposed ? TileIndex.GrassSide : TileIndex.DirtBottom;
  }
}

function pushSubBox(
  positions: number[],
  normals: number[],
  uvs: number[],
  colors: number[],
  indices: number[],
  vertCountRef: { value: number },
  ox: number,
  oy: number,
  oz: number,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  tile: TileIndex,
  tint = 1.0,
  scale = 1.0,
): void {
  const col = tile % ATLAS_COLS;
  const row = Math.floor(tile / ATLAS_COLS);
  const invCols = 1 / ATLAS_COLS;
  const invRows = 1 / ATLAS_ROWS;
  const tileU0 = col * invCols + UV_INSET;
  const tileU1 = (col + 1) * invCols - UV_INSET;
  const tileV0 = 1 - (row + 1) * invRows + UV_INSET;
  const tileV1 = 1 - row * invRows - UV_INSET;
  const du = tileU1 - tileU0;
  const dv = tileV1 - tileV0;

  for (let f = 0; f < 6; f++) {
    const face = FACES[f];
    const light = face.shade * tint;
    for (let c = 0; c < 4; c++) {
      const corner = face.corners[c];
      const cx = corner.pos[0] === 0 ? x0 : x1;
      const cy = corner.pos[1] === 0 ? y0 : y1;
      const cz = corner.pos[2] === 0 ? z0 : z1;
      positions.push(ox + cx * scale, oy + cy * scale, oz + cz * scale);
      normals.push(face.dir[0], face.dir[1], face.dir[2]);

      let fu = cx;
      let fv = cy;
      if (f === 0 || f === 1) {
        fu = cx;
        fv = cz;
      } else if (f === 2) {
        fu = cx;
        fv = cy;
      } else if (f === 3) {
        fu = 1 - cx;
        fv = cy;
      } else if (f === 4) {
        fu = 1 - cz;
        fv = cy;
      } else {
        fu = cz;
        fv = cy;
      }
      uvs.push(tileU0 + fu * du, tileV0 + fv * dv);
      colors.push(light, light, light);
    }
    const vc = vertCountRef.value;
    indices.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
    vertCountRef.value += 4;
  }
}

export function buildItemBlockGeometry(blockId: BlockId, size = 0.28): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const invCols = 1 / ATLAS_COLS;
  const invRows = 1 / ATLAS_ROWS;
  const half = size * 0.5;
  const vertCountRef = { value: 0 };

  if (isSlabBlock(blockId)) {
    const tile = getTileForFace(blockId, BiomeId.Oak, 0, true);
    pushSubBox(
      positions,
      normals,
      uvs,
      colors,
      indices,
      vertCountRef,
      -half,
      -half * 0.5,
      -half,
      0,
      0,
      0,
      1,
      0.5,
      1,
      tile,
      1.0,
      size,
    );
  } else if (isStairBlock(blockId)) {
    const tile = getTileForFace(blockId, BiomeId.Oak, 0, true);
    pushSubBox(
      positions,
      normals,
      uvs,
      colors,
      indices,
      vertCountRef,
      -half,
      -half,
      -half,
      0,
      0,
      0,
      1,
      0.5,
      1,
      tile,
      1.0,
      size,
    );
    pushSubBox(
      positions,
      normals,
      uvs,
      colors,
      indices,
      vertCountRef,
      -half,
      -half,
      -half,
      0,
      0.5,
      0,
      1,
      1,
      0.5,
      tile,
      1.0,
      size,
    );
  } else {
    let vertexCount = 0;
    for (let f = 0; f < 6; f++) {
      const face = FACES[f];
      const tile = getTileForFace(blockId, BiomeId.Oak, f, true);
      const col = tile % ATLAS_COLS;
      const row = Math.floor(tile / ATLAS_COLS);
      const uMin = col * invCols + UV_INSET;
      const uMax = (col + 1) * invCols - UV_INSET;
      const vMin = 1 - (row + 1) * invRows + UV_INSET;
      const vMax = 1 - row * invRows - UV_INSET;
      const s = face.shade;

      for (let c = 0; c < 4; c++) {
        const corner = face.corners[c];
        positions.push(
          corner.pos[0] * size - half,
          corner.pos[1] * size - half,
          corner.pos[2] * size - half,
        );
        normals.push(face.dir[0], face.dir[1], face.dir[2]);
        uvs.push(corner.uv[0] === 0 ? uMin : uMax, corner.uv[1] === 0 ? vMin : vMax);
        colors.push(s, s, s);
      }

      indices.push(
        vertexCount,
        vertexCount + 1,
        vertexCount + 2,
        vertexCount,
        vertexCount + 2,
        vertexCount + 3,
      );
      vertexCount += 4;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

export type VoxelGetter = (wx: number, y: number, wz: number) => BlockId;
export type MetaGetter = (wx: number, y: number, wz: number) => number;

/**
 * Pure orientation-based slab bounds [x0, y0, z0, x1, y1, z1]:
 * 0 = Bottom horizontal (looking down)
 * 1 = Top horizontal (looking up)
 * 2 = Vertical +Z (looking +Z)
 * 3 = Vertical -Z (looking -Z)
 * 4 = Vertical +X (looking +X)
 * 5 = Vertical -X (looking -X)
 */
export function getSlabBounds(meta: number): [number, number, number, number, number, number] {
  switch (meta) {
    case 1:
      return [0, 0.5, 0, 1, 1, 1];
    case 2:
      return [0, 0, 0.5, 1, 1, 1];
    case 3:
      return [0, 0, 0, 1, 1, 0.5];
    case 4:
      return [0.5, 0, 0, 1, 1, 1];
    case 5:
      return [0, 0, 0, 0.5, 1, 1];
    case 0:
    default:
      return [0, 0, 0, 1, 0.5, 1];
  }
}

export function buildChunkGeometry(
  cx: number,
  cz: number,
  voxels: Uint8Array,
  biomes: Uint8Array,
  getWorldVoxel: VoxelGetter,
  getBlockMeta?: MetaGetter,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const baseX = cx * CHUNK_SIZE;
  const baseZ = cz * CHUNK_SIZE;

  const isSolid = (wx: number, y: number, wz: number): number => {
    if (y < 0 || y >= WORLD_HEIGHT) return 0;
    const lx = wx - baseX;
    const lz = wz - baseZ;
    if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE) {
      return isBlockOpaque(voxels[(lz * CHUNK_SIZE + lx) * WORLD_HEIGHT + y] as BlockId) ? 1 : 0;
    }
    return isBlockOpaque(getWorldVoxel(wx, y, wz)) ? 1 : 0;
  };

  let vertCount = 0;

  for (let lz = 0; lz < CHUNK_SIZE; lz++) {
    const wz = baseZ + lz;
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const wx = baseX + lx;
      const colIdx = lz * CHUNK_SIZE + lx;
      const biome = biomes[colIdx] as BiomeId;
      const colOffset = colIdx * WORLD_HEIGHT;

      for (let y = 0; y < WORLD_HEIGHT; y++) {
        const blockId = voxels[colOffset + y] as BlockId;
        if (blockId === BlockId.Air || blockId === BlockId.Sign) continue;

        if (isSlabBlock(blockId)) {
          const tile = blockId === BlockId.OakSlab ? TileIndex.WoodPlanks : TileIndex.Stone;
          const meta = getBlockMeta ? getBlockMeta(wx, y, wz) : 0;
          const [x0, y0, z0, x1, y1, z1] = getSlabBounds(meta);
          const vertCountRef = { value: vertCount };
          pushSubBox(
            positions,
            normals,
            uvs,
            colors,
            indices,
            vertCountRef,
            lx,
            y,
            lz,
            x0,
            y0,
            z0,
            x1,
            y1,
            z1,
            tile,
            0.96,
          );
          vertCount = vertCountRef.value;
          continue;
        }

        if (isStairBlock(blockId)) {
          const tile = blockId === BlockId.OakStairs ? TileIndex.WoodPlanks : TileIndex.Stone;
          const facing = getBlockMeta ? getBlockMeta(wx, y, wz) : 0;
          const vertCountRef = { value: vertCount };
          // Bottom full slab
          pushSubBox(
            positions,
            normals,
            uvs,
            colors,
            indices,
            vertCountRef,
            lx,
            y,
            lz,
            0,
            0,
            0,
            1,
            0.5,
            1,
            tile,
            0.95,
          );
          // Upper back step oriented away from player look direction:
          // 0 = high at +Z, 1 = high at -Z, 2 = high at +X, 3 = high at -X
          let x0 = 0;
          let z0 = 0;
          let x1 = 1;
          let z1 = 1;
          if (facing === 0) z0 = 0.5;
          else if (facing === 1) z1 = 0.5;
          else if (facing === 2) x0 = 0.5;
          else x1 = 0.5;

          pushSubBox(
            positions,
            normals,
            uvs,
            colors,
            indices,
            vertCountRef,
            lx,
            y,
            lz,
            x0,
            0.5,
            z0,
            x1,
            1,
            z1,
            tile,
            1.0,
          );
          vertCount = vertCountRef.value;
          continue;
        }

        const isTopExposed =
          y >= WORLD_HEIGHT - 1 || !isBlockOpaque(voxels[colOffset + y + 1] as BlockId);

        const heightTint =
          blockId === BlockId.Stone
            ? 0.9 + Math.min(0.16, Math.max(0, (y - 16) / 48) * 0.16)
            : blockId === BlockId.Leaves
              ? 0.94
              : 1.0;

        for (let f = 0; f < 6; f++) {
          const face = FACES[f];
          const nx = wx + face.dir[0];
          const ny = y + face.dir[1];
          const nz = wz + face.dir[2];

          if (ny >= 0 && ny < WORLD_HEIGHT && isSolid(nx, ny, nz)) {
            continue;
          }

          const tile = getTileForFace(blockId, biome, f, isTopExposed);
          const col = tile % ATLAS_COLS;
          const row = Math.floor(tile / ATLAS_COLS);
          const u0 = col / ATLAS_COLS + UV_INSET;
          const u1 = (col + 1) / ATLAS_COLS - UV_INSET;
          const v1 = 1 - row / ATLAS_ROWS - UV_INSET;
          const v0 = 1 - (row + 1) / ATLAS_ROWS + UV_INSET;

          const aoVals: [number, number, number, number] = [3, 3, 3, 3];
          const ux = face.uAxis[0];
          const uy = face.uAxis[1];
          const uz = face.uAxis[2];
          const vx = face.vAxis[0];
          const vy = face.vAxis[1];
          const vz = face.vAxis[2];

          for (let c = 0; c < 4; c++) {
            const corner = face.corners[c];
            positions.push(lx + corner.pos[0], y + corner.pos[1], lz + corner.pos[2]);
            normals.push(face.dir[0], face.dir[1], face.dir[2]);

            const u = corner.uv[0] === 0 ? u0 : u1;
            const v = corner.uv[1] === 0 ? v0 : v1;
            uvs.push(u, v);

            const [su, sv] = face.uvSigns[c];
            const s1 = isSolid(nx + ux * su, ny + uy * su, nz + uz * su);
            const s2 = isSolid(nx + vx * sv, ny + vy * sv, nz + vz * sv);
            const cn = isSolid(
              nx + ux * su + vx * sv,
              ny + uy * su + vy * sv,
              nz + uz * su + vz * sv,
            );
            const ao = computeAO(s1, s2, cn);
            aoVals[c] = ao;

            const light = face.shade * AO_LEVELS[ao] * heightTint;
            const warmShift = blockId === BlockId.Stone && y > 48 ? 1.03 : 1.0;
            colors.push(
              Math.min(1, light * warmShift),
              Math.min(1, light * (warmShift > 1 ? 1.01 : 1.0)),
              Math.min(1, light),
            );
          }

          if (aoVals[0] + aoVals[2] > aoVals[1] + aoVals[3]) {
            indices.push(
              vertCount,
              vertCount + 1,
              vertCount + 2,
              vertCount,
              vertCount + 2,
              vertCount + 3,
            );
          } else {
            indices.push(
              vertCount + 1,
              vertCount + 2,
              vertCount + 3,
              vertCount + 1,
              vertCount + 3,
              vertCount,
            );
          }

          vertCount += 4;
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}
