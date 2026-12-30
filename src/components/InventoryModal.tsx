import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import {
  CREATIVE_PALETTE,
  HOTBAR_SIZE,
  InventorySlot,
  ITEM_DEFS,
  ItemId,
  PlayMode,
} from '../voxel/constants';
import { ItemIcons } from '../voxel/textures';
import { BlockSlotGlyph } from './Hotbar';

interface InventoryModalProps {
  playMode: PlayMode;
  slots: Array<InventorySlot | null>;
  selectedSlot: number;
  craftGrid: Array<InventorySlot | null>;
  craftGridSize: 2 | 3;
  craftResult: InventorySlot | null;
  heldStack: InventorySlot | null;
  icons: ItemIcons;
  onClose: () => void;
  onDropHeld: () => void;
  onClickSlot: (index: number, rightClick: boolean, shiftClick: boolean) => void;
  onClickCraftSlot: (index: number, rightClick: boolean) => void;
  onClickCraftOutput: (shiftClick: boolean) => void;
}

export function InventoryModal({
  playMode,
  slots,
  selectedSlot,
  craftGrid,
  craftGridSize,
  craftResult,
  heldStack,
  icons,
  onClose,
  onDropHeld,
  onClickSlot,
  onClickCraftSlot,
  onClickCraftOutput,
}: InventoryModalProps) {
  const backpackSlots = slots.slice(HOTBAR_SIZE);
  const hotbarSlots = slots.slice(0, HOTBAR_SIZE);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#0b131e]/50 p-3 sm:p-6"
      onClick={() => {
        if (heldStack) {
          onDropHeld();
        } else {
          onClose();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (heldStack) onDropHeld();
      }}
    >
      <div
        className="animate-fade-up flex max-h-[90vh] w-full max-w-[520px] flex-col gap-3 overflow-y-auto border-2 border-[#0e1014]/95 bg-[#1c2129]/96 p-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold tracking-tight">
            {craftGridSize === 3 ? 'Crafting Table' : 'Inventory'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center border border-white/15 bg-white/8 text-white/80 hover:bg-white/18 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Pure Manual Crafting Grid (no suggestions/quick-fill) */}
        <div className="flex items-center justify-center gap-4 border border-white/10 bg-[#10141a]/80 p-4">
          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${craftGridSize}, minmax(0, 1fr))`,
            }}
          >
            {craftGrid.map((slot, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Crafting slot ${idx + 1}`}
                onClick={() => onClickCraftSlot(idx, false)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onClickCraftSlot(idx, true);
                }}
                className="relative flex h-[44px] w-[44px] items-center justify-center border border-[#4a5059]/75 bg-[#181d24] shadow-[inset_2px_2px_0_rgba(0,0,0,0.6),inset_-1px_-1px_0_rgba(255,255,255,0.08)] hover:bg-[#2a313b]"
              >
                {slot && (
                  <BlockSlotGlyph slot={slot} icons={icons} showCount={true} sizeClass="h-8 w-8" />
                )}
              </button>
            ))}
          </div>

          <ArrowRight className="h-5 w-5 shrink-0 text-white/55" aria-hidden="true" />

          <button
            type="button"
            aria-label="Crafting output"
            onClick={(e) => onClickCraftOutput(e.shiftKey)}
            className={`relative flex h-[54px] w-[54px] items-center justify-center border-2 transition-colors ${
              craftResult
                ? 'border-[#e8c37a] bg-[#2a3038] hover:bg-[#353d47]'
                : 'cursor-default border-[#4a5059]/75 bg-[#12161c]'
            }`}
          >
            {craftResult && (
              <BlockSlotGlyph
                slot={craftResult}
                icons={icons}
                showCount={true}
                sizeClass="h-9 w-9"
              />
            )}
          </button>
        </div>

        {/* 27-Slot Backpack */}
        <div className="flex flex-col gap-1 border border-white/10 bg-[#10141a]/80 p-1.5">
          <div className="grid grid-cols-9 gap-[2px]">
            {backpackSlots.map((slot, offset) => {
              const index = HOTBAR_SIZE + offset;
              return (
                <button
                  key={index}
                  type="button"
                  aria-label={`Inventory slot ${index + 1}`}
                  onClick={(e) => onClickSlot(index, false, e.shiftKey)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    onClickSlot(index, true, e.shiftKey);
                  }}
                  className="relative flex h-[42px] w-full items-center justify-center border border-[#4a5059]/65 bg-[#181d24] shadow-[inset_2px_2px_0_rgba(0,0,0,0.55),inset_-1px_-1px_0_rgba(255,255,255,0.08)] hover:bg-[#2a313b] sm:h-[46px]"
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

          {/* 9-Slot Hotbar mirror */}
          <div className="mt-1.5 grid grid-cols-9 gap-[2px]">
            {hotbarSlots.map((slot, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Hotbar slot ${index + 1}`}
                onClick={(e) => onClickSlot(index, false, e.shiftKey)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onClickSlot(index, true, e.shiftKey);
                }}
                className={`relative flex h-[42px] w-full items-center justify-center sm:h-[46px] ${
                  selectedSlot === index
                    ? 'z-10 bg-[#8b8f96]/30 ring-2 ring-[#f2f4f7]'
                    : 'border border-[#4a5059]/65 bg-[#181d24] shadow-[inset_2px_2px_0_rgba(0,0,0,0.55),inset_-1px_-1px_0_rgba(255,255,255,0.08)] hover:bg-[#2a313b]'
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
            ))}
          </div>
        </div>

        <p className="text-center text-[11px] text-white/60">
          Shift-click to quick-move · Right-click to split ·{' '}
          <kbd className="font-mono text-white/90">Q</kbd> to drop held stack
        </p>
      </div>
    </div>
  );
}

interface CreativeMenuModalProps {
  slots: Array<InventorySlot | null>;
  selectedSlot: number;
  heldStack: InventorySlot | null;
  icons: ItemIcons;
  onClose: () => void;
  onDropHeld: () => void;
  onPickCreativeItem: (itemId: ItemId) => void;
  onClickSlot: (index: number, rightClick: boolean, shiftClick: boolean) => void;
}

export function CreativeMenuModal({
  slots,
  selectedSlot,
  heldStack,
  icons,
  onClose,
  onDropHeld,
  onPickCreativeItem,
  onClickSlot,
}: CreativeMenuModalProps) {
  const hotbarSlots = slots.slice(0, HOTBAR_SIZE);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#0b131e]/50 p-3 sm:p-6"
      onClick={() => {
        if (heldStack) {
          onDropHeld();
        } else {
          onClose();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (heldStack) onDropHeld();
      }}
    >
      <div
        className="animate-fade-up flex max-h-[90vh] w-full max-w-[540px] flex-col gap-3 overflow-y-auto border-2 border-[#0e1014]/95 bg-[#1c2129]/96 p-4 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold tracking-tight">Creative Menu</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center border border-white/15 bg-white/8 text-white/80 hover:bg-white/18 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* All Creative blocks, slabs, stairs, tools & signs */}
        <div className="grid grid-cols-5 gap-1.5 border border-white/10 bg-[#10141a]/80 p-2.5 sm:grid-cols-6">
          {CREATIVE_PALETTE.map((itemId) => (
            <button
              key={itemId}
              type="button"
              title={ITEM_DEFS[itemId].name}
              onClick={() => onPickCreativeItem(itemId)}
              className="group flex flex-col items-center gap-1 border border-[#4a5059]/65 bg-[#181d24] p-2 shadow-[inset_2px_2px_0_rgba(0,0,0,0.55),inset_-1px_-1px_0_rgba(255,255,255,0.08)] hover:border-white/40 hover:bg-[#2a313b]"
            >
              <BlockSlotGlyph
                slot={{ itemId, count: 1 }}
                icons={icons}
                showCount={false}
                sizeClass="h-8 w-8"
              />
              <span className="w-full truncate text-center text-[10px] font-medium text-white/75 group-hover:text-white">
                {ITEM_DEFS[itemId].name}
              </span>
            </button>
          ))}
        </div>

        {/* 9-Slot Hotbar target strip */}
        <div className="border border-white/10 bg-[#10141a]/80 p-1.5">
          <div className="grid grid-cols-9 gap-[2px]">
            {hotbarSlots.map((slot, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Hotbar slot ${index + 1}`}
                onClick={(e) => onClickSlot(index, false, e.shiftKey)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  onClickSlot(index, true, e.shiftKey);
                }}
                className={`relative flex h-[44px] w-full items-center justify-center ${
                  selectedSlot === index
                    ? 'z-10 bg-[#8b8f96]/30 ring-2 ring-[#f2f4f7]'
                    : 'border border-[#4a5059]/65 bg-[#181d24] shadow-[inset_2px_2px_0_rgba(0,0,0,0.55),inset_-1px_-1px_0_rgba(255,255,255,0.08)] hover:bg-[#2a313b]'
                }`}
              >
                {slot && (
                  <BlockSlotGlyph
                    slot={slot}
                    icons={icons}
                    showCount={false}
                    sizeClass="h-8 w-8"
                  />
                )}
              </button>
            ))}
          </div>
        </div>

        <p className="text-center text-[11px] text-white/60">
          Pick an item and click a hotbar slot · <kbd className="font-mono text-white/90">B</kbd> or{' '}
          <kbd className="font-mono text-white/90">Esc</kbd> to close
        </p>
      </div>
    </div>
  );
}

interface SignEditorModalProps {
  signKey: string;
  initialLines: [string, string, string, string];
  onSave: (lines: [string, string, string, string]) => void;
  onCancel: () => void;
}

export function SignEditorModal({ signKey, initialLines, onSave, onCancel }: SignEditorModalProps) {
  const [lines, setLines] = useState<[string, string, string, string]>(() => [...initialLines]);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const initialLinesRef = useRef(initialLines);
  initialLinesRef.current = initialLines;

  // Reset and focus ONLY when editing a different sign (never on periodic HUD ticks)
  useEffect(() => {
    setLines([...initialLinesRef.current]);
    const t = window.setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 20);
    return () => window.clearTimeout(t);
  }, [signKey]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave(lines);
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0b131e]/55 p-4">
      <form
        onSubmit={handleSubmit}
        className="animate-fade-up flex w-full max-w-sm flex-col items-center gap-4 border-2 border-[#0e1014]/95 bg-[#1c2129]/95 p-5 text-white shadow-2xl"
      >
        <h2 className="font-display text-lg font-bold tracking-tight">Edit Sign Message</h2>

        {/* Authentic oak plank board */}
        <div
          className="flex w-full flex-col gap-1 border-4 border-[#6f4e2b] bg-[#b98d52] p-3 shadow-inner"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,0,0,0.04) 0px, rgba(0,0,0,0.04) 2px, transparent 2px, transparent 16px)',
          }}
        >
          {[0, 1, 2, 3].map((row) => (
            <input
              key={row}
              ref={(el) => {
                inputRefs.current[row] = el;
              }}
              type="text"
              maxLength={18}
              value={lines[row]}
              onChange={(e) => {
                const next = [...lines] as [string, string, string, string];
                next[row] = e.target.value;
                setLines(next);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && row < 3) {
                  e.preventDefault();
                  inputRefs.current[row + 1]?.focus();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onSave(lines);
                }
              }}
              aria-label={`Sign line ${row + 1}`}
              placeholder={row === 0 ? 'Write text...' : ''}
              className="w-full bg-transparent px-1 py-0.5 text-center font-mono text-base font-bold text-[#20160e] placeholder:text-[#5c4022]/55 focus:bg-white/20 focus:outline-none"
            />
          ))}
        </div>

        <div className="flex w-full gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 border border-white/15 bg-white/8 px-4 py-2.5 text-sm font-medium text-white/85 transition-colors hover:bg-white/16"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-[1.6] bg-[#3c9d4a] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#46ad55]"
          >
            Done
          </button>
        </div>
      </form>
    </div>
  );
}
