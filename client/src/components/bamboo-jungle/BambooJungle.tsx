import { cn } from '../../lib/utils';
import { BambooAtmosphere } from './BambooAtmosphere';
import { BambooLeaves } from './BambooLeaves';
import { BambooStalks } from './BambooStalks';
import './bambooJungle.css';
import { PandaCharacter } from './PandaCharacter';
import { usePandaScrollController } from './PandaScrollController';
import type { BambooJungleProps } from './types';

/**
 * Signature Roadcode decorative scroll-reactive bamboo jungle along the right viewport edge.
 * Houses a shy, playful panda that climbs, peeks, waves, catches leaves, and snacks on bamboo
 * while users scroll through their learning journey.
 *
 * - Strictly non-interactive overlay (`pointer-events-none`, `aria-hidden="true"`).
 * - Zero horizontal overflow and zero layout shifts.
 * - GPU-accelerated transforms driven by passive scroll + requestAnimationFrame.
 */
export function BambooJungle({
  orientation = 'vertical',
  hideOnMobile = false,
  className,
}: BambooJungleProps) {
  const {
    rootRef,
    pandaAnchorRef,
    backLayerRef,
    midLayerRef,
    frontLayerRef,
    snapshot,
    triggerBoop,
  } = usePandaScrollController({ orientation });

  const shouldAnimate = !snapshot.isReducedMotion && snapshot.isPageVisible;
  const isHorizontal = orientation === 'horizontal';
  const isNight = snapshot.timeOfDay === 'night';
  const isCelebrating = snapshot.state === 'CELEBRATING';

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-bamboo-jungle="true"
      data-orientation={orientation}
      data-panda-state={snapshot.state}
      data-panda-direction={snapshot.direction}
      data-reduced-motion={snapshot.isReducedMotion ? 'true' : 'false'}
      data-page-visible={snapshot.isPageVisible ? 'true' : 'false'}
      className={cn(
        'bj-root pointer-events-none overflow-hidden select-none',
        isHorizontal
          ? 'relative h-[64px] w-full rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] dark:border-emerald-400/20 dark:bg-emerald-400/[0.05] sm:h-[76px] md:h-[88px]'
          : cn(
              'fixed inset-y-0 right-0 z-20',
              // Responsive widths: compact on mobile (42px), balanced on tablet (64px), lush on desktop (88px)
              hideOnMobile ? 'hidden md:block' : 'block',
              'w-[42px] md:w-[64px] lg:w-[88px]',
              // Slightly softer presence on compact screens so page content stays dominant
              'opacity-80 md:opacity-95 lg:opacity-100',
            ),
        !shouldAnimate && 'bj-paused',
        className,
      )}
    >
      {/* Subtle blended edge fade — never reads as a solid green sidebar */}
      <div className={cn('absolute inset-0', isHorizontal ? 'bj-veil-horizontal' : 'bj-veil')} />

      {/* Atmospheric dappled light (light mode) & drifting fireflies (dark mode) */}
      <BambooAtmosphere
        orientation={orientation}
        animate={shouldAnimate}
        isNight={isNight}
      />

      {/* Soft readability scrim when embedded inside the Dashboard header bar */}
      {isHorizontal && <div className="bj-header-scrim absolute inset-0" />}

      {/* Back depth layer (furthest stalks & softest leaves) */}
      <div
        ref={backLayerRef}
        className={cn(
          'absolute will-change-transform',
          isHorizontal ? '-inset-x-8 inset-y-0' : '-inset-y-8 inset-x-0',
        )}
      >
        <BambooStalks depth="back" orientation={orientation} />
        <BambooLeaves depth="back" orientation={orientation} animate={shouldAnimate} />
      </div>

      {/* Middle depth layer (climbing plane behind the panda) */}
      <div
        ref={midLayerRef}
        className={cn(
          'absolute will-change-transform',
          isHorizontal ? '-inset-x-8 inset-y-0' : '-inset-y-8 inset-x-0',
        )}
      >
        <BambooStalks depth="mid" orientation={orientation} />
        <BambooLeaves depth="mid" orientation={orientation} animate={shouldAnimate} />
      </div>

      {/* Scroll-reactive Panda living between the stalks (clickable boop hitbox only) */}
      <div
        ref={pandaAnchorRef}
        className={cn(
          'absolute will-change-transform',
          isHorizontal
            ? 'left-0 top-0.5 h-[56px] w-[46px] sm:h-[60px] sm:w-[50px]'
            : 'right-0 top-0 h-[56px] w-[46px] md:h-[78px] md:w-[64px] lg:h-[96px] lg:w-[80px]',
        )}
        style={{
          transformOrigin: 'center center',
          transition: snapshot.isReducedMotion ? 'none' : undefined,
        }}
      >
        <button
          type="button"
          onClick={triggerBoop}
          aria-label="Say hi to the bamboo panda"
          title="Say hi!"
          className="pointer-events-auto block h-full w-full cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 focus-visible:rounded-full"
        >
          <PandaCharacter
            state={snapshot.state}
            peekVariant={snapshot.peekVariant}
            isReducedMotion={snapshot.isReducedMotion}
            isPageVisible={snapshot.isPageVisible}
            isNight={isNight}
          />
        </button>
      </div>

      {/* Foreground depth layer (occluding stalk & leaves so panda truly hides behind bamboo) */}
      <div
        ref={frontLayerRef}
        className={cn(
          'absolute will-change-transform',
          isHorizontal ? '-inset-x-8 inset-y-0' : '-inset-y-8 inset-x-0',
        )}
      >
        <BambooStalks depth="front" orientation={orientation} />
        <BambooLeaves
          depth="front"
          orientation={orientation}
          animate={shouldAnimate}
          showFallingLeaf={snapshot.state === 'LEAF_CATCH'}
          shedLeafTick={snapshot.shedLeafTick}
          celebrating={isCelebrating}
        />
      </div>
    </div>
  );
}
