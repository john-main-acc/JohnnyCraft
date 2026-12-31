import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Paintbrush, Pickaxe, Plus, X } from 'lucide-react';
import {
  buildSculptureGeometry,
  cloneSculptureState,
  countSculptureVoxels,
  createSculptureMaterial,
  DEFAULT_SCULPTURE_PALETTE,
  normalizeHexColor,
  resolveSculptureColor,
  SCULPTURE_RES,
  SCULPTURE_VOLUME,
  sculptureIndex,
  SculptureState,
} from '../voxel/sculpture';

interface SculptureModalProps {
  sculptureKey: string;
  initialData: SculptureState;
  onUpdate: (nextData: SculptureState) => void;
  onClose: () => void;
}

type ToolMode = 'sculpt' | 'paint';

export function SculptureModal({
  sculptureKey,
  initialData,
  onUpdate,
  onClose,
}: SculptureModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SculptureState>(cloneSculptureState(initialData));
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const [voxelCount, setVoxelCount] = useState(() => countSculptureVoxels(initialData));
  const [selectedColor, setSelectedColor] = useState<string>(DEFAULT_SCULPTURE_PALETTE[0]);
  const [customColors, setCustomColors] = useState<string[]>(() => {
    const presetSet = new Set(DEFAULT_SCULPTURE_PALETTE);
    return initialData.palette
      .map((c) => normalizeHexColor(c))
      .filter((c) => !presetSet.has(c))
      .slice(0, 8);
  });
  const [toolMode, setToolMode] = useState<ToolMode>('sculpt');

  const selectedColorRef = useRef(selectedColor);
  selectedColorRef.current = selectedColor;
  const toolModeRef = useRef<ToolMode>(toolMode);
  toolModeRef.current = toolMode;

  const meshRef = useRef<THREE.Mesh | null>(null);
  const hoverMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const rebuildRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const next = cloneSculptureState(initialData);
    stateRef.current = next;
    setVoxelCount(countSculptureVoxels(next));
    const presetSet = new Set(DEFAULT_SCULPTURE_PALETTE);
    setCustomColors(
      next.palette
        .map((c) => normalizeHexColor(c))
        .filter((c) => !presetSet.has(c))
        .slice(0, 8),
    );
    rebuildRef.current?.();
    // Only reset buffer when switching to a different placed sculpture block
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sculptureKey]);

  useEffect(() => {
    if (!hoverMatRef.current) return;
    if (toolMode === 'paint') {
      hoverMatRef.current.color.set(selectedColor);
    } else {
      hoverMatRef.current.color.set(0x7dd3fc);
    }
  }, [selectedColor, toolMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(280, container.clientWidth || 460);
    const height = Math.max(250, container.clientHeight || 340);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161b22);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 50);

    let renderer: THREE.WebGLRenderer | null = null;
    for (const opts of [
      { antialias: true, powerPreference: 'default' as const, failIfMajorPerformanceCaveat: false },
      { antialias: false, failIfMajorPerformanceCaveat: false },
    ]) {
      try {
        const candidate = new THREE.WebGLRenderer(opts);
        const gl = candidate.getContext();
        if (gl && !gl.isContextLost()) {
          renderer = candidate;
          break;
        }
        candidate.dispose();
      } catch {
        // Try next fallback configuration
      }
    }
    if (!renderer) {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 0.78);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xfff6e8, 0.92);
    keyLight.position.set(2.4, 3.6, 2.2);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xb8d4ff, 0.45);
    rimLight.position.set(-2.2, 1.5, -2.5);
    scene.add(rimLight);

    // Subtle outer 1x1x1 cube guide frame
    const outerGeo = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    const outerEdges = new THREE.EdgesGeometry(outerGeo);
    outerGeo.dispose();
    const outerFrame = new THREE.LineSegments(
      outerEdges,
      new THREE.LineBasicMaterial({ color: 0x768390, transparent: true, opacity: 0.42 }),
    );
    scene.add(outerFrame);

    // Subtle 16x16 floor grid underneath y = -0.5 for placing voxels even when empty
    const floorGrid = new THREE.GridHelper(1, SCULPTURE_RES, 0x586575, 0x303844);
    floorGrid.position.y = -0.501;
    scene.add(floorGrid);

    const floorPlaneGeo = new THREE.PlaneGeometry(1, 1);
    floorPlaneGeo.rotateX(-Math.PI / 2);
    const floorPlane = new THREE.Mesh(
      floorPlaneGeo,
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    floorPlane.position.y = -0.5;
    scene.add(floorPlane);

    const sculptMat = createSculptureMaterial();
    const sculptMesh = new THREE.Mesh(buildSculptureGeometry(stateRef.current, true), sculptMat);
    scene.add(sculptMesh);
    meshRef.current = sculptMesh;

    const voxelSize = 1 / SCULPTURE_RES;
    const hoverGeo = new THREE.BoxGeometry(voxelSize * 1.02, voxelSize * 1.02, voxelSize * 1.02);
    const hoverMat = new THREE.LineBasicMaterial({
      color: toolModeRef.current === 'paint' ? selectedColorRef.current : 0x7dd3fc,
      transparent: true,
      opacity: 0.94,
    });
    hoverMatRef.current = hoverMat;
    const hoverWire = new THREE.LineSegments(new THREE.EdgesGeometry(hoverGeo), hoverMat);
    hoverWire.visible = false;
    scene.add(hoverWire);

    const rebuild = () => {
      const oldGeo = sculptMesh.geometry;
      sculptMesh.geometry = buildSculptureGeometry(stateRef.current, true);
      oldGeo.dispose();
    };
    rebuildRef.current = rebuild;

    // Orbit camera state
    let yaw = 0.72;
    let pitch = 0.5;
    let radius = 2.08;
    const updateCamera = () => {
      const cp = Math.cos(pitch);
      camera.position.set(
        Math.sin(yaw) * cp * radius,
        Math.sin(pitch) * radius,
        Math.cos(yaw) * cp * radius,
      );
      camera.lookAt(0, 0, 0);
    };
    updateCamera();

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const tempPt = new THREE.Vector3();

    const pickSubVoxel = (
      clientX: number,
      clientY: number,
    ): { hitVoxel: [number, number, number] | null; placeVoxel: [number, number, number] | null } => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const hits = raycaster.intersectObjects([sculptMesh, floorPlane], false);
      if (hits.length === 0) return { hitVoxel: null, placeVoxel: null };
      const first = hits[0];
      if (!first.face) return { hitVoxel: null, placeVoxel: null };

      const normal = first.face.normal;
      const inBounds = (x: number, y: number, z: number) =>
        x >= 0 && x < SCULPTURE_RES && y >= 0 && y < SCULPTURE_RES && z >= 0 && z < SCULPTURE_RES;

      if (first.object === floorPlane) {
        const px = Math.floor((first.point.x + 0.5) * SCULPTURE_RES);
        const pz = Math.floor((first.point.z + 0.5) * SCULPTURE_RES);
        if (inBounds(px, 0, pz)) {
          return { hitVoxel: null, placeVoxel: [px, 0, pz] };
        }
        return { hitVoxel: null, placeVoxel: null };
      }

      const eps = voxelSize * 0.25;
      tempPt.copy(first.point).addScaledVector(normal, -eps);
      const hx = Math.floor((tempPt.x + 0.5) * SCULPTURE_RES);
      const hy = Math.floor((tempPt.y + 0.5) * SCULPTURE_RES);
      const hz = Math.floor((tempPt.z + 0.5) * SCULPTURE_RES);

      tempPt.copy(first.point).addScaledVector(normal, eps);
      const px = Math.floor((tempPt.x + 0.5) * SCULPTURE_RES);
      const py = Math.floor((tempPt.y + 0.5) * SCULPTURE_RES);
      const pz = Math.floor((tempPt.z + 0.5) * SCULPTURE_RES);

      return {
        hitVoxel: inBounds(hx, hy, hz) ? [hx, hy, hz] : null,
        placeVoxel: inBounds(px, py, pz) ? [px, py, pz] : null,
      };
    };

    const setHoverBox = (cell: [number, number, number] | null) => {
      if (!cell) {
        hoverWire.visible = false;
        return;
      }
      hoverWire.visible = true;
      hoverWire.position.set(
        -0.5 + (cell[0] + 0.5) * voxelSize,
        -0.5 + (cell[1] + 0.5) * voxelSize,
        -0.5 + (cell[2] + 0.5) * voxelSize,
      );
    };

    let downBtn = -1;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let dragged = false;

    const handlePointerDown = (e: PointerEvent) => {
      downBtn = e.button;
      startX = e.clientX;
      startY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragged = false;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (downBtn !== -1) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 5) {
          dragged = true;
        }
        if (dragged) {
          yaw -= dx * 0.009;
          pitch = THREE.MathUtils.clamp(pitch + dy * 0.008, -1.35, 1.35);
          updateCamera();
          hoverWire.visible = false;
          return;
        }
      }
      const { hitVoxel, placeVoxel } = pickSubVoxel(e.clientX, e.clientY);
      setHoverBox(hitVoxel ?? placeVoxel);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const btn = downBtn;
      const wasDrag = dragged;
      downBtn = -1;
      dragged = false;
      if (wasDrag || btn === -1) return;

      const { hitVoxel, placeVoxel } = pickSubVoxel(e.clientX, e.clientY);
      const cur = stateRef.current;
      let changed = false;

      if (btn === 0 && hitVoxel) {
        const idx = sculptureIndex(hitVoxel[0], hitVoxel[1], hitVoxel[2]);
        if (toolModeRef.current === 'paint') {
          // Paint mode left-click: recolor the targeted clay pixel
          const resolved = resolveSculptureColor(cur.palette, selectedColorRef.current);
          if (cur.voxels[idx] !== 0 && (cur.voxels[idx] !== resolved.colorValue || resolved.palette !== cur.palette)) {
            cur.palette = resolved.palette;
            cur.voxels[idx] = resolved.colorValue;
            changed = true;
          }
        } else {
          // Sculpt mode left-click: break/remove the targeted clay pixel
          if (cur.voxels[idx] !== 0) {
            cur.voxels[idx] = 0;
            changed = true;
          }
        }
      } else if (btn === 2 && placeVoxel) {
        // Right-click places a clay pixel in the currently selected color
        const idx = sculptureIndex(placeVoxel[0], placeVoxel[1], placeVoxel[2]);
        if (cur.voxels[idx] === 0) {
          const resolved = resolveSculptureColor(cur.palette, selectedColorRef.current);
          cur.palette = resolved.palette;
          cur.voxels[idx] = resolved.colorValue;
          changed = true;
        }
      }

      if (changed) {
        rebuild();
        setVoxelCount(countSculptureVoxels(cur));
        onUpdateRef.current(cloneSculptureState(cur));
        const nextPick = pickSubVoxel(e.clientX, e.clientY);
        setHoverBox(nextPick.hitVoxel ?? nextPick.placeVoxel);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      radius = THREE.MathUtils.clamp(radius + e.deltaY * 0.0014, 1.15, 3.6);
      updateCamera();
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    let isContextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
    };
    const handleContextRestored = () => {
      isContextLost = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('wheel', handleWheel, { passive: false });
    dom.addEventListener('contextmenu', handleContextMenu);
    dom.addEventListener('webglcontextlost', handleContextLost);
    dom.addEventListener('webglcontextrestored', handleContextRestored);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const gl = renderer.getContext();
      if (!isContextLost && gl && !gl.isContextLost()) {
        renderer.render(scene, camera);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('contextmenu', handleContextMenu);
      dom.removeEventListener('webglcontextlost', handleContextLost);
      dom.removeEventListener('webglcontextrestored', handleContextRestored);
      sculptMesh.geometry.dispose();
      sculptMat.dispose();
      outerEdges.dispose();
      (outerFrame.material as THREE.Material).dispose();
      floorGrid.geometry.dispose();
      if (Array.isArray(floorGrid.material)) {
        floorGrid.material.forEach((m) => m.dispose());
      } else {
        floorGrid.material.dispose();
      }
      floorPlaneGeo.dispose();
      (floorPlane.material as THREE.Material).dispose();
      hoverGeo.dispose();
      hoverWire.geometry.dispose();
      hoverMat.dispose();
      renderer.dispose();
      if (dom.parentElement === container) {
        container.removeChild(dom);
      }
      meshRef.current = null;
      hoverMatRef.current = null;
      rebuildRef.current = null;
    };
  }, []);

  const handleSelectCustomColor = (rawHex: string) => {
    const norm = normalizeHexColor(rawHex);
    setSelectedColor(norm);
    const presetSet = new Set(DEFAULT_SCULPTURE_PALETTE);
    if (!presetSet.has(norm)) {
      setCustomColors((prev) => {
        if (prev.includes(norm)) return prev;
        return [...prev.slice(-7), norm];
      });
    }
  };

  const applyPreset = (mode: 'fill' | 'base' | 'clear') => {
    const cur = stateRef.current;
    cur.voxels.fill(0);
    if (mode === 'fill' || mode === 'base') {
      const resolved = resolveSculptureColor(cur.palette, selectedColorRef.current);
      cur.palette = resolved.palette;
      if (mode === 'fill') {
        cur.voxels.fill(resolved.colorValue);
      } else {
        for (let z = 0; z < SCULPTURE_RES; z++) {
          for (let x = 0; x < SCULPTURE_RES; x++) {
            cur.voxels[sculptureIndex(x, 0, z)] = resolved.colorValue;
          }
        }
      }
    }
    rebuildRef.current?.();
    setVoxelCount(countSculptureVoxels(cur));
    onUpdateRef.current(cloneSculptureState(cur));
  };

  const allSwatches = [...DEFAULT_SCULPTURE_PALETTE, ...customColors];

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0b131e]/60 p-3 sm:p-6"
      onClick={onClose}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="animate-fade-up flex w-full max-w-[560px] flex-col gap-3 border-2 border-[#0e1014]/95 bg-[#1c2129]/97 p-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight">Sculpture Modeler</h2>
            <p className="font-mono text-[11px] text-white/60 tabular-nums">
              {voxelCount.toLocaleString()} / {SCULPTURE_VOLUME.toLocaleString()} clay voxels (16×16×16)
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setToolMode('sculpt')}
              className={`flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                toolMode === 'sculpt'
                  ? 'border-[#7dd3fc] bg-[#7dd3fc]/20 text-white'
                  : 'border-white/15 bg-white/8 text-white/75 hover:bg-white/14'
              }`}
            >
              <Pickaxe className="h-3.5 w-3.5" aria-hidden="true" />
              Sculpt
            </button>
            <button
              type="button"
              onClick={() => setToolMode('paint')}
              className={`flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                toolMode === 'paint'
                  ? 'border-[#7dd3fc] bg-[#7dd3fc]/20 text-white'
                  : 'border-white/15 bg-white/8 text-white/75 hover:bg-white/14'
              }`}
            >
              <Paintbrush className="h-3.5 w-3.5" aria-hidden="true" />
              Paint
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="ml-1 flex h-7 w-7 items-center justify-center border border-white/15 bg-white/8 text-white/80 hover:bg-white/18 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          ref={mountRef}
          className="h-[300px] w-full cursor-crosshair overflow-hidden border border-white/15 bg-[#161b22] sm:h-[340px]"
        />

        {/* Color palette selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          {allSwatches.map((hex) => {
            const active = selectedColor === hex;
            return (
              <button
                key={hex}
                type="button"
                title={hex.toUpperCase()}
                aria-label={`Select color ${hex}`}
                onClick={() => setSelectedColor(hex)}
                className={`h-6 w-6 shrink-0 border transition-transform ${
                  active
                    ? 'scale-110 border-white ring-2 ring-white/55'
                    : 'border-white/25 hover:scale-105 hover:border-white/70'
                }`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
          <label
            title="Pick custom color"
            className="relative flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center border border-dashed border-white/40 bg-white/10 text-white/85 hover:border-white/80 hover:bg-white/20"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <input
              type="color"
              aria-label="Custom color picker"
              value={selectedColor}
              onChange={(e) => handleSelectCustomColor(e.target.value)}
              className="sr-only"
            />
          </label>
          <span className="ml-auto font-mono text-[11px] uppercase text-white/60">
            {selectedColor}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('fill')}
              className="border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-white/85 hover:bg-white/16"
            >
              Fill Cube
            </button>
            <button
              type="button"
              onClick={() => applyPreset('base')}
              className="border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-white/85 hover:bg-white/16"
            >
              Flat Base
            </button>
            <button
              type="button"
              onClick={() => applyPreset('clear')}
              className="border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-white/85 hover:bg-white/16"
            >
              Clear
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="bg-[#3c9d4a] px-5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#46ad55]"
          >
            Done
          </button>
        </div>

        <p className="text-center text-[11px] text-white/60">
          {toolMode === 'paint'
            ? 'Left-click: paint pixel · Right-click: place pixel · Drag: rotate · Scroll: zoom'
            : 'Left-click: break pixel · Right-click: place pixel · Drag: rotate · Scroll: zoom'}
        </p>
      </div>
    </div>
  );
}
