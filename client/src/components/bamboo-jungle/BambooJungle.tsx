import { cn } from '../../lib/utils';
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
  } = usePandaScrollController({ orientation });

  const shouldAnimate = !snapshot.isReducedMotion && snapshot.isPageVisible;
  const isHorizontal = orientation === 'horizontal';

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

      {/* Scroll-reactive Panda living between the stalks */}
      <div
        ref={pandaAnchorRef}
        className={cn(
          'absolute will-change-transform',
          isHorizontal
            ? 'left-0 top-1 h-[60px] w-[50px] sm:h-[72px] sm:w-[60px] md:h-[82px] md:w-[68px]'
            : 'right-0 top-0 h-[56px] w-[46px] md:h-[78px] md:w-[64px] lg:h-[96px] lg:w-[80px]',
        )}
        style={{
          transformOrigin: 'center center',
          transition: snapshot.isReducedMotion ? 'none' : undefined,
        }}
      >
        <PandaCharacter
          state={snapshot.state}
          peekVariant={snapshot.peekVariant}
          isReducedMotion={snapshot.isReducedMotion}
          isPageVisible={snapshot.isPageVisible}
        />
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
        />
      </div>
    </div>
  );
}
