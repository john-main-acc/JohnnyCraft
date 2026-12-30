import { useRef, useState } from 'react';
import { Backpack, ArrowDown, ArrowUp, Hammer, Hand } from 'lucide-react';

interface TouchControlsProps {
  crouching: boolean;
  onMoveVector: (forward: number, right: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onJumpChange: (held: boolean) => void;
  onToggleCrouch: () => void;
  onBreakChange: (held: boolean) => void;
  onUseAction: () => void;
  onOpenInventory: () => void;
}

/**
 * Mobile/tablet-exclusive virtual touch controls (joystick, look pad, jump, crouch, break, place/use, inventory).
 * Never rendered on desktop mouse/keyboard devices.
 */
export function TouchControls({
  crouching,
  onMoveVector,
  onLookDelta,
  onJumpChange,
  onToggleCrouch,
  onBreakChange,
  onUseAction,
  onOpenInventory,
}: TouchControlsProps) {
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [breaking, setBreaking] = useState(false);

  const MAX_RADIUS = 40;

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const scale = dist > MAX_RADIUS ? MAX_RADIUS / dist : 1;
    const ox = dx * scale;
    const oy = dy * scale;
    setKnobOffset({ x: ox, y: oy });
    onMoveVector(-oy / MAX_RADIUS, ox / MAX_RADIUS);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMoveVector(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none touch-none">
      {/* Right-side invisible touch-drag camera look pad */}
      <div
        className="pointer-events-auto absolute top-14 right-0 bottom-24 left-[36%]"
        onPointerDown={(e) => {
          if (lookPointerId.current !== null) return;
          lookPointerId.current = e.pointerId;
          lookLast.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lookLast.current.x;
          const dy = e.clientY - lookLast.current.y;
          lookLast.current = { x: e.clientX, y: e.clientY };
          onLookDelta(dx, dy);
        }}
        onPointerUp={(e) => {
          if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
        }}
        onPointerCancel={(e) => {
          if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
        }}
        aria-hidden="true"
      />

      {/* Left-bottom virtual movement thumbstick */}
      <div
        className="pointer-events-auto fixed bottom-24 left-5 flex h-[112px] w-[112px] items-center justify-center rounded-full border-2 border-white/28 bg-[#0e141c]/42 shadow-lg touch-none"
        onPointerDown={(e) => {
          e.stopPropagation();
          if (joyPointerId.current !== null) return;
          const rect = e.currentTarget.getBoundingClientRect();
          joyCenter.current = {
            x: rect.left + rect.width * 0.5,
            y: rect.top + rect.height * 0.5,
          };
          joyPointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (joyPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (joyPointerId.current !== e.pointerId) return;
          e.stopPropagation();
          resetJoystick();
        }}
        onPointerCancel={(e) => {
          if (joyPointerId.current !== e.pointerId) return;
          resetJoystick();
        }}
        aria-label="Movement joystick"
      >
        {/* Crosshair guide ticks */}
        <span className="h-14 w-[2px] rounded-full bg-white/15" aria-hidden="true" />
        <span className="absolute h-[2px] w-14 rounded-full bg-white/15" aria-hidden="true" />
        {/* Thumb knob */}
        <span
          className="absolute h-11 w-11 rounded-full border-2 border-white/60 bg-white/30 shadow-md"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          aria-hidden="true"
        />
      </div>

      {/* Right-bottom action cluster (Jump, Crouch, Break, Use/Place, Inventory) */}
      <div className="pointer-events-auto fixed right-4 bottom-24 flex flex-col items-end gap-2.5 touch-none">
        <div className="flex items-center gap-2.5">
          {/* Hold to Break / Attack */}
          <button
            type="button"
            aria-label="Break or attack"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setBreaking(true);
              onBreakChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setBreaking(false);
              onBreakChange(false);
            }}
            onPointerCancel={() => {
              setBreaking(false);
              onBreakChange(false);
            }}
            className={`flex h-14 w-14 items-center justify-center rounded-full border-2 shadow-lg active:scale-95 ${
              breaking
                ? 'border-[#ff8a8a] bg-[#b83737]/75 text-white'
                : 'border-white/35 bg-[#10161e]/55 text-white/90'
            }`}
          >
            <Hammer className="h-6 w-6" aria-hidden="true" />
          </button>

          {/* Tap to Place / Interact / Eat */}
          <button
            type="button"
            aria-label="Place or interact"
            onPointerDown={(e) => {
              e.stopPropagation();
              onUseAction();
            }}
            className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/35 bg-[#10161e]/55 text-white/90 shadow-lg active:scale-95 active:bg-[#3c9d4a]/70"
          >
            <Hand className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Inventory shortcut button */}
          <button
            type="button"
            aria-label="Open inventory"
            onPointerDown={(e) => {
              e.stopPropagation();
              onOpenInventory();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/30 bg-[#10161e]/55 text-white/90 shadow-lg active:scale-95"
          >
            <Backpack className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Crouch toggle */}
          <button
            type="button"
            aria-label="Toggle crouch"
            aria-pressed={crouching}
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleCrouch();
            }}
            className={`flex h-12 w-12 items-center justify-center rounded-full border-2 shadow-lg active:scale-95 ${
              crouching
                ? 'border-[#8be397] bg-[#2a5d34]/80 text-white'
                : 'border-white/30 bg-[#10161e]/55 text-white/90'
            }`}
          >
            <ArrowDown className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Hold to Jump */}
          <button
            type="button"
            aria-label="Jump"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onJumpChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onJumpChange(false);
            }}
            onPointerCancel={() => onJumpChange(false)}
            className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/40 bg-[#10161e]/60 text-white shadow-lg active:scale-95 active:bg-white/35"
          >
            <ArrowUp className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
