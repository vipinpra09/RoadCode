import { useAuth } from '../hooks/useAuth';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { SeoHead } from '../components/seo/SeoHead';
import { GardenEngine } from '../garden/engine/GardenEngine';
import { gardenStore, useGardenSelector } from '../garden/state/gardenStore';
import { GardenExpansionPanels } from '../garden/ui/GardenExpansionPanels';
import { GardenHUD } from '../garden/ui/GardenHUD';
import { GardenMenus } from '../garden/ui/GardenMenus';
import { GardenErrorBoundary, WebGLFallback } from '../garden/ui/WebGLFallback';

const MobileControls = lazy(() =>
  import('../garden/ui/MobileControls').then((m) => ({ default: m.MobileControls })),
);

function GardenPageInner({ accountId }: { accountId?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GardenEngine | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const mode = useGardenSelector((s) => s.mode);
  const saveFailed = useGardenSelector((s) => s.saveFailed);
  const hasInteract = useGardenSelector((s) => Boolean(s.nearbyPrompt));

  useEffect(() => {
    const coarse =
      window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    setIsTouchDevice(coarse);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    gardenStore.resetForMount();
    const engine = new GardenEngine({
      container: el,
      accountId,
      onContextLost: () => setContextLost(true),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [accountId]);

  if (contextLost) {
    return (
      <WebGLFallback message="WebGL graphics context was interrupted. Tap Retry to return to Roadcode Garden." />
    );
  }

  return (
    <main className="relative isolate h-dvh w-screen overflow-hidden bg-[var(--rc-forest-deep)] select-none [contain:paint]">
      {/* Dedicated Three.js WebGL Mount */}
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {saveFailed && (
        <p role="alert" className="absolute bottom-5 left-1/2 z-50 w-max max-w-[90%] -translate-x-1/2 rounded-lg border border-[#5e4b2a] bg-[#10251e]/95 px-4 py-2 text-sm text-[#efd092] backdrop-blur-md">
          Garden progress could not be saved. Check that this browser allows local storage.
        </p>
      )}

      {/* Minimal In-Game HUD */}
      <GardenHUD
        onPause={() => engineRef.current?.setMode('paused')}
        onInteract={() => engineRef.current?.triggerPrimaryInteraction()}
        onZunoAction={(action) => engineRef.current?.performZunoAction(action)}
        onToggleMute={() => {
          const cur = gardenStore.getState().settings.muted;
          engineRef.current?.updateSettings({ muted: !cur });
        }}
        onCycleTime={(preset) => engineRef.current?.setTimeOfDay(preset)}
        onCycleWeather={(weather) => engineRef.current?.setWeather(weather)}
        onThrowBall={() => engineRef.current?.throwPlayBall()}
      />

      {/* Lazy-loaded Mobile Touch Controls (coarse pointer only) */}
      {isTouchDevice && mode === 'playing' && engineRef.current && (
        <Suspense fallback={null}>
          <MobileControls
            input={engineRef.current.mobileInput}
            onJump={() => engineRef.current?.queueMobileJump()}
            onInteract={() => engineRef.current?.triggerPrimaryInteraction()}
            hasInteract={hasInteract}
          />
        </Suspense>
      )}

      {/* Main Menu, Pause Menu, Settings, Controls & Quests */}
      <GardenMenus
        onPlayNew={() => engineRef.current?.startNewGame()}
        onContinue={() => engineRef.current?.continueGame()}
        onResume={() => engineRef.current?.setMode('playing')}
        onUpdateSettings={(partial) => engineRef.current?.updateSettings(partial)}
      />

      {/* Customization (Live 3D Zuno Preview), Home Decor & Interactive Garden Map */}
      <GardenExpansionPanels
        onSetCustomization={(partial) => engineRef.current?.setCustomization(partial)}
        onToggleHomeDecor={(id) => engineRef.current?.toggleHomeDecor(id)}
        onFastTravel={(areaId) => engineRef.current?.fastTravelToRegion(areaId)}
      />
    </main>
  );
}

export function GardenPage() {
  const { user, loading } = useAuth();
  return (
    <GardenErrorBoundary>
      <SeoHead
        title="RoadCode Garden 2.0 · 3D Adventure with Zuno"
        description="Explore a living 3D fantasy garden with waterfalls, a bamboo forest, a canopy treehouse, and Zuno the pet panda."
        canonicalPath="/garden"
      />
      {!loading && <GardenPageInner key={user?.id ?? 'guest'} accountId={user?.id} />}
    </GardenErrorBoundary>
  );
}

export default GardenPage;
