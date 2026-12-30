import React, { useEffect, useRef } from 'react';
import { InventorySlot, ITEM_DEFS, ItemId, PlayMode } from '../voxel/constants';
import { ItemIcons } from '../voxel/textures';

interface HotbarProps {
  playMode: PlayMode;
  selectedSlot: number;
  hotbar: Array<InventorySlot | null>;
  heldStack: InventorySlot | null;
  inventoryOpen: boolean;
  onSelectSlot: (index: number) => void;
  onBeginDrag: (index: number) => void;
  onDropOnSlot: (targetIndex: number) => void;
  onCancelDrag: () => void;
  onSlotClickInventory?: (index: number, rightClick: boolean, shiftClick: boolean) => void;
  icons: ItemIcons;
  health: number;
  maxHealth: number;
}

export function getItemFallbackColor(id: ItemId): string {
  switch (id) {
    case ItemId.Grass:
      return 'bg-[#5ca644]';
    case ItemId.Dirt:
      return 'bg-[#865d3e]';
    case ItemId.Sand:
      return 'bg-[#dfc582]';
    case ItemId.Stone:
      return 'bg-[#84878b]';
    case ItemId.StonyGrass:
      return 'bg-[#6f8360]';
    case ItemId.Log:
      return 'bg-[#6b4f31]';
    case ItemId.Wood:
    case ItemId.OakSlab:
    case ItemId.OakStairs:
    case ItemId.CraftingTable:
    case ItemId.Sign:
      return 'bg-[#b28850]';
    case ItemId.Leaves:
      return 'bg-[#468232]';
    case ItemId.Stick:
      return 'bg-[#7a552f]';
    case ItemId.WoodenPickaxe:
    case ItemId.WoodenSword:
      return 'bg-[#9c7040]';
    case ItemId.StoneSlab:
    case ItemId.StoneStairs:
    case ItemId.StonePickaxe:
    case ItemId.StoneSword:
      return 'bg-[#8c9096]';
  }
}

function getDurabilityColor(ratio: number): string {
  if (ratio > 0.6) return '#4ade80';
  if (ratio > 0.35) return '#facc15';
  if (ratio > 0.15) return '#fb923c';
  return '#ef4444';
}

function HeartIcon({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg width="16" height="15" viewBox="0 0 16 15" fill="none" aria-hidden="true">
      <path
        d="M8 13.7L2.1 7.9C0.6 6.4 0.6 3.9 2.1 2.4C3.5 1 5.8 1 7.2 2.4L8 3.2L8.8 2.4C10.2 1 12.5 1 13.9 2.4C15.4 3.9 15.4 6.4 13.9 7.9L8 13.7Z"
        fill="rgba(16, 20, 26, 0.85)"
        stroke="rgba(10, 12, 16, 0.95)"
        strokeWidth="1.2"
      />
      {state === 'full' && (
        <path
          d="M8 12.6L2.8 7.4C1.7 6.3 1.7 4.4 2.8 3.3C3.9 2.2 5.7 2.2 6.8 3.3L8 4.5L9.2 3.3C10.3 2.2 12.1 2.2 13.2 3.3C14.3 4.4 14.3 6.3 13.2 7.4L8 12.6Z"
          fill="#dc3f45"
        />
      )}
      {state === 'half' && (
        <path
          d="M8 12.6L2.8 7.4C1.7 6.3 1.7 4.4 2.8 3.3C3.9 2.2 5.7 2.2 6.8 3.3L8 4.5V12.6Z"
          fill="#dc3f45"
        />
      )}
      {state !== 'empty' && (
        <rect x="4" y="4" width="2" height="1.5" rx="0.5" fill="rgba(255,255,255,0.48)" />
      )}
    </svg>
  );
}

export function BlockSlotGlyph({
  slot,
  icons,
  showCount,
  sizeClass = 'h-8 w-8',
}: {
  slot: InventorySlot;
  icons: ItemIcons;
  showCount: boolean;
  sizeClass?: string;
}) {
  const iconSrc = icons[slot.itemId];
  const def = ITEM_DEFS[slot.itemId];
  const maxDur = def.maxDurability;
  const curDur = slot.durability ?? maxDur;
  const showDurability =
    maxDur !== undefined && curDur !== undefined && curDur < maxDur && curDur >= 0;
  const durRatio = maxDur && curDur !== undefined ? Math.max(0, Math.min(1, curDur / maxDur)) : 1;

  return (
    <>
      {iconSrc ? (
        <img
          src={iconSrc}
          alt=""
          className={`pixelated ${sizeClass} object-contain pointer-events-none select-none`}
          draggable={false}
        />
      ) : (
        <span
          className={`h-6 w-6 rounded-[2px] ${getItemFallbackColor(slot.itemId)} pointer-events-none`}
        />
      )}

      {showDurability && (
        <span
          className="pointer-events-none absolute right-[4px] bottom-[3px] left-[4px] h-[3px] bg-black/90"
          aria-hidden="true"
        >
          <span
            className="block h-full"
            style={{
              width: `${Math.round(durRatio * 100)}%`,
              backgroundColor: getDurabilityColor(durRatio),
            }}
          />
        </span>
      )}

      {showCount && slot.count > 1 && (
        <span
          className="pointer-events-none absolute right-[3px] bottom-[2px] font-mono text-[11px] font-bold leading-none text-white tabular-nums select-none"
          style={{ textShadow: '1px 1px 0 rgba(0, 0, 0, 0.95)' }}
        >
          {slot.count}
        </span>
      )}
    </>
  );
}

export function Hotbar({
  playMode,
  selectedSlot,
  hotbar,
  heldStack,
  inventoryOpen,
  onSelectSlot,
  onBeginDrag,
  onDropOnSlot,
  onCancelDrag,
  onSlotClickInventory,
  icons,
  health,
  maxHealth,
}: HotbarProps) {
  const heartCount = Math.floor(maxHealth / 2);
  const dragStateRef = useRef<{
    slotIndex: number;
    startX: number;
    startY: number;
    dragging: boolean;
  } | null>(null);
  const heldStackRef = useRef(heldStack);
  heldStackRef.current = heldStack;

  const callbacksRef = useRef({ onSelectSlot, onBeginDrag, onDropOnSlot, onCancelDrag });
  callbacksRef.current = { onSelectSlot, onBeginDrag, onDropOnSlot, onCancelDrag };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds || ds.dragging) return;
      if (Math.hypot(e.clientX - ds.startX, e.clientY - ds.startY) > 5) {
        ds.dragging = true;
        callbacksRef.current.onBeginDrag(ds.slotIndex);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      dragStateRef.current = null;

      if (!ds.dragging) {
        callbacksRef.current.onSelectSlot(ds.slotIndex);
        return;
      }

      if (!heldStackRef.current) {
        return;
      }

      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const slotEl = hit?.closest('[data-hotbar-slot]') as HTMLElement | null;
      if (slotEl) {
        const targetIdx = Number(slotEl.dataset.hotbarSlot);
        if (Number.isInteger(targetIdx)) {
          callbacksRef.current.onDropOnSlot(targetIdx);
          return;
        }
      }
      callbacksRef.current.onCancelDrag();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const handleSlotPointerDown = (e: React.PointerEvent<HTMLButtonElement>, index: number) => {
    if (inventoryOpen) return;
    if (e.button !== 0) return;
    e.stopPropagation();
    const slot = hotbar[index];
    if (!slot) {
      onSelectSlot(index);
      return;
    }
    dragStateRef.current = {
      slotIndex: index,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
    };
  };

  return (
    <div className="pointer-events-auto fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-start gap-1.5 max-w-[96vw]">
      {playMode === 'survival' && (
        <div
          className="flex items-center gap-[3px] px-0.5"
          aria-label={`Health ${health} of ${maxHealth}`}
        >
          {Array.from({ length: heartCount }, (_, i) => {
            const hp = health - i * 2;
            const state: 'full' | 'half' | 'empty' = hp >= 2 ? 'full' : hp === 1 ? 'half' : 'empty';
            return <HeartIcon key={i} state={state} />;
          })}
        </div>
      )}

      <div
        className="flex items-center bg-[#1e2228]/85 p-[2px] border-2 border-[#0e1014]/90 shadow-[0_6px_22px_rgba(0,0,0,0.45)]"
        role="toolbar"
        aria-label="Hotbar"
      >
        {hotbar.map((slot, index) => {
          const isActive = selectedSlot === index;

          return (
            <button
              key={index}
              type="button"
              data-hotbar-slot={index}
              aria-pressed={isActive}
              aria-label={`Hotbar slot ${index + 1}`}
              onPointerDown={(e) => handleSlotPointerDown(e, index)}
              onClick={(e) => {
                if (inventoryOpen && onSlotClickInventory) {
                  e.stopPropagation();
                  onSlotClickInventory(index, false, e.shiftKey);
                }
              }}
              onContextMenu={(e) => {
                if (inventoryOpen && onSlotClickInventory) {
                  e.preventDefault();
                  e.stopPropagation();
                  onSlotClickInventory(index, true, e.shiftKey);
                }
              }}
              className={`relative flex h-[40px] w-[40px] sm:h-[46px] sm:w-[46px] shrink-0 items-center justify-center transition-colors select-none touch-none ${
                isActive
                  ? 'z-10 bg-[#8b8f96]/35 ring-[3px] ring-[#f2f4f7] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.55)]'
                  : 'bg-[#12161c]/75 border border-[#4a5059]/65 shadow-[inset_2px_2px_0_rgba(0,0,0,0.55),inset_-1px_-1px_0_rgba(255,255,255,0.08)] hover:bg-[#2a3038]/80'
              }`}
            >
              {slot && (
                <BlockSlotGlyph
                  slot={slot}
                  icons={icons}
                  showCount={playMode === 'survival'}
                  sizeClass="h-7 w-7 sm:h-8 sm:w-8"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
