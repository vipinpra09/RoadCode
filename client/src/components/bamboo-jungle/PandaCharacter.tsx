import { memo, useEffect, useId, useState } from 'react';
import { cn } from '../../lib/utils';
import { getPandaPeekPose, PandaPeekAnimation } from './PandaPeekAnimation';
import type { JunglePandaState, PeekVariant } from './types';

export interface JunglePandaCharacterProps {
  state: JunglePandaState;
  peekVariant: PeekVariant;
  isReducedMotion: boolean;
  isPageVisible: boolean;
  isNight?: boolean;
  className?: string;
}

/**
 * Compact, adorable climbing panda SVG crafted to match Roadcode's mascot art direction.
 * Separate SVG groups for head, ears, body, tail, arms/paws, legs/paws, and eyes.
 */
export const PandaCharacter = memo(function PandaCharacter({
  state,
  peekVariant,
  isReducedMotion,
  isPageVisible,
  isNight = false,
  className,
}: JunglePandaCharacterProps) {
  const uid = useId().replace(/:/g, '');
  const [isBlinking, setIsBlinking] = useState(false);

  const shouldAnimate = !isReducedMotion && isPageVisible;
  const peekPose = getPandaPeekPose(state, peekVariant);

  // Subtle natural blinking while visible
  useEffect(() => {
    if (!shouldAnimate || state === 'HIDDEN' || state === 'CURSOR_SHY') {
      setIsBlinking(false);
      return;
    }

    let blinkTimer: ReturnType<typeof setTimeout>;
    let openTimer: ReturnType<typeof setTimeout>;

    const schedule = () => {
      const delay = 2600 + Math.random() * 3000;
      blinkTimer = setTimeout(() => {
        setIsBlinking(true);
        openTimer = setTimeout(() => {
          setIsBlinking(false);
          schedule();
        }, 135);
      }, delay);
    };

    schedule();
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(openTimer);
    };
  }, [shouldAnimate, state]);

  const furWhite = `${uid}-white`;
  const furDark = `${uid}-dark`;
  const pawPad = `${uid}-pad`;
  const cheekGrad = `${uid}-cheek`;
  const bambooGrad = `${uid}-snack`;
  const leafGrad = `${uid}-leaf`;

  const isClimbing =
    state === 'SCROLLING_DOWN' || state === 'SCROLLING_UP' || state === 'FAST_SCROLL';
  const isHappy =
    state === 'BOTTOM_WAVE' ||
    state === 'LEAF_CATCH' ||
    state === 'BITING_BAMBOO' ||
    state === 'CELEBRATING' ||
    state === 'BOOP';
  const isWaving = state === 'BOTTOM_WAVE' || state === 'CELEBRATING' || state === 'BOOP';
  const isCelebrating = state === 'CELEBRATING';
  const isBooped = state === 'BOOP';
  const isEating = state === 'BITING_BAMBOO';
  const isCatching = state === 'LEAF_CATCH';
  const isSleepyNight = isNight && (state === 'HIDDEN' || state === 'PEEKING');

  const headTilt =
    state === 'PEEKING' || state === 'CURSOR_SHY'
      ? peekPose.headRotate
      : state === 'SCROLLING_DOWN'
        ? 4
        : state === 'SCROLLING_UP'
          ? -5
          : state === 'BOTTOM_WAVE'
            ? -8
            : state === 'BITING_BAMBOO'
              ? 6
              : state === 'LEAF_CATCH'
                ? -6
                : 0;

  return (
    <svg
      viewBox="0 0 88 106"
      className={cn(
        'h-full w-full overflow-visible select-none',
        isClimbing && shouldAnimate && 'bj-is-climbing',
        state === 'FAST_SCROLL' && shouldAnimate && 'bj-is-fast',
        isWaving && shouldAnimate && 'bj-is-waving',
        isCelebrating && shouldAnimate && 'bj-is-celebrating',
        isBooped && shouldAnimate && 'bj-is-booped',
        isEating && shouldAnimate && 'bj-is-eating',
        isCatching && shouldAnimate && 'bj-is-catching',
        state === 'STOPPED' && shouldAnimate && 'bj-is-resting',
        className,
      )}
      aria-hidden="true"
      focusable="false"
      data-jungle-panda-state={state}
    >
      <defs>
        <radialGradient id={furWhite} cx="42%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#F2F0EA" />
          <stop offset="100%" stopColor="#D4CFC4" />
        </radialGradient>

        <radialGradient id={furDark} cx="36%" cy="28%" r="76%">
          <stop offset="0%" stopColor="#464E49" />
          <stop offset="52%" stopColor="#262C28" />
          <stop offset="100%" stopColor="#121614" />
        </radialGradient>

        <radialGradient id={pawPad} cx="42%" cy="34%" r="70%">
          <stop offset="0%" stopColor="#DEC0A8" />
          <stop offset="100%" stopColor="#A6826C" />
        </radialGradient>

        <radialGradient id={cheekGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F59BB0" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#F59BB0" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={bambooGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#9ED38E" />
          <stop offset="100%" stopColor="#4D7C5A" />
        </linearGradient>

        <linearGradient id={leafGrad} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A6DCA8" />
          <stop offset="100%" stopColor="#466F4F" />
        </linearGradient>
      </defs>

      <g
        transform={`translate(${peekPose.offsetX}, 0)`}
        style={{ transition: isReducedMotion ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      >
        <PandaPeekAnimation
          state={state}
          peekVariant={peekVariant}
          isReducedMotion={isReducedMotion}
        />

        {/* Cute tail peeking behind torso */}
        <circle cx="57" cy="77" r="6" fill={`url(#${furWhite})`} />

        {/* Back leg (right side, gripping stalk) */}
        <g className="bj-panda-leg-right" style={{ transformOrigin: '52px 76px' }}>
          <ellipse cx="55" cy="83" rx="9" ry="11" fill={`url(#${furDark})`} transform="rotate(-18 55 83)" />
          <ellipse cx="58" cy="86" rx="4" ry="3.5" fill={`url(#${pawPad})`} opacity="0.8" />
        </g>

        {/* Torso / Body */}
        <g className="bj-panda-body" style={{ transformOrigin: '44px 66px' }}>
          <ellipse cx="44" cy="67" rx="20" ry="19" fill={`url(#${furDark})`} />
          <ellipse cx="42" cy="70" rx="15" ry="15" fill={`url(#${furWhite})`} />
        </g>

        {/* Front leg (left side, alternating climb) */}
        <g className="bj-panda-leg-left" style={{ transformOrigin: '34px 77px' }}>
          <ellipse cx="32" cy="84" rx="9" ry="11" fill={`url(#${furDark})`} transform="rotate(20 32 84)" />
          <ellipse cx="31" cy="88" rx="4.2" ry="3.6" fill={`url(#${pawPad})`} opacity="0.88" />
        </g>

        {/* Right arm (reaching around bamboo stalk to grip) */}
        <g className="bj-panda-arm-right" style={{ transformOrigin: '56px 54px' }}>
          <ellipse cx="62" cy="54" rx="8" ry="13" fill={`url(#${furDark})`} transform="rotate(-48 62 54)" />
          <ellipse cx="66" cy="50" rx="3.8" ry="3.2" fill={`url(#${pawPad})`} opacity="0.82" />
        </g>

        {/* Head Group */}
        <g
          className="bj-panda-head"
          style={{
            transformOrigin: '42px 44px',
            transform: `rotate(${headTilt}deg)`,
            transition: isReducedMotion ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Ears */}
          <g className="bj-panda-ear-left" style={{ transformOrigin: '24px 20px' }}>
            <circle cx="24" cy="18" r="8.2" fill={`url(#${furDark})`} />
          </g>
          <g className="bj-panda-ear-right" style={{ transformOrigin: '56px 20px' }}>
            <circle cx="56" cy="18" r="8.2" fill={`url(#${furDark})`} />
          </g>

          {/* Fluffy Head Shape */}
          <path
            d="M 40 13
               C 55 13, 64 22, 64 36
               C 64 47, 55 53, 40 53
               C 25 53, 16 47, 16 36
               C 16 22, 25 13, 40 13 Z"
            fill={`url(#${furWhite})`}
          />

          {/* Eye Patches */}
          <ellipse
            cx="28.5"
            cy="34.5"
            rx="7.6"
            ry="8.8"
            fill={`url(#${furDark})`}
            transform="rotate(20 28.5 34.5)"
          />
          <ellipse
            cx="50.5"
            cy="34.5"
            rx="7.6"
            ry="8.8"
            fill={`url(#${furDark})`}
            transform="rotate(-20 50.5 34.5)"
          />

          {/* Eyes */}
          {[29.5, 49.5].map((cx) => (
            <g key={cx}>
              {isHappy || isBlinking || isSleepyNight ? (
                <path
                  d={`M ${cx - 4.2} 35 Q ${cx} ${isHappy ? 30 : 38} ${cx + 4.2} 35`}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              ) : (
                <g>
                  <circle cx={cx} cy="34.2" r="4.3" fill="#FFFDF8" />
                  <g
                    style={{
                      transform: 'translate(var(--bj-look-x, 0px), var(--bj-look-y, 0px))',
                    }}
                  >
                    <circle cx={cx} cy="34.2" r={peekPose.eyesWide ? 3.2 : 2.9} fill="#14110F" />
                    <circle cx={cx - 1.2} cy="32.9" r="1.25" fill="#FFFFFF" />
                    <circle cx={cx + 1.1} cy="35.3" r="0.55" fill="#FFFFFF" opacity="0.82" />
                  </g>
                </g>
              )}
            </g>
          ))}

          {/* Rosy Cheeks */}
          <ellipse cx="22.5" cy="43" rx="4.2" ry="2.4" fill={`url(#${cheekGrad})`} opacity={isHappy ? 0.95 : 0.65} />
          <ellipse cx="56.5" cy="43" rx="4.2" ry="2.4" fill={`url(#${cheekGrad})`} opacity={isHappy ? 0.95 : 0.65} />

          {/* Tiny shiny nose */}
          <ellipse cx="39.5" cy="42.2" rx="3.4" ry="2.3" fill="#231D1B" />
          <ellipse cx="38.5" cy="41.4" rx="1.1" ry="0.5" fill="#FFFFFF" opacity="0.45" />

          {/* Mouth */}
          <g className="bj-panda-mouth" style={{ transformOrigin: '39.5px 46px' }}>
            {isHappy ? (
              <path
                d="M 35 45.8 Q 39.5 50.5 44 45.8"
                fill="none"
                stroke="#26201D"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M 35.5 46.2 Q 37.5 48.2 39.5 46.2 Q 41.5 48.2 43.5 46.2"
                fill="none"
                stroke="#26201D"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            )}
          </g>
        </g>

        {/* Left Arm / Paw (waves at bottom, catches leaf, eats bamboo, or grips stalk) */}
        <g
          className={cn(
            'bj-panda-arm-left',
            isWaving && shouldAnimate && 'bj-arm-wave',
            isCatching && shouldAnimate && 'bj-arm-catch',
          )}
          style={{ transformOrigin: '26px 56px' }}
        >
          {isWaving ? (
            <g transform="rotate(-118 24 54)">
              <ellipse cx="22" cy="54" rx="7.2" ry="12.5" fill={`url(#${furDark})`} />
              <ellipse cx="22" cy="60" rx="3.8" ry="3.2" fill={`url(#${pawPad})`} opacity="0.92" />
            </g>
          ) : isCatching ? (
            <g transform="rotate(-82 24 56)">
              <ellipse cx="22" cy="56" rx="7.2" ry="12.5" fill={`url(#${furDark})`} />
              <ellipse cx="22" cy="62" rx="3.8" ry="3.2" fill={`url(#${pawPad})`} opacity="0.92" />
              {/* Caught falling leaf right in the paw */}
              <path
                d="M 18 66 C 8 61, 2 65, -2 72 C 7 73, 14 70, 18 66 Z"
                fill={`url(#${leafGrad})`}
                className="bj-caught-leaf"
              />
            </g>
          ) : (
            <g>
              <ellipse cx="23" cy="57" rx="7.5" ry="12" fill={`url(#${furDark})`} transform="rotate(28 23 57)" />
              <ellipse cx="20" cy="61" rx="3.8" ry="3.2" fill={`url(#${pawPad})`} opacity="0.88" />
            </g>
          )}
        </g>

        {/* Small Bamboo Snack when resting & taking a bite */}
        {isEating && (
          <g className="bj-bamboo-snack" style={{ transformOrigin: '34px 48px' }}>
            <g transform="rotate(-24 30 50)">
              <rect x="14" y="47" width="28" height="4.2" rx="2.1" fill={`url(#${bambooGrad})`} />
              <line x1="25" y1="47" x2="25" y2="51.2" stroke="#35573C" strokeWidth="1" />
              <path d="M 16 48 C 10 42, 4 42, 1 46 C 6 48, 12 49, 16 48 Z" fill={`url(#${leafGrad})`} />
            </g>
          </g>
        )}
      </g>
    </svg>
  );
});
