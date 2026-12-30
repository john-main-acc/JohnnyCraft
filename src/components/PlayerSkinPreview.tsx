import { useEffect, useRef } from 'react';
import { ArmorSlotKey, InventorySlot } from '../voxel/constants';
import { DEFAULT_SKIN } from '../voxel/remotePlayers';

interface PlayerSkinPreviewProps {
  armorSlots: Record<ArmorSlotKey, InventorySlot | null>;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface BoxSpec {
  cx: number;
  cy: number;
  cz: number;
  sx: number;
  sy: number;
  sz: number;
  color: string;
  pivotY?: number;
  yawOffset?: number;
  pitchOffset?: number;
  isHead?: boolean;
  /** Optional per-face color overrides: [top, bottom, front(+Z), back(-Z), right(+X), left(-X)] */
  faceColors?: [string, string, string, string, string, string];
}

function hex(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

function shadeHex(hexStr: string, factor: number): string {
  const clean = hexStr.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

const C_SKIN = hex(DEFAULT_SKIN.skin);
const C_HAIR = hex(DEFAULT_SKIN.hair);
const C_SHIRT = hex(DEFAULT_SKIN.shirt);
const C_PANTS = hex(DEFAULT_SKIN.pants);
const C_SHOES = hex(DEFAULT_SKIN.shoes);
const C_EYE_W = hex(DEFAULT_SKIN.eyeWhite);
const C_EYE_P = hex(DEFAULT_SKIN.eyePupil);
const C_MOUTH = hex(DEFAULT_SKIN.mouth);

const C_IRON = '#c2cad6';
const C_IRON_DARK = '#7c8491';
const C_IRON_LIGHT = '#e3e8f0';

function rotateX(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
}

function rotateY(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}

const FACE_DEFS: Array<{ verts: [number, number, number][]; shade: number; normal: Vec3 }> = [
  // 0: +Y Top
  {
    verts: [[-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]],
    shade: 1.06,
    normal: { x: 0, y: 1, z: 0 },
  },
  // 1: -Y Bottom
  {
    verts: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [-0.5, -0.5, -0.5]],
    shade: 0.62,
    normal: { x: 0, y: -1, z: 0 },
  },
  // 2: +Z Front
  {
    verts: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]],
    shade: 0.98,
    normal: { x: 0, y: 0, z: 1 },
  },
  // 3: -Z Back
  {
    verts: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]],
    shade: 0.72,
    normal: { x: 0, y: 0, z: -1 },
  },
  // 4: +X Right
  {
    verts: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]],
    shade: 0.84,
    normal: { x: 1, y: 0, z: 0 },
  },
  // 5: -X Left
  {
    verts: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]],
    shade: 0.78,
    normal: { x: -1, y: 0, z: 0 },
  },
];

/**
 * Lightweight pure-Canvas-2D 3D Minecraft-style player preview that tracks
 * the mouse cursor with the head and torso and shows equipped Iron Armor.
 * Uses zero extra WebGL contexts.
 */
export function PlayerSkinPreview({ armorSlots }: PlayerSkinPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ tx: 0, ty: 0, yaw: 0.25, pitch: -0.05 });
  const armorRef = useRef(armorSlots);
  armorRef.current = armorSlots;

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.34;
      const dx = (e.clientX - cx) / 220;
      const dy = (e.clientY - cy) / 220;
      pointerRef.current.tx = Math.max(-0.85, Math.min(0.85, dx));
      pointerRef.current.ty = Math.max(-0.55, Math.min(0.55, dy));
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const p = pointerRef.current;
      p.yaw += (p.tx - p.yaw) * 0.14;
      p.pitch += (p.ty - p.pitch) * 0.14;

      const bodyYaw = p.yaw * 0.42;
      const headYaw = p.yaw * 0.92;
      const headPitch = p.pitch * 0.7;

      const W = canvas.width;
      const H = canvas.height;
      ctx.clearRect(0, 0, W, H);

      // Subtle floor shadow ellipse
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(W * 0.5, H - 15, 22, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      const armor = armorRef.current;
      const hasHelm = !!armor.helmet;
      const hasChest = !!armor.chestplate;
      const hasLegs = !!armor.leggings;
      const hasBoots = !!armor.boots;

      const boxes: BoxSpec[] = [];

      // Legs (bottom y = -0.92, hip y = -0.22)
      for (const side of [-1, 1]) {
        const lx = side * 0.125;
        boxes.push({ cx: lx, cy: -0.52, cz: 0, sx: 0.24, sy: 0.58, sz: 0.24, color: C_PANTS });
        boxes.push({ cx: lx, cy: -0.86, cz: 0, sx: 0.24, sy: 0.12, sz: 0.24, color: C_SHOES });
        if (hasLegs) {
          boxes.push({
            cx: lx,
            cy: -0.46,
            cz: 0,
            sx: 0.275,
            sy: 0.46,
            sz: 0.275,
            color: C_IRON,
            faceColors: [C_IRON_LIGHT, C_IRON_DARK, C_IRON, C_IRON_DARK, C_IRON, C_IRON],
          });
        }
        if (hasBoots) {
          boxes.push({
            cx: lx,
            cy: -0.81,
            cz: 0.01,
            sx: 0.29,
            sy: 0.23,
            sz: 0.29,
            color: C_IRON,
            faceColors: [C_IRON_LIGHT, C_IRON_DARK, C_IRON_LIGHT, C_IRON_DARK, C_IRON, C_IRON],
          });
        }
      }

      // Torso (waist y = -0.22, neck y = 0.48)
      boxes.push({ cx: 0, cy: 0.13, cz: 0, sx: 0.5, sy: 0.7, sz: 0.26, color: C_SHIRT });
      // Collar notch on chest
      boxes.push({ cx: 0, cy: 0.45, cz: 0.132, sx: 0.18, sy: 0.07, sz: 0.01, color: C_SKIN });

      if (hasLegs) {
        // Waist armor belt
        boxes.push({ cx: 0, cy: -0.15, cz: 0, sx: 0.54, sy: 0.16, sz: 0.30, color: C_IRON_DARK });
      }
      if (hasChest) {
        boxes.push({
          cx: 0,
          cy: 0.17,
          cz: 0,
          sx: 0.56,
          sy: 0.64,
          sz: 0.32,
          color: C_IRON,
          faceColors: [C_IRON_LIGHT, C_IRON_DARK, C_IRON_LIGHT, C_IRON_DARK, C_IRON, C_IRON],
        });
        // Subtle center chest plate ridge
        boxes.push({ cx: 0, cy: 0.21, cz: 0.165, sx: 0.22, sy: 0.26, sz: 0.02, color: C_IRON_LIGHT });
      }

      // Arms (pivot y = 0.42)
      for (const side of [-1, 1]) {
        const ax = side * 0.375;
        boxes.push({ cx: ax, cy: 0.35, cz: 0, sx: 0.23, sy: 0.24, sz: 0.23, color: C_SHIRT });
        boxes.push({ cx: ax, cy: 0.02, cz: 0, sx: 0.22, sy: 0.44, sz: 0.22, color: C_SKIN });
        if (hasChest) {
          boxes.push({
            cx: ax,
            cy: 0.33,
            cz: 0,
            sx: 0.28,
            sy: 0.30,
            sz: 0.28,
            color: C_IRON,
            faceColors: [C_IRON_LIGHT, C_IRON_DARK, C_IRON, C_IRON_DARK, C_IRON_LIGHT, C_IRON],
          });
        }
      }

      // Head (pivot neck y = 0.48)
      const headSpec = { pivotY: 0.48, yawOffset: headYaw - bodyYaw, pitchOffset: headPitch, isHead: true };
      boxes.push({ cx: 0, cy: 0.72, cz: 0, sx: 0.48, sy: 0.48, sz: 0.48, color: C_SKIN, ...headSpec });
      // Hair cap + back + side bangs
      boxes.push({ cx: 0, cy: 0.91, cz: 0, sx: 0.5, sy: 0.14, sz: 0.5, color: C_HAIR, ...headSpec });
      boxes.push({ cx: 0, cy: 0.72, cz: -0.19, sx: 0.5, sy: 0.28, sz: 0.12, color: C_HAIR, ...headSpec });
      boxes.push({ cx: -0.19, cy: 0.82, cz: 0.235, sx: 0.12, sy: 0.1, sz: 0.03, color: C_HAIR, ...headSpec });
      boxes.push({ cx: 0.19, cy: 0.82, cz: 0.235, sx: 0.12, sy: 0.1, sz: 0.03, color: C_HAIR, ...headSpec });
      // Eyes
      boxes.push({ cx: -0.11, cy: 0.72, cz: 0.244, sx: 0.12, sy: 0.06, sz: 0.015, color: C_EYE_W, ...headSpec });
      boxes.push({ cx: -0.09, cy: 0.72, cz: 0.252, sx: 0.06, sy: 0.06, sz: 0.015, color: C_EYE_P, ...headSpec });
      boxes.push({ cx: 0.11, cy: 0.72, cz: 0.244, sx: 0.12, sy: 0.06, sz: 0.015, color: C_EYE_W, ...headSpec });
      boxes.push({ cx: 0.09, cy: 0.72, cz: 0.252, sx: 0.06, sy: 0.06, sz: 0.015, color: C_EYE_P, ...headSpec });
      // Nose & smile
      boxes.push({ cx: 0, cy: 0.66, cz: 0.245, sx: 0.1, sy: 0.06, sz: 0.015, color: C_MOUTH, ...headSpec });
      boxes.push({ cx: 0, cy: 0.59, cz: 0.245, sx: 0.18, sy: 0.05, sz: 0.015, color: C_MOUTH, ...headSpec });

      if (hasHelm) {
        // Iron helmet dome + sides + nose guard
        boxes.push({
          cx: 0,
          cy: 0.91,
          cz: 0,
          sx: 0.56,
          sy: 0.18,
          sz: 0.56,
          color: C_IRON,
          faceColors: [C_IRON_LIGHT, C_IRON_DARK, C_IRON_LIGHT, C_IRON_DARK, C_IRON, C_IRON],
          ...headSpec,
        });
        boxes.push({ cx: 0, cy: 0.74, cz: -0.22, sx: 0.56, sy: 0.34, sz: 0.12, color: C_IRON_DARK, ...headSpec });
        boxes.push({ cx: -0.24, cy: 0.76, cz: 0.02, sx: 0.08, sy: 0.3, sz: 0.48, color: C_IRON, ...headSpec });
        boxes.push({ cx: 0.24, cy: 0.76, cz: 0.02, sx: 0.08, sy: 0.3, sz: 0.48, color: C_IRON, ...headSpec });
        boxes.push({ cx: 0, cy: 0.79, cz: 0.26, sx: 0.1, sy: 0.12, sz: 0.06, color: C_IRON_LIGHT, ...headSpec });
      }

      const facesToDraw: Array<{ pts: Array<{ x: number; y: number }>; depth: number; fill: string }> = [];
      const scale = 68;
      const fovDist = 4.6;
      const centerX = W * 0.5;
      const centerY = H * 0.51;

      for (const box of boxes) {
        for (let f = 0; f < 6; f++) {
          const fd = FACE_DEFS[f];
          let n = fd.normal;
          if (box.isHead) {
            n = rotateX(n, box.pitchOffset ?? 0);
            n = rotateY(n, box.yawOffset ?? 0);
          }
          n = rotateY(n, bodyYaw);
          n = rotateX(n, -0.06);
          // Backface cull
          if (n.z <= -0.02) continue;

          const pts: Array<{ x: number; y: number }> = [];
          let depthSum = 0;
          for (const [vx, vy, vz] of fd.verts) {
            let pt: Vec3 = {
              x: box.cx + vx * box.sx,
              y: box.cy + vy * box.sy,
              z: box.cz + vz * box.sz,
            };
            if (box.isHead && box.pivotY !== undefined) {
              pt.y -= box.pivotY;
              pt = rotateX(pt, box.pitchOffset ?? 0);
              pt = rotateY(pt, box.yawOffset ?? 0);
              pt.y += box.pivotY;
            }
            pt = rotateY(pt, bodyYaw);
            pt = rotateX(pt, -0.06);

            const persp = fovDist / (fovDist - pt.z);
            pts.push({
              x: centerX + pt.x * scale * persp,
              y: centerY - pt.y * scale * persp,
            });
            depthSum += pt.z;
          }

          const baseColor = box.faceColors ? box.faceColors[f] : box.color;
          facesToDraw.push({
            pts,
            depth: depthSum * 0.25,
            fill: shadeHex(baseColor, fd.shade),
          });
        }
      }

      facesToDraw.sort((a, b) => a.depth - b.depth);
      for (const f of facesToDraw) {
        ctx.fillStyle = f.fill;
        ctx.beginPath();
        ctx.moveTo(f.pts[0].x, f.pts[0].y);
        for (let i = 1; i < f.pts.length; i++) ctx.lineTo(f.pts[i].x, f.pts[i].y);
        ctx.closePath();
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative flex h-[152px] w-[108px] shrink-0 items-center justify-center border border-[#4a5059]/75 bg-[#090b0f] shadow-[inset_2px_2px_0_rgba(0,0,0,0.85),inset_-1px_-1px_0_rgba(255,255,255,0.08)]">
      <canvas
        ref={canvasRef}
        width={108}
        height={152}
        aria-label="Player skin preview"
        className="block h-[152px] w-[108px]"
      />
    </div>
  );
}
