import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { BambooRunEngine } from './engine';
import {
  readHighScore,
  readMuted,
  writeMuted,
  type BambooRunHudSnapshot,
} from './types';

export function BambooRunGame() {
  const { isDark } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BambooRunEngine | null>(null);
  const isDarkRef = useRef(isDark);
  const [muted, setMuted] = useState<boolean>(readMuted);
  const mutedRef = useRef(muted);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [hud, setHud] = useState<BambooRunHudSnapshot>(() => ({
    phase: 'READY',
    score: 0,
    highScore: readHighScore(),
    distanceMeters: 0,
    multiplier: 1,
    shootsCollected: 0,
    hasShield: false,
    chaseLead: 0.65,
    isNewBest: false,
  }));

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new BambooRunEngine(canvas, {
      onHudUpdate: setHud,
      getIsDark: () => isDarkRef.current,
      getIsMuted: () => mutedRef.current,
    });
    engineRef.current = engine;
    engine.startLoop();

    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new ResizeObserver(() => engine.resize());
      resizeObserver.observe(canvas.parentElement);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;

      const key = e.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        engine.moveLeft();
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        engine.moveRight();
      } else if (key === 'arrowup' || key === 'w' || key === ' ') {
        e.preventDefault();
        engine.jump();
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        engine.slide();
      } else if (key === 'p' || key === 'escape') {
        e.preventDefault();
        engine.togglePause();
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      resizeObserver?.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      writeMuted(next);
      return next;
    });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !touch || !engineRef.current) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 26) return;

    if (absX > absY) {
      if (dx < 0) engineRef.current.moveLeft();
      else engineRef.current.moveRight();
    } else if (dy < 0) {
      engineRef.current.jump();
    } else {
      engineRef.current.slide();
    }
  };

  const dangerPercent = Math.round((1 - hud.chaseLead) * 100);

  return (
    <div className="space-y-4">
      {/* Main Canvas Arena */}
      <div
        className="relative h-[420px] w-full touch-none overflow-hidden rounded-2xl border border-emerald-500/30 bg-[#0d2217] shadow-elevated sm:h-[500px] lg:h-[540px]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        data-bamboo-run-phase={hud.phase}
      >
        <canvas
          ref={canvasRef}
          aria-label="Bamboo Run endless runner game"
          className="block h-full w-full"
        />

        {/* Top HUD Overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-xl border border-white/20 bg-black/55 px-3 py-1.5 text-white backdrop-blur-md">
              <p className="text-[10px] font-medium uppercase tracking-wider text-emerald-300">
                Score
              </p>
              <p className="font-mono text-lg font-bold leading-tight tabular-nums">
                {hud.score}
              </p>
            </div>

            <div className="rounded-xl border border-white/20 bg-black/55 px-3 py-1.5 text-white backdrop-blur-md">
              <p className="text-[10px] font-medium uppercase tracking-wider text-amber-300">
                Best
              </p>
              <p className="flex items-center gap-1 font-mono text-lg font-bold leading-tight tabular-nums">
                <Trophy className="size-3.5 text-amber-400" aria-hidden="true" />
                {hud.highScore}
              </p>
            </div>

            {hud.multiplier > 1 && (
              <div className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/85 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
                <Sparkles className="size-3" aria-hidden="true" />
                {hud.multiplier}x
              </div>
            )}

            {hud.hasShield && (
              <div className="inline-flex items-center gap-1 rounded-full border border-emerald-300/60 bg-emerald-600/85 px-2.5 py-1 text-xs font-bold text-white shadow-sm">
                <Shield className="size-3" aria-hidden="true" />
                Shield
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {hud.phase === 'PLAYING' && (
              <div className="hidden items-center gap-2 rounded-xl border border-white/20 bg-black/55 px-3 py-2 text-white backdrop-blur-md sm:flex">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                  Panda
                </span>
                <div className="h-2 w-20 overflow-hidden rounded-full bg-white/20">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-200',
                      dangerPercent > 65 ? 'bg-red-400' : dangerPercent > 35 ? 'bg-amber-400' : 'bg-emerald-400',
                    )}
                    style={{ width: `${Math.max(12, dangerPercent)}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute game audio' : 'Mute game audio'}
              className="inline-flex size-9 items-center justify-center rounded-xl border border-white/20 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75"
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>

            {(hud.phase === 'PLAYING' || hud.phase === 'PAUSED') && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                aria-label={hud.phase === 'PAUSED' ? 'Resume game' : 'Pause game'}
                className="inline-flex size-9 items-center justify-center rounded-xl border border-white/20 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75"
              >
                {hud.phase === 'PAUSED' ? (
                  <Play className="size-4" />
                ) : (
                  <Pause className="size-4" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Ready Overlay */}
        {hud.phase === 'READY' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 p-6 text-center backdrop-blur-[2px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/40 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-100">
              Study Break Mini-Game
            </span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white drop-shadow sm:text-4xl">
              Bamboo Run
            </h2>
            <p className="mt-2 max-w-md text-sm text-emerald-50/90">
              Outrun Roadcode&apos;s playful panda through the bamboo jungle! Jump logs, slide under gates, dodge boulders, and grab golden scrolls.
            </p>
            <Button
              variant="gradient"
              size="lg"
              onClick={() => engineRef.current?.startGame()}
              className="mt-5 gap-2 shadow-elevated"
            >
              <Play className="size-4" aria-hidden="true" />
              Start Running
            </Button>
          </div>
        )}

        {/* Paused Overlay */}
        {hud.phase === 'PAUSED' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 p-6 text-center backdrop-blur-sm">
            <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
            <div className="mt-4 flex gap-3">
              <Button
                variant="gradient"
                onClick={() => engineRef.current?.togglePause()}
                className="gap-2"
              >
                <Play className="size-4" aria-hidden="true" />
                Resume
              </Button>
              <Button
                variant="outline"
                onClick={() => engineRef.current?.startGame()}
                className="gap-2 border-white/30 bg-white/10 text-white hover:bg-white/20"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Restart
              </Button>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {hud.phase === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 p-6 text-center backdrop-blur-sm">
            <span className="rounded-full border border-amber-300/50 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-200">
              {hud.isNewBest ? 'New High Score!' : 'Caught by the Panda!'}
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-white">
              {hud.score} pts
            </h2>
            <div className="mt-3 flex flex-wrap justify-center gap-4 text-xs text-emerald-100/90">
              <span>Distance: {hud.distanceMeters}m</span>
              <span>Shoots: {hud.shootsCollected}</span>
              <span>Best: {hud.highScore}</span>
            </div>
            <Button
              variant="gradient"
              size="lg"
              onClick={() => engineRef.current?.startGame()}
              className="mt-5 gap-2"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Play Again
            </Button>
          </div>
        )}
      </div>

      {/* Touch Controls for Mobile / Tablet */}
      <div className="flex items-center justify-center gap-2 sm:hidden">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Move left"
          onClick={() => engineRef.current?.moveLeft()}
          className="size-12 rounded-xl"
        >
          <ArrowLeft className="size-5" />
        </Button>
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Jump"
            onClick={() => engineRef.current?.jump()}
            className="size-12 rounded-xl"
          >
            <ArrowUp className="size-5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Slide"
            onClick={() => engineRef.current?.slide()}
            className="size-12 rounded-xl"
          >
            <ArrowDown className="size-5" />
          </Button>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Move right"
          onClick={() => engineRef.current?.moveRight()}
          className="size-12 rounded-xl"
        >
          <ArrowRight className="size-5" />
        </Button>
      </div>
    </div>
  );
}
