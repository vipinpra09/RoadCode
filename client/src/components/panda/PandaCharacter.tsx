import { motion, useReducedMotion } from 'framer-motion';
import { memo, useEffect, useId, useState } from 'react';
import { cn } from '../../lib/utils';
import { getExpressionConfig, PandaEffectsOverlay } from './PandaExpressions';
import type { PandaMoodState } from './types';

export interface PandaCharacterProps {
  state: PandaMoodState;
  animationsEnabled?: boolean;
  showBamboo?: boolean;
  className?: string;
}

export const PandaCharacter = memo(function PandaCharacter({
  state,
  animationsEnabled = true,
  showBamboo = true,
  className,
}: PandaCharacterProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = animationsEnabled && !prefersReducedMotion;
  const uid = useId().replace(/:/g, '');

  const [isBlinking, setIsBlinking] = useState(false);
  const [lookDir, setLookDir] = useState({ x: 0, y: 0 });

  // Natural blinking in active states
  useEffect(() => {
    if (
      !shouldAnimate ||
      state === 'SLEEPING' ||
      state === 'HAPPY' ||
      state === 'CELEBRATING'
    ) {
      setIsBlinking(false);
      return;
    }

    let blinkTimer: ReturnType<typeof setTimeout>;
    let openTimer: ReturnType<typeof setTimeout>;

    const scheduleBlink = () => {
      const delay = 2800 + Math.random() * 2600;
      blinkTimer = setTimeout(() => {
        setIsBlinking(true);
        openTimer = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 140);
      }, delay);
    };

    scheduleBlink();
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(openTimer);
    };
  }, [shouldAnimate, state]);

  // Subtle idle eye glancing
  useEffect(() => {
    if (!shouldAnimate || state !== 'IDLE') {
      setLookDir({ x: 0, y: 0 });
      return;
    }

    const targets = [
      { x: 0, y: 0 },
      { x: -3.5, y: 0 },
      { x: 3.5, y: -1 },
      { x: 0, y: 1.5 },
      { x: 2.5, y: 0.5 },
    ];
    let idx = 0;
    const timer = setInterval(() => {
      idx = (idx + 1) % targets.length;
      setLookDir(targets[idx]);
    }, 3400);

    return () => clearInterval(timer);
  }, [shouldAnimate, state]);

  const expr = getExpressionConfig(state, lookDir);
  const displayBamboo = showBamboo && expr.showBamboo;
  const isChewing = shouldAnimate && state === 'IDLE' && displayBamboo;

  // Scoped gradient IDs
  const furWhite = `${uid}-white`;
  const furBelly = `${uid}-belly`;
  const furDark = `${uid}-dark`;
  const pawPad = `${uid}-pad`;
  const irisGrad = `${uid}-iris`;
  const bambooGrad = `${uid}-bamboo`;
  const leafGrad = `${uid}-leaf`;
  const cheekGrad = `${uid}-cheek`;
  const noseGrad = `${uid}-nose`;
  const shadowGrad = `${uid}-shadow`;

  const bodyAnimate = !shouldAnimate
    ? { y: 0, rotate: 0 }
    : state === 'HAPPY'
      ? { y: [0, -16, 0, -8, 0], rotate: 0 }
      : state === 'EXCITED'
        ? { y: [0, -10, 0, -10, 0], rotate: [0, -2.5, 2.5, 0] }
        : state === 'CELEBRATING'
          ? { y: [0, -20, 0, -14, 0], rotate: [-4, 4, -4, 4, 0] }
          : state === 'SLEEPING'
            ? { y: [0, 1.5, 0], rotate: 0 }
            : state === 'WAKING_UP'
              ? { y: [4, -4, 0], rotate: [0, 2, 0] }
              : { y: [0, -2.5, 0], rotate: 0 };

  const bodyTransition =
    state === 'CELEBRATING'
      ? { duration: 1.05, repeat: Infinity, ease: 'easeInOut' as const }
      : state === 'HAPPY'
        ? { duration: 0.85, ease: 'easeOut' as const }
        : state === 'EXCITED'
          ? { duration: 0.9, repeat: 1, ease: 'easeInOut' as const }
          : state === 'WAKING_UP'
            ? { duration: 0.85, ease: 'easeOut' as const }
            : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const };

  return (
    <svg
      viewBox="0 0 420 400"
      className={cn('h-full w-full overflow-visible select-none', className)}
      aria-hidden="true"
      focusable="false"
      data-panda-mood={state}
    >
      <defs>
        <radialGradient id={furWhite} cx="46%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#F4F2EC" />
          <stop offset="100%" stopColor="#D7D3C9" />
        </radialGradient>

        <radialGradient id={furBelly} cx="50%" cy="38%" r="62%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#F0EEE8" />
          <stop offset="100%" stopColor="#CFCBC0" />
        </radialGradient>

        <radialGradient id={furDark} cx="36%" cy="28%" r="76%">
          <stop offset="0%" stopColor="#464E49" />
          <stop offset="50%" stopColor="#262C28" />
          <stop offset="100%" stopColor="#121614" />
        </radialGradient>

        <radialGradient id={pawPad} cx="42%" cy="34%" r="70%">
          <stop offset="0%" stopColor="#DEC0A8" />
          <stop offset="65%" stopColor="#BD9881" />
          <stop offset="100%" stopColor="#94725F" />
        </radialGradient>

        <radialGradient id={irisGrad} cx="42%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#5D3A24" />
          <stop offset="45%" stopColor="#291810" />
          <stop offset="100%" stopColor="#0D0A09" />
        </radialGradient>

        <linearGradient id={bambooGrad} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#98CE88" />
          <stop offset="50%" stopColor="#6FA37A" />
          <stop offset="100%" stopColor="#466F4F" />
        </linearGradient>

        <linearGradient id={leafGrad} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#9FD0A2" />
          <stop offset="60%" stopColor="#6FA37A" />
          <stop offset="100%" stopColor="#42694A" />
        </linearGradient>

        <radialGradient id={cheekGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F59BB0" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#F59BB0" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={noseGrad} cx="38%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#61524C" />
          <stop offset="55%" stopColor="#2D2624" />
          <stop offset="100%" stopColor="#141111" />
        </radialGradient>

        <radialGradient id={shadowGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0F172A" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft contact shadow */}
      <ellipse cx="210" cy="374" rx="124" ry="16" fill={`url(#${shadowGrad})`} />

      {/* Expressive floating effects (Zzz, sparkles, confetti, fireworks) */}
      <PandaEffectsOverlay state={state} animate={shouldAnimate} />

      {/* Main Panda Body Group */}
      <motion.g
        style={{ originX: '210px', originY: '320px' }}
        animate={bodyAnimate}
        transition={bodyTransition}
      >
        {/* Torso & Belly */}
        <motion.g
          style={{ originX: '210px', originY: '348px' }}
          animate={
            shouldAnimate
              ? { scaleX: [1, 1.018, 1], scaleY: [1, 0.986, 1] }
              : { scaleX: 1, scaleY: 1 }
          }
          transition={{
            duration: state === 'SLEEPING' ? 4.2 : 3.4,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          <ellipse cx="210" cy="276" rx="100" ry="84" fill={`url(#${furDark})`} />
          <ellipse cx="210" cy="296" rx="80" ry="69" fill={`url(#${furBelly})`} />
        </motion.g>

        {/* Back Sitting Feet */}
        <g transform="translate(132, 336) rotate(-14)">
          <ellipse cx="0" cy="0" rx="42" ry="39" fill={`url(#${furDark})`} />
          <ellipse cx="-2" cy="7" rx="20" ry="18" fill={`url(#${pawPad})`} />
          <ellipse cx="-18" cy="-13" rx="6" ry="7" fill={`url(#${pawPad})`} transform="rotate(-22 -18 -13)" />
          <ellipse cx="-5" cy="-19" rx="6" ry="7.5" fill={`url(#${pawPad})`} transform="rotate(-6 -5 -19)" />
          <ellipse cx="8" cy="-18" rx="6" ry="7" fill={`url(#${pawPad})`} transform="rotate(10 8 -18)" />
        </g>

        <g transform="translate(288, 336) rotate(14)">
          <ellipse cx="0" cy="0" rx="42" ry="39" fill={`url(#${furDark})`} />
          <ellipse cx="2" cy="7" rx="20" ry="18" fill={`url(#${pawPad})`} />
          <ellipse cx="-8" cy="-18" rx="6" ry="7" fill={`url(#${pawPad})`} transform="rotate(-10 -8 -18)" />
          <ellipse cx="5" cy="-19" rx="6" ry="7.5" fill={`url(#${pawPad})`} transform="rotate(6 5 -19)" />
          <ellipse cx="18" cy="-13" rx="6" ry="7" fill={`url(#${pawPad})`} transform="rotate(22 18 -13)" />
        </g>

        {/* Head Group */}
        <motion.g
          style={{ originX: '210px', originY: '212px' }}
          animate={
            shouldAnimate && state === 'SLEEPING'
              ? { rotate: [expr.headRotate, expr.headRotate - 3, expr.headRotate], y: [expr.headY, expr.headY + 3, expr.headY] }
              : { rotate: expr.headRotate, y: expr.headY }
          }
          transition={
            state === 'SLEEPING'
              ? { duration: 4.2, repeat: Infinity, ease: 'easeInOut' }
              : { type: 'spring', stiffness: 160, damping: 18 }
          }
        >
          {/* Left & Right Ears */}
          <motion.circle
            cx="128"
            cy="82"
            r="34"
            fill={`url(#${furDark})`}
            animate={
              shouldAnimate && (state === 'HAPPY' || state === 'CELEBRATING')
                ? { rotate: [0, -6, 0] }
                : { rotate: 0 }
            }
            style={{ originX: '132px', originY: '104px' }}
            transition={{ duration: 0.65, repeat: state === 'CELEBRATING' ? Infinity : 0 }}
          />
          <motion.circle
            cx="292"
            cy="82"
            r="34"
            fill={`url(#${furDark})`}
            animate={
              shouldAnimate && (state === 'HAPPY' || state === 'CELEBRATING')
                ? { rotate: [0, 6, 0] }
                : { rotate: 0 }
            }
            style={{ originX: '288px', originY: '104px' }}
            transition={{ duration: 0.65, repeat: state === 'CELEBRATING' ? Infinity : 0, delay: 0.08 }}
          />

          {/* Fluffy Head */}
          <path
            d="M 210 66
               C 274 66, 314 106, 316 164
               C 318 212, 276 238, 210 238
               C 144 238, 102 212, 104 164
               C 106 106, 146 66, 210 66 Z"
            fill={`url(#${furWhite})`}
          />

          {/* Eye Patches */}
          <ellipse
            cx="158"
            cy="160"
            rx="32"
            ry="37"
            fill={`url(#${furDark})`}
            transform="rotate(20 158 160)"
          />
          <ellipse
            cx="262"
            cy="160"
            rx="32"
            ry="37"
            fill={`url(#${furDark})`}
            transform="rotate(-20 262 160)"
          />

          {/* Eyes */}
          {[163, 257].map((cx, idx) => (
            <g key={cx}>
              {expr.useCrescentEyes ? (
                <path
                  d={`M ${cx - 18} 162 Q ${cx} 142 ${cx + 18} 162`}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
              ) : expr.eyesClosed ? (
                <path
                  d={`M ${cx - 16} 160 Q ${cx} 170 ${cx + 16} 160`}
                  fill="none"
                  stroke="#E5EBE7"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
              ) : (
                <g>
                  <circle cx={cx} cy="159" r="18.5" fill="#FFFDF8" />
                  <motion.g
                    animate={{ x: expr.pupilOffset.x, y: expr.pupilOffset.y }}
                    transition={{ type: 'spring', stiffness: 220, damping: 22 }}
                  >
                    <circle cx={cx} cy="159" r="14" fill={`url(#${irisGrad})`} />
                    <circle cx={cx} cy="159" r="7.8" fill="#0A0908" />
                    <ellipse
                      cx={cx - 4.5}
                      cy="152.5"
                      rx="4.6"
                      ry="3.4"
                      fill="#FFFFFF"
                      transform={`rotate(-22 ${cx - 4.5} 152.5)`}
                    />
                    <circle cx={cx + 5} cy="165" r="2" fill="#FFFFFF" opacity="0.86" />
                  </motion.g>
                  {/* Blinking eyelid */}
                  <motion.path
                    d={`M ${cx - 21} 140 Q ${cx} 136 ${cx + 21} 140 L ${cx + 21} 180 L ${cx - 21} 180 Z`}
                    fill="#1D221F"
                    style={{ originX: `${cx}px`, originY: '139px' }}
                    animate={{
                      scaleY: isBlinking ? 1 : expr.showConcernedBrows ? 0.16 : 0.03,
                      rotate: expr.showConcernedBrows ? (idx === 0 ? -10 : 10) : 0,
                    }}
                    transition={{ duration: isBlinking ? 0.08 : 0.22 }}
                  />
                </g>
              )}
            </g>
          ))}

          {/* Sympathetic / Encouraging Brows */}
          {expr.showConcernedBrows && (
            <g>
              <path
                d="M 140 128 Q 156 122 174 130"
                fill="none"
                stroke="#1F2420"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              <path
                d="M 246 130 Q 264 122 280 128"
                fill="none"
                stroke="#1F2420"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Rosy Cheeks */}
          <motion.ellipse
            cx="128"
            cy="195"
            rx="17"
            ry="10"
            fill={`url(#${cheekGrad})`}
            animate={{ opacity: expr.blushOpacity }}
            transition={{ duration: 0.3 }}
          />
          <motion.ellipse
            cx="292"
            cy="195"
            rx="17"
            ry="10"
            fill={`url(#${cheekGrad})`}
            animate={{ opacity: expr.blushOpacity }}
            transition={{ duration: 0.3 }}
          />

          {/* Muzzle & Nose */}
          <ellipse cx="210" cy="204" rx="36" ry="25" fill="#FFFFFF" opacity="0.92" />
          <path
            d="M 193 191 C 193 184, 227 184, 227 191 C 227 198, 217 205, 210 205 C 203 205, 193 198, 193 191 Z"
            fill={`url(#${noseGrad})`}
          />
          <ellipse
            cx="204"
            cy="189.5"
            rx="5.5"
            ry="2.2"
            fill="#FFFFFF"
            opacity="0.4"
            transform="rotate(-10 204 189.5)"
          />

          {/* Mouth */}
          <motion.g
            style={{ originX: '210px', originY: '211px' }}
            animate={
              isChewing
                ? { scaleY: [1, 0.78, 1.06, 0.85, 1] }
                : { scaleY: 1 }
            }
            transition={
              isChewing
                ? { duration: 1.05, repeat: Infinity, ease: 'easeInOut' }
                : { duration: 0.2 }
            }
          >
            {state === 'HAPPY' || state === 'CELEBRATING' || state === 'EXCITED' ? (
              <g>
                <path d="M 192 210 Q 210 232 228 210 Z" fill="#E16E80" />
                <path d="M 192 210 Q 210 218 228 210" fill="none" stroke="#2A2220" strokeWidth="3" strokeLinecap="round" />
                <line x1="210" y1="204" x2="210" y2="211" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
              </g>
            ) : state === 'SLEEPING' ? (
              <ellipse cx="210" cy="214" rx="5.5" ry="4" fill="#2A2220" />
            ) : state === 'ENCOURAGING' ? (
              <g>
                <line x1="210" y1="204" x2="210" y2="211" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
                <path d="M 198 215 Q 210 222 222 215" fill="none" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
              </g>
            ) : (
              <g>
                <line x1="210" y1="204" x2="210" y2="210" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
                <path
                  d="M 194 211 Q 202 219 210 211 Q 218 219 226 211"
                  fill="none"
                  stroke="#2A2220"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )}
          </motion.g>
        </motion.g>

        {/* Bamboo Accessory */}
        {displayBamboo && (
          <motion.g
            style={{ originX: '210px', originY: '248px' }}
            animate={
              isChewing
                ? { rotate: [-2, 2, -2], y: [0, -2, 0] }
                : { rotate: 0, y: 0 }
            }
            transition={{ duration: 1.05, repeat: Infinity, ease: 'easeInOut' }}
          >
            <g transform="rotate(-24 218 232)">
              <rect x="200" y="220" width="96" height="10" rx="5" fill={`url(#${bambooGrad})`} />
              <line x1="234" y1="219" x2="234" y2="231" stroke="#35573C" strokeWidth="2" />
              <line x1="266" y1="219" x2="266" y2="231" stroke="#35573C" strokeWidth="2" />
              <path
                d="M 282 221 C 296 202, 316 196, 326 204 C 314 216, 298 223, 282 221 Z"
                fill={`url(#${leafGrad})`}
              />
              <path
                d="M 274 228 C 292 232, 308 242, 312 252 C 296 248, 282 240, 274 228 Z"
                fill={`url(#${leafGrad})`}
              />
            </g>
          </motion.g>
        )}

        {/* Front Paws */}
        <motion.g
          style={{ originX: '142px', originY: '254px' }}
          animate={
            shouldAnimate && state === 'CELEBRATING'
              ? { x: expr.leftPawPose.x, y: [expr.leftPawPose.y, expr.leftPawPose.y - 10, expr.leftPawPose.y], rotate: [expr.leftPawPose.rotate, expr.leftPawPose.rotate - 8, expr.leftPawPose.rotate] }
              : expr.leftPawPose
          }
          transition={
            state === 'CELEBRATING'
              ? { duration: 0.65, repeat: Infinity, ease: 'easeInOut' }
              : { type: 'spring', stiffness: 180, damping: 18 }
          }
        >
          <ellipse cx="144" cy="256" rx="28" ry="38" fill={`url(#${furDark})`} transform="rotate(24 144 256)" />
          <ellipse cx="148" cy="264" rx="13" ry="11" fill={`url(#${pawPad})`} opacity="0.92" />
        </motion.g>

        <motion.g
          style={{ originX: '278px', originY: '254px' }}
          animate={
            shouldAnimate && state === 'CELEBRATING'
              ? { x: expr.rightPawPose.x, y: [expr.rightPawPose.y, expr.rightPawPose.y - 10, expr.rightPawPose.y], rotate: [expr.rightPawPose.rotate, expr.rightPawPose.rotate + 8, expr.rightPawPose.rotate] }
              : expr.rightPawPose
          }
          transition={
            state === 'CELEBRATING'
              ? { duration: 0.65, repeat: Infinity, ease: 'easeInOut', delay: 0.08 }
              : { type: 'spring', stiffness: 180, damping: 18 }
          }
        >
          <ellipse cx="276" cy="256" rx="28" ry="38" fill={`url(#${furDark})`} transform="rotate(-24 276 256)" />
          <ellipse cx="272" cy="264" rx="13" ry="11" fill={`url(#${pawPad})`} opacity="0.92" />
        </motion.g>
      </motion.g>
    </svg>
  );
});
