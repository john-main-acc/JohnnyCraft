import * as THREE from 'three';

export interface PlacedSignData {
  wx: number;
  wy: number;
  wz: number;
  key: string;
  lines: [string, string, string, string];
  yaw: number;
  wallMounted: boolean;
  group: THREE.Group;
  textTexture: THREE.CanvasTexture;
}

const SIGN_CANVAS_W = 256;
const SIGN_CANVAS_H = 128;

export function signKey(wx: number, wy: number, wz: number): string {
  return `${wx},${wy},${wz}`;
}

export function drawSignCanvas(
  canvas: HTMLCanvasElement,
  lines: [string, string, string, string],
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Warm oak plank background with subtle horizontal grain
  ctx.fillStyle = '#b98d52';
  ctx.fillRect(0, 0, SIGN_CANVAS_W, SIGN_CANVAS_H);

  ctx.fillStyle = '#ab7f46';
  for (let y = 0; y < SIGN_CANVAS_H; y += 16) {
    ctx.fillRect(0, y, SIGN_CANVAS_W, 2);
  }
  ctx.fillStyle = '#c89e64';
  for (let y = 4; y < SIGN_CANVAS_H; y += 24) {
    ctx.fillRect(0, y, SIGN_CANVAS_W, 1);
  }

  // Crisp darker inner frame border
  ctx.strokeStyle = '#6f4e2b';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, SIGN_CANVAS_W - 6, SIGN_CANVAS_H - 6);

  // Readable dark ink lines (4 lines max, matching Minecraft)
  ctx.fillStyle = '#20160e';
  ctx.font = 'bold 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const rowCenters = [26, 52, 78, 104];
  for (let i = 0; i < 4; i++) {
    const text = (lines[i] || '').slice(0, 18);
    if (text) {
      ctx.fillText(text, SIGN_CANVAS_W / 2, rowCenters[i]);
    }
  }
}

export function createSignMesh(
  wx: number,
  wy: number,
  wz: number,
  lines: [string, string, string, string],
  yaw: number,
  wallMounted: boolean,
  sharedWoodMat: THREE.MeshStandardMaterial,
  sharedBoardGeo: THREE.BoxGeometry,
  sharedPostGeo: THREE.BoxGeometry,
  sharedFaceGeo: THREE.PlaneGeometry,
): PlacedSignData {
  const canvas = document.createElement('canvas');
  canvas.width = SIGN_CANVAS_W;
  canvas.height = SIGN_CANVAS_H;
  drawSignCanvas(canvas, lines);

  const textTexture = new THREE.CanvasTexture(canvas);
  textTexture.colorSpace = THREE.SRGBColorSpace;
  textTexture.magFilter = THREE.LinearFilter;
  textTexture.minFilter = THREE.LinearFilter;
  textTexture.needsUpdate = true;

  const faceMat = new THREE.MeshStandardMaterial({
    map: textTexture,
    roughness: 0.9,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const group = new THREE.Group();
  group.position.set(wx + 0.5, wy, wz + 0.5);
  group.rotation.y = yaw;

  const board = new THREE.Mesh(sharedBoardGeo, sharedWoodMat);
  const frontFace = new THREE.Mesh(sharedFaceGeo, faceMat);

  if (wallMounted) {
    // Mounted flush against the back wall (+Z faces outward toward the player)
    board.position.set(0, 0.5, -0.45);
    frontFace.position.set(0, 0.5, -0.402);
    group.add(board);
    group.add(frontFace);
  } else {
    // Standing post sign on ground with readable text on both sides
    const post = new THREE.Mesh(sharedPostGeo, sharedWoodMat);
    post.position.set(0, 0.34, 0);
    board.position.set(0, 0.72, 0);
    frontFace.position.set(0, 0.72, 0.047);
    const backFace = new THREE.Mesh(sharedFaceGeo, faceMat);
    backFace.position.set(0, 0.72, -0.047);
    backFace.rotation.y = Math.PI;
    group.add(post);
    group.add(board);
    group.add(frontFace);
    group.add(backFace);
  }

  return {
    wx,
    wy,
    wz,
    key: signKey(wx, wy, wz),
    lines: [...lines] as [string, string, string, string],
    yaw,
    wallMounted,
    group,
    textTexture,
  };
}

export function updateSignLines(sign: PlacedSignData, lines: [string, string, string, string]): void {
  sign.lines = [lines[0], lines[1], lines[2], lines[3]];
  const canvas = sign.textTexture.image as HTMLCanvasElement;
  drawSignCanvas(canvas, sign.lines);
  sign.textTexture.needsUpdate = true;
}

export function disposeSignMesh(sign: PlacedSignData): void {
  sign.group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mat = child.material;
      if (mat instanceof THREE.MeshStandardMaterial && mat.map === sign.textTexture) {
        mat.dispose();
      }
    }
  });
  sign.textTexture.dispose();
}
