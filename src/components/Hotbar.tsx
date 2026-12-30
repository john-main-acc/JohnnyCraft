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
  hunger?: number;
  maxHunger?: number;
  armorDefense?: number;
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
    case ItemId.Chest:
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
    case ItemId.StoneShovel:
    case ItemId.StoneHoe:
    case ItemId.Furnace:
      return 'bg-[#8c9096]';
    case ItemId.IronOre:
    case ItemId.RawIron:
      return 'bg-[#b39a82]';
    case ItemId.IronIngot:
    case ItemId.Rail:
    case ItemId.Minecart:
    case ItemId.IronShovel:
    case ItemId.IronHoe:
      return 'bg-[#cfd6df]';
    case ItemId.Cushion:
      return 'bg-[#c9473e]';
    case ItemId.OakDoor:
    case ItemId.WoodenShovel:
    case ItemId.WoodenHoe:
    case ItemId.WoodenAxe:
      return 'bg-[#a67c46]';
    case ItemId.StoneAxe:
      return 'bg-[#8c9096]';
    case ItemId.IronAxe:
      return 'bg-[#cfd6df]';
    case ItemId.CoalOre:
    case ItemId.Coal:
      return 'bg-[#2a2e34]';
    case ItemId.Clay:
    case ItemId.Sculpture:
      return 'bg-[#9aa4b2]';
    case ItemId.Wool:
      return 'bg-[#f2f0ea]';
    case ItemId.Bed:
      return 'bg-[#c9473e]';
    case ItemId.Porkchop:
      return 'bg-[#e38a94]';
    case ItemId.CookedPorkchop:
      return 'bg-[#a66d4a]';
    case ItemId.IronHelmet:
    case ItemId.IronChestplate:
    case ItemId.IronLeggings:
    case ItemId.IronBoots:
      return 'bg-[#c2cad6]';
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

function ArmorIcon({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 1.5L2.5 3.6V8.2C2.5 11.4 4.8 13.7 8 14.8C11.2 13.7 13.5 11.4 13.5 8.2V3.6L8 1.5Z"
        fill="rgba(16, 20, 26, 0.85)"
        stroke="rgba(10, 12, 16, 0.95)"
        strokeWidth="1.2"
      />
      {state === 'full' && (
        <path
          d="M8 2.6L3.6 4.3V8.1C3.6 10.6 5.4 12.6 8 13.6C10.6 12.6 12.4 10.6 12.4 8.1V4.3L8 2.6Z"
          fill="#d2dae6"
        />
      )}
      {state === 'half' && (
        <path
          d="M8 2.6L3.6 4.3V8.1C3.6 10.6 5.4 12.6 8 13.6V2.6Z"
          fill="#d2dae6"
        />
      )}
      {state !== 'empty' && (
        <rect x="4.8" y="4.7" width="1.8" height="3.2" fill="rgba(255,255,255,0.55)" />
      )}
    </svg>
  );
}

function DrumstickIcon({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      {/* Bone + meat silhouette */}
      <path
        d="M5.5 2.3C8.2 1.2 12 2.4 13.3 5.2C14.3 7.4 13.3 10.1 11.1 11.2C9.6 11.9 8.1 11.7 7.1 11.1L4.6 13.6C4.2 14.3 3.2 14.5 2.5 14C1.9 13.5 1.9 12.6 2.4 12.1C2 11.4 2.2 10.5 2.9 10.1C3.3 9.9 3.8 9.9 4.2 10.1L5.8 8.5C4.1 6.7 3.8 3.1 5.5 2.3Z"
        fill="rgba(16, 20, 26, 0.85)"
        stroke="rgba(10, 12, 16, 0.95)"
        strokeWidth="1.2"
      />
      {state !== 'empty' && (
        <>
          <path
            d="M6.1 9.6L3.6 12.1C3.3 12.4 3.4 12.9 3.8 13.1C4.1 13.2 4.4 13.1 4.6 12.8L7.1 10.3L6.1 9.6Z"
            fill="#e8e2d4"
          />
          {state === 'full' ? (
            <path
              d="M6.1 3.3C8.2 2.5 11.2 3.4 12.2 5.6C13 7.4 12.2 9.4 10.4 10.3C9 11 7.3 10.5 6.2 9.1C5.1 7.6 4.7 3.9 6.1 3.3Z"
              fill="#b86b35"
            />
          ) : (
            <path
              d="M6.1 3.3C7.2 2.9 8.4 3 9.4 3.5V10.6C8.1 10.7 7 10.1 6.2 9.1C5.1 7.6 4.7 3.9 6.1 3.3Z"
              fill="#b86b35"
            />
          )}
          <ellipse cx="8.2" cy="5.4" rx="1.6" ry="0.9" fill="rgba(255,220,175,0.45)" transform="rotate(-20 8.2 5.4)" />
        </>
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

      {slot.sculptureData && (
        <span
          className="pointer-events-none absolute top-[3px] right-[3px] h-[6px] w-[6px] rounded-full border border-black/80 bg-[#7dd3fc]"
          aria-hidden="true"
        />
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
  hunger = 20,
  maxHunger = 20,
  armorDefense = 0,
}: HotbarProps) {
  const heartCount = Math.floor(maxHealth / 2);
  const drumstickCount = Math.floor(maxHunger / 2);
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
    <div className="pointer-events-auto fixed bottom-3 sm:bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-stretch gap-1.5 max-w-[96vw]">
      {playMode === 'survival' && (
        <div className="flex items-end justify-between gap-3 px-0.5">
          {/* Left: Armor shield bar (when wearing armor) + Health hearts */}
          <div className="flex flex-col items-start gap-1">
            {armorDefense > 0 && (
              <div
                className="flex items-center gap-[3px] sm:gap-[4px]"
                aria-label={`Armor ${armorDefense} of 20`}
              >
                {Array.from({ length: 10 }, (_, i) => {
                  const pts = armorDefense - i * 2;
                  const state: 'full' | 'half' | 'empty' =
                    pts >= 2 ? 'full' : pts === 1 ? 'half' : 'empty';
                  return <ArmorIcon key={i} state={state} />;
                })}
              </div>
            )}
            <div
              className="flex items-center gap-[2px] sm:gap-[3px]"
              aria-label={`Health ${health} of ${maxHealth}`}
            >
              {Array.from({ length: heartCount }, (_, i) => {
                const hp = health - i * 2;
                const state: 'full' | 'half' | 'empty' = hp >= 2 ? 'full' : hp === 1 ? 'half' : 'empty';
                return <HeartIcon key={i} state={state} />;
              })}
            </div>
          </div>

          {/* Right: Hunger drumstick bar (classic Minecraft right-to-left fill) */}
          <div
            className="flex items-center gap-[2px] sm:gap-[3px]"
            aria-label={`Hunger ${hunger} of ${maxHunger}`}
          >
            {Array.from({ length: drumstickCount }, (_, i) => {
              const rev = drumstickCount - 1 - i;
              const val = hunger - rev * 2;
              const state: 'full' | 'half' | 'empty' =
                val >= 2 ? 'full' : val === 1 ? 'half' : 'empty';
              return <DrumstickIcon key={i} state={state} />;
            })}
          </div>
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
