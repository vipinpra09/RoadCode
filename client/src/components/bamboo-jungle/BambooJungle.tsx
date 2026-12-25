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
export function BambooJungle({ hideOnMobile = false, className }: BambooJungleProps) {
  const {
    rootRef,
    pandaAnchorRef,
    backLayerRef,
    midLayerRef,
    frontLayerRef,
    snapshot,
  } = usePandaScrollController();

  const shouldAnimate = !snapshot.isReducedMotion && snapshot.isPageVisible;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-bamboo-jungle="true"
      data-panda-state={snapshot.state}
      data-panda-direction={snapshot.direction}
      data-reduced-motion={snapshot.isReducedMotion ? 'true' : 'false'}
      data-page-visible={snapshot.isPageVisible ? 'true' : 'false'}
      className={cn(
        'bj-root pointer-events-none fixed inset-y-0 right-0 z-20 overflow-hidden select-none',
        // Responsive widths: compact on mobile (42px), balanced on tablet (64px), lush on desktop (88px)
        hideOnMobile ? 'hidden md:block' : 'block',
        'w-[42px] md:w-[64px] lg:w-[88px]',
        // Slightly softer presence on compact screens so page content stays dominant
        'opacity-70 md:opacity-90 lg:opacity-100',
        !shouldAnimate && 'bj-paused',
        className,
      )}
    >
      {/* Subtle blended edge fade — never reads as a solid green sidebar */}
      <div className="bj-veil absolute inset-0" />

      {/* Back depth layer (furthest stalks & softest leaves) */}
      <div
        ref={backLayerRef}
        className="absolute -inset-y-8 inset-x-0 will-change-transform"
      >
        <BambooStalks depth="back" />
        <BambooLeaves depth="back" animate={shouldAnimate} />
      </div>

      {/* Middle depth layer (climbing plane behind the panda) */}
      <div
        ref={midLayerRef}
        className="absolute -inset-y-8 inset-x-0 will-change-transform"
      >
        <BambooStalks depth="mid" />
        <BambooLeaves depth="mid" animate={shouldAnimate} />
      </div>

      {/* Scroll-reactive Panda living between the stalks */}
      <div
        ref={pandaAnchorRef}
        className="absolute right-0 top-0 h-[56px] w-[46px] will-change-transform md:h-[78px] md:w-[64px] lg:h-[96px] lg:w-[80px]"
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
        className="absolute -inset-y-8 inset-x-0 will-change-transform"
      >
        <BambooStalks depth="front" />
        <BambooLeaves
          depth="front"
          animate={shouldAnimate}
          showFallingLeaf={snapshot.state === 'LEAF_CATCH'}
        />
      </div>
    </div>
  );
}
