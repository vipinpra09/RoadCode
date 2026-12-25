import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Heart,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../../hooks/useTheme';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { BambooRunEngine } from './engine';
import { BambooRunEngine3D, isWebGLAvailable } from './three/engine3d';

type ActiveBambooEngine = BambooRunEngine | BambooRunEngine3D;
import {
  readAmbienceMuted,
  readHighScore,
  readMuted,
  readQuality,
  readUnlockedAchievements,
  writeAmbienceMuted,
  writeMuted,
  writeQuality,
  type BambooRunHudSnapshot,
  type GraphicsQuality,
  type PowerUpKind,
} from './types';

const POWERUP_META: Record<PowerUpKind, { label: string; colorClass: string }> = {
  magnet: { label: 'Magnet', colorClass: 'border-blue-300/60 bg-blue-600/85' },
  double_score: { label: '2x Score', colorClass: 'border-amber-300/60 bg-amber-600/85' },
  speed_boost: { label: 'Dash', colorClass: 'border-pink-300/60 bg-pink-600/85' },
  invincibility: { label: 'Invincible', colorClass: 'border-yellow-300/60 bg-yellow-600/85' },
  glider: { label: 'Glider', colorClass: 'border-teal-300/60 bg-teal-600/85' },
};

export function BambooRunGame() {
  const { isDark } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ActiveBambooEngine | null>(null);
  const [rendererMode, setRendererMode] = useState<'3D' | '2D'>('3D');
  const isDarkRef = useRef(isDark);
  const [muted, setMuted] = useState<boolean>(readMuted);
  const mutedRef = useRef(muted);
  const [ambienceMuted, setAmbienceMuted] = useState<boolean>(readAmbienceMuted);
  const ambienceMutedRef = useRef(ambienceMuted);
  const [quality, setQuality] = useState<GraphicsQuality>(readQuality);
  const qualityRef = useRef(quality);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [hud, setHud] = useState<BambooRunHudSnapshot>(() => ({
    phase: 'READY',
    score: 0,
    highScore: readHighScore(),
    distanceMeters: 0,
    multiplier: 1,
    shootsCollected: 0,
    collectStreak: 0,
    hasShield: false,
    revivesLeft: 1,
    chaseLead: 0.68,
    pandaMood: 'calm',
    biomeId: 'bamboo_forest',
    biomeName: 'Bamboo Forest',
    activePowerUps: [],
    milestoneText: null,
    achievementToast: null,
    unlockedAchievements: readUnlockedAchievements(),
    isNewBest: false,
  }));

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    mutedRef.current = muted;
    engineRef.current?.syncAmbience();
  }, [muted]);

  useEffect(() => {
    ambienceMutedRef.current = ambienceMuted;
    engineRef.current?.syncAmbience();
  }, [ambienceMuted]);

  useEffect(() => {
    qualityRef.current = quality;
    engineRef.current?.resize();
  }, [quality]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const callbacks = {
      onHudUpdate: setHud,
      getIsDark: () => isDarkRef.current,
      getIsMuted: () => mutedRef.current,
      getAmbienceMuted: () => ambienceMutedRef.current,
      getQuality: () => qualityRef.current,
    };

    let engine: ActiveBambooEngine;
    if (isWebGLAvailable()) {
      try {
        engine = new BambooRunEngine3D(canvas, callbacks);
        setRendererMode('3D');
      } catch {
        engine = new BambooRunEngine(canvas, callbacks);
        setRendererMode('2D');
      }
    } else {
      engine = new BambooRunEngine(canvas, callbacks);
      setRendererMode('2D');
    }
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

  const toggleAmbience = () => {
    setAmbienceMuted((prev) => {
      const next = !prev;
      writeAmbienceMuted(next);
      return next;
    });
  };

  const toggleQuality = () => {
    setQuality((prev) => {
      const next: GraphicsQuality = prev === 'high' ? 'low' : 'high';
      writeQuality(next);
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
      <div
        className="relative h-[430px] w-full touch-none overflow-hidden rounded-2xl border border-emerald-500/30 bg-[#0d2217] shadow-elevated sm:h-[520px] lg:h-[560px]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        data-bamboo-run-phase={hud.phase}
        data-bamboo-run-biome={hud.biomeId}
      >
        <canvas
          ref={canvasRef}
          aria-label="Bamboo Run endless runner game"
          className="block h-full w-full"
        />

        {/* Top HUD Overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 sm:p-4">
          <div className="flex flex-col gap-2">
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

              {hud.phase === 'PLAYING' && (
                <div className="hidden rounded-xl border border-white/20 bg-black/55 px-3 py-1.5 text-white backdrop-blur-md sm:block">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-sky-300">
                    {hud.biomeName}
                  </p>
                  <p className="font-mono text-sm font-semibold leading-tight tabular-nums">
                    {hud.distanceMeters}m · {hud.shootsCollected} shoots
                  </p>
                </div>
              )}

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

            {/* Active timed power-up progress pills */}
            {hud.activePowerUps.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {hud.activePowerUps.map((pu) => {
                  const meta = POWERUP_META[pu.kind];
                  const pct = Math.max(0, Math.min(100, (pu.remaining / pu.duration) * 100));
                  return (
                    <div
                      key={pu.kind}
                      className={cn(
                        'overflow-hidden rounded-full border px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm',
                        meta.colorClass,
                      )}
                    >
                      <span>{meta.label}</span>
                      <span className="ml-1.5 font-mono text-[10px] opacity-90">
                        {Math.ceil(pu.remaining)}s
                      </span>
                      <div className="mt-0.5 h-0.5 w-full rounded-full bg-black/25">
                        <div className="h-full rounded-full bg-white" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {hud.phase === 'PLAYING' && (
              <div className="hidden items-center gap-2 rounded-xl border border-white/20 bg-black/55 px-3 py-2 text-white backdrop-blur-md md:flex">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                  Panda
                </span>
                <div className="h-2 w-20 overflow-hidden rounded-full bg-white/20">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-200',
                      dangerPercent > 65
                        ? 'bg-red-400'
                        : dangerPercent > 35
                          ? 'bg-amber-400'
                          : 'bg-emerald-400',
                    )}
                    style={{ width: `${Math.max(12, dangerPercent)}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={toggleQuality}
              aria-label={`Graphics quality: ${quality === 'high' ? 'High' : 'Low'}. Click to toggle`}
              title={`Graphics: ${quality === 'high' ? 'HD' : 'Lite'}`}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-white/20 bg-black/55 px-2.5 text-[11px] font-bold text-white backdrop-blur-md transition-colors hover:bg-black/75"
            >
              {quality === 'high' ? 'HD' : 'Lite'}
            </button>

            <button
              type="button"
              onClick={toggleAmbience}
              aria-label={ambienceMuted ? 'Enable forest ambience' : 'Mute forest ambience'}
              title={ambienceMuted ? 'Ambience Off' : 'Ambience On'}
              className={cn(
                'inline-flex size-9 items-center justify-center rounded-xl border border-white/20 bg-black/55 backdrop-blur-md transition-colors hover:bg-black/75',
                ambienceMuted ? 'text-slate-400' : 'text-emerald-300',
              )}
            >
              <Wind className="size-4" />
            </button>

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

        {/* Live Milestone / Biome Banner */}
        {hud.milestoneText && hud.phase === 'PLAYING' && (
          <div className="pointer-events-none absolute inset-x-0 top-20 flex justify-center">
            <div className="rounded-full border border-emerald-300/50 bg-black/65 px-4 py-1 text-xs font-bold tracking-wide text-emerald-200 shadow-lg backdrop-blur-md">
              {hud.milestoneText}
            </div>
          </div>
        )}

        {/* Achievement Toast */}
        {hud.achievementToast && (
          <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-black/75 px-4 py-1.5 text-xs font-bold text-amber-200 shadow-elevated backdrop-blur-md">
              <Award className="size-4 text-amber-400" aria-hidden="true" />
              <span>Achievement: {hud.achievementToast.label}</span>
            </div>
          </div>
        )}

        {/* Ready Overlay */}
        {hud.phase === 'READY' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/35 p-6 text-center backdrop-blur-[2px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/40 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-100">
              {rendererMode === '3D' ? '3D WebGL' : '2D'} · 5 Dynamic Biomes
            </span>
            <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white drop-shadow sm:text-4xl">
              Bamboo Run
            </h2>
            <p className="mt-2 max-w-md text-sm text-emerald-50/90">
              Outrun Roadcode&apos;s playful panda across the Bamboo Forest, Ancient Temple, Mountain Bridge, Waterfall Valley, and Dark Jungle!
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
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 p-6 text-center backdrop-blur-sm">
            <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
            <p className="mt-1 text-xs text-emerald-200/85">
              {hud.biomeName} · {hud.distanceMeters}m
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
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
              <Button
                variant="outline"
                onClick={() => engineRef.current?.exitToReady()}
                className="gap-2 border-white/30 bg-white/10 text-white hover:bg-white/20"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Exit
              </Button>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {hud.phase === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 p-6 text-center backdrop-blur-sm">
            <span className="rounded-full border border-amber-300/50 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-200">
              {hud.isNewBest ? 'New High Score!' : 'Caught by the Panda!'}
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-white">
              {hud.score} pts
            </h2>
            <div className="mt-3 flex flex-wrap justify-center gap-4 text-xs text-emerald-100/90">
              <span>Distance: {hud.distanceMeters}m</span>
              <span>Shoots: {hud.shootsCollected}</span>
              <span>Biome: {hud.biomeName}</span>
              <span>Best: {hud.highScore}</span>
            </div>

            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {hud.revivesLeft > 0 && (
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => engineRef.current?.useRevive()}
                  className="gap-2 border-amber-300/60 bg-amber-500/25 text-amber-100 hover:bg-amber-500/40"
                >
                  <Heart className="size-4 text-amber-300" aria-hidden="true" />
                  Rescue Revive ({hud.revivesLeft})
                </Button>
              )}
              <Button
                variant="gradient"
                size="lg"
                onClick={() => engineRef.current?.startGame()}
                className="gap-2"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Play Again
              </Button>
              <Link to="/dashboard">
                <Button
                  variant="outline"
                  size="lg"
                  className="gap-2 border-white/30 bg-white/10 text-white hover:bg-white/20"
                >
                  Return to Roadcode
                </Button>
              </Link>
            </div>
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
