import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Eye, Flashlight, Hand, Radar, RotateCcw, Zap, ZoomIn, ZoomOut } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprintChange: (active: boolean) => void;
  onJump: () => void;
  onAction: () => void;
  onScanner: () => void;
  onFlashlight: () => void;
  onToggleCamera: () => void;
  onZoomDelta: (delta: number) => void;
  onResetThirdPerson: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  onMove,
  onLookDelta,
  onSprintChange,
  onJump,
  onAction,
  onScanner,
  onFlashlight,
  onToggleCamera,
  onZoomDelta,
  onResetThirdPerson,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);

  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const onSprintChangeRef = useRef(onSprintChange);
  onSprintChangeRef.current = onSprintChange;

  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });

  const activeLookPointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDist = useRef<number | null>(null);
  const lastTouchActionMs = useRef<Record<string, number>>({});

  const maxRadius = 36;

  // Reset only when MobileControls unmounts (NOT on every HUD update!)
  useEffect(() => {
    return () => {
      onMoveRef.current(0, 0);
      onSprintChangeRef.current(false);
    };
  }, []);

  useEffect(() => {
    if (
      hud.phase === 'gameover' ||
      hud.phase === 'paused' ||
      hud.phase === 'victory' ||
      (hud.phase === 'cutscene' && !hud.cutsceneInteractive)
    ) {
      joyPointerId.current = null;
      activeLookPointers.current.clear();
      lastPinchDist.current = null;
      setJoyActive(false);
      setKnobOffset({ x: 0, y: 0 });
      setSprintLocked(false);
      onMoveRef.current(0, 0);
      onSprintChangeRef.current(false);
    }
  }, [hud.phase, hud.cutsceneInteractive]);

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxRadius, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 0 ? Math.sin(angle) * clampedDist : 0;
    setKnobOffset({ x: kx, y: ky });
    onMoveRef.current(kx / maxRadius, -ky / maxRadius);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onMoveRef.current(0, 0);
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerId.current !== null && joyPointerId.current !== e.pointerId) return;
    const rect = joyRef.current?.getBoundingClientRect();
    if (!rect) return;
    joyPointerId.current = e.pointerId;
    joyCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    setJoyActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture restrictions
    }
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    resetJoystick();
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    activeLookPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeLookPointers.current.size === 2) {
      const pts = Array.from(activeLookPointers.current.values());
      lastPinchDist.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    } else if (activeLookPointers.current.size < 2) {
      lastPinchDist.current = null;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = activeLookPointers.current.get(e.pointerId);
    if (!prev) return;
    e.stopPropagation();
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    activeLookPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activeLookPointers.current.size >= 2 && hud.cameraMode === 'tactical') {
      const pts = Array.from(activeLookPointers.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (lastPinchDist.current !== null) {
        const pinchDelta = dist - lastPinchDist.current;
        if (Math.abs(pinchDelta) > 0.5) {
          onZoomDelta(-pinchDelta * 0.0042);
        }
      }
      lastPinchDist.current = dist;
      return;
    }

    onLookDelta(dx * 1.35, dy * 1.15);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeLookPointers.current.has(e.pointerId)) return;
    e.stopPropagation();
    activeLookPointers.current.delete(e.pointerId);
    if (activeLookPointers.current.size < 2) {
      lastPinchDist.current = null;
    }
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const toggleSprint = () => {
    const next = !sprintLocked;
    setSprintLocked(next);
    onSprintChangeRef.current(next);
  };

  const bindTouchButton = (key: string, handler: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (e.pointerType !== 'mouse') {
        e.preventDefault();
        lastTouchActionMs.current[key] = performance.now();
        handler();
      }
    },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const last = lastTouchActionMs.current[key] ?? 0;
      if (performance.now() - last < 450) return;
      handler();
    },
  });

  const hideActionControls = hud.phase === 'cutscene' && !hud.cutsceneInteractive;
  const showScanner =
    hud.phase === 'exploring' &&
    (hud.chapter === 1 ||
      hud.chapter === 3 ||
      hud.chapter === 5 ||
      hud.chapter === 6 ||
      hud.chapter === 7 ||
      hud.chapter === 8);
  const canInteractPrompt = hud.phase === 'exploring' && Boolean(hud.nearbyPrompt);

  return (
    <>
      {/* Full-Viewport Multi-Touch Camera Look Surface (sits below HUD & controls) */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        aria-label="시점 회전 터치 영역"
        className="fixed inset-0 z-[5] touch-none select-none"
      />

      {!hideActionControls && (
        <>
          {/* Bottom-Left Virtual Analog Joystick (expanded outer touch pad prevents accidental look swipes) */}
          <div
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            className="fixed bottom-2 sm:bottom-3 left-1 sm:left-2 z-15 p-3.5 flex flex-col items-center gap-1.5 pointer-events-auto touch-none select-none"
          >
            <div
              ref={joyRef}
              aria-label="이동 조이스틱"
              className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-colors pointer-events-none ${
                joyActive
                  ? 'bg-[#0e151d]/78 shadow-[0_0_24px_rgba(251,191,36,0.24)]'
                  : 'bg-[#0b1016]/62'
              }`}
            >
              {/* Subtle directional guides */}
              <span className="absolute top-1.5 text-[9px] font-mono-num text-white/35">W</span>
              <span className="absolute bottom-1.5 text-[9px] font-mono-num text-white/35">S</span>
              <span className="absolute left-2 text-[9px] font-mono-num text-white/35">A</span>
              <span className="absolute right-2 text-[9px] font-mono-num text-white/35">D</span>

              {/* Movable Thumb Knob */}
              <div
                className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full shadow-lg pointer-events-none ${
                  joyActive
                    ? 'bg-amber-400/95'
                    : 'bg-slate-200/80'
                }`}
                style={{
                  transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
                }}
              />
            </div>
          </div>

          {/* Bottom-Right Thumb Cluster (instant touch activation, multi-touch safe) */}
          <div className="fixed bottom-4 sm:bottom-5 right-3 sm:right-4 z-15 flex items-end gap-2 sm:gap-2.5 pointer-events-auto touch-none select-none">
            {/* Secondary Utility Column */}
            <div className="flex flex-col items-end gap-1.5 sm:gap-2">
              {hud.cameraMode === 'tactical' && (
                <div className="flex items-center gap-1 bg-[#0e1318]/86 rounded-xl p-1">
                  <button
                    type="button"
                    {...bindTouchButton('zoom_out', () => onZoomDelta(0.16))}
                    aria-label="3인칭 시점 축소"
                    className="w-9 h-8 rounded-lg bg-[#161e28] active:scale-95 text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    {...bindTouchButton('zoom_in', () => onZoomDelta(-0.16))}
                    aria-label="3인칭 시점 확대"
                    className="w-9 h-8 rounded-lg bg-[#161e28] active:scale-95 text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    {...bindTouchButton('cam_reset', onResetThirdPerson)}
                    aria-label="3인칭 시점 초기화"
                    className="w-9 h-8 rounded-lg bg-[#161e28] active:scale-95 text-amber-300 flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-center gap-1.5 sm:gap-2">
                {showScanner && (
                  <button
                    type="button"
                    {...bindTouchButton('scanner', onScanner)}
                    aria-label="스캐너"
                    className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-transform cursor-pointer ${
                      hud.scannerCooldown > 0
                        ? 'bg-[#0e1318]/85 text-slate-500'
                        : 'bg-[#0e1e29]/90 text-cyan-200'
                    }`}
                  >
                    <Radar className="w-4 h-4" />
                    <span className="text-[10px] font-mono-num font-bold leading-none">
                      {hud.scannerCooldown > 0 ? `${hud.scannerCooldown}s` : '스캔'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  {...bindTouchButton('flashlight', onFlashlight)}
                  aria-label="손전등"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#0e1318]/88 active:scale-95 transition-transform flex flex-col items-center justify-center gap-0.5 text-amber-100 cursor-pointer"
                >
                  <Flashlight className="w-4 h-4 text-amber-300" />
                  <span className="text-[10px] font-semibold leading-none">
                    손전등
                  </span>
                </button>

                <button
                  type="button"
                  {...bindTouchButton('camera', onToggleCamera)}
                  aria-label="시점 전환"
                  className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#0e1318]/88 active:scale-95 transition-transform flex flex-col items-center justify-center gap-0.5 text-slate-100 cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-sky-300" />
                  <span className="text-[10px] font-semibold leading-none">
                    {hud.cameraMode === 'visor' ? '1인칭' : '3인칭'}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  {...bindTouchButton('sprint', toggleSprint)}
                  aria-label="달리기 토글"
                  className={`h-11 sm:h-12 px-3 sm:px-3.5 rounded-xl active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    sprintLocked
                      ? 'bg-cyan-500/90 text-[#06131a] font-extrabold shadow-[0_0_16px_rgba(34,211,238,0.45)]'
                      : 'bg-[#0e1318]/88 text-slate-200 font-semibold'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  <span className="text-xs">
                    {sprintLocked ? '질주 ON' : '달리기'}
                  </span>
                </button>

                <button
                  type="button"
                  {...bindTouchButton('jump', onJump)}
                  aria-label="점프"
                  className="h-11 sm:h-12 px-3 sm:px-3.5 rounded-xl bg-[#131d29]/90 active:bg-sky-400 active:text-[#07111a] active:scale-95 text-sky-200 font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4" />
                  <span className="text-xs">점프</span>
                </button>
              </div>
            </div>

            {/* Primary Interact Action Button */}
            <button
              type="button"
              {...bindTouchButton('action', onAction)}
              aria-label="상호작용"
              className={`w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl active:scale-95 text-[#0d1012] font-extrabold transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                canInteractPrompt
                  ? 'bg-amber-400 shadow-[0_0_26px_rgba(251,191,36,0.65)] scale-[1.04]'
                  : 'bg-amber-500 active:bg-amber-400 shadow-[0_6px_22px_rgba(245,158,11,0.38)]'
              }`}
            >
              <Hand className="w-6 h-6" />
              <span className="text-[11px] font-bold leading-none">상호작용</span>
            </button>
          </div>
        </>
      )}
    </>
  );
};
