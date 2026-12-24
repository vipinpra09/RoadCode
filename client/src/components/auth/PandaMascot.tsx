import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { memo, useEffect, useId, useState } from 'react';
import { cn } from '../../lib/utils';

export type PandaState =
  | 'idle'
  | 'typing'
  | 'password'
  | 'password-visible'
  | 'success'
  | 'error';

export interface PandaMascotProps {
  state: PandaState;
  /** Normalized horizontal focus target from 0 (left) to 1 (right), usually typing progress. */
  lookProgress?: number;
  /** Normalized vertical look bias from -1 (up) to 1 (down). */
  lookY?: number;
  className?: string;
}

const EYE_OFFSET_X = 7;
const PANDA_STATE_META: Record<PandaState, { label: string; tone: string }> = {
  idle: {
    label: 'Munching fresh bamboo',
    tone: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/25',
  },
  typing: {
    label: 'Following along closely',
    tone: 'bg-emerald-50/90 text-emerald-800 border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/25',
  },
  password: {
    label: 'No peeking — eyes covered',
    tone: 'bg-slate-100/90 text-slate-700 border-slate-200/90 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700/80',
  },
  'password-visible': {
    label: 'Oh, now I can see!',
    tone: 'bg-amber-50/90 text-amber-800 border-amber-200/80 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25',
  },
  success: {
    label: 'Yay! Welcome to RoadCode',
    tone: 'bg-emerald-100/90 text-emerald-900 border-emerald-300/80 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/35',
  },
  error: {
    label: 'Hmm, something went wrong',
    tone: 'bg-red-50/90 text-red-700 border-red-200/80 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
  },
};

export const PandaMascot = memo(function PandaMascot({
  state,
  lookProgress = 0.5,
  lookY = 0,
  className,
}: PandaMascotProps) {
  const prefersReducedMotion = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const [isBlinking, setIsBlinking] = useState(false);

  // Natural periodic blinking when eyes are visible
  useEffect(() => {
    if (prefersReducedMotion || state === 'password' || state === 'success') {
      setIsBlinking(false);
      return;
    }

    let blinkTimer: ReturnType<typeof setTimeout>;
    let openTimer: ReturnType<typeof setTimeout>;

    const scheduleBlink = () => {
      const delay = 2600 + Math.random() * 2800;
      blinkTimer = setTimeout(() => {
        setIsBlinking(true);
        openTimer = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, delay);
    };

    scheduleBlink();
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(openTimer);
    };
  }, [prefersReducedMotion, state]);

  const isChewing = (state === 'idle' || state === 'typing') && !prefersReducedMotion;
  const isPasswordHidden = state === 'password';
  const isPasswordVisible = state === 'password-visible';
  const isSuccess = state === 'success';
  const isError = state === 'error';

  // Compute subtle pupil tracking toward the form (right side on desktop)
  const clampedProgress = Math.max(0, Math.min(1, lookProgress));
  const clampedY = Math.max(-1, Math.min(1, lookY));

  let pupilX = 0;
  let pupilY = 0;
  let headRotate = 0;
  let headX = 0;
  let headY = 0;

  if (state === 'typing') {
    pupilX = 2.5 + clampedProgress * EYE_OFFSET_X * 0.7;
    pupilY = 1.5 + clampedY * 3;
    headRotate = 1.2 + clampedProgress * 3.2;
    headX = 2 + clampedProgress * 4;
    headY = clampedY * 2;
  } else if (isPasswordVisible) {
    // Curious peek toward the password input
    pupilX = 6;
    pupilY = 3.5;
    headRotate = 4.5;
    headX = 5;
    headY = 2;
  } else if (isPasswordHidden) {
    headRotate = -1.5;
    headY = 4;
  } else if (isSuccess) {
    headY = -4;
  } else if (isError) {
    headRotate = -5;
    headY = 3;
  }

  // Smooth spring/easing profiles
  const pawTransition = isPasswordVisible
    ? {
        // Slowly remove paws when password becomes visible
        duration: prefersReducedMotion ? 0.01 : 0.78,
        ease: [0.22, 1, 0.36, 1] as const,
      }
    : isPasswordHidden
      ? {
          type: 'spring' as const,
          stiffness: 230,
          damping: 22,
          mass: 0.9,
        }
      : {
          type: 'spring' as const,
          stiffness: 180,
          damping: 22,
          mass: 0.95,
        };

  const headTransition = isError
    ? { duration: prefersReducedMotion ? 0.01 : 0.55, ease: 'easeInOut' as const }
    : { type: 'spring' as const, stiffness: 150, damping: 18 };

  const meta = PANDA_STATE_META[state];

  // IDs scoped per instance to prevent SVG gradient collisions
  const furWhite = `${uid}-fur-white`;
  const furDark = `${uid}-fur-dark`;
  const furBelly = `${uid}-fur-belly`;
  const pawPad = `${uid}-paw-pad`;
  const irisGrad = `${uid}-iris`;
  const bambooGrad = `${uid}-bamboo`;
  const leafGrad = `${uid}-leaf`;
  const cheekGrad = `${uid}-cheek`;
  const noseGrad = `${uid}-nose`;
  const groundShadow = `${uid}-ground`;
  const auraGrad = `${uid}-aura`;

  return (
    <div
      className={cn('relative flex flex-col items-center select-none', className)}
      data-panda-state={state}
    >
      <div className="relative w-full aspect-[420/400]">
        {/* Subtle soft background aura */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-6 rounded-full blur-2xl transition-[background] duration-500"
          style={{
            background: isError
              ? 'radial-gradient(circle, rgba(248,113,113,0.22) 0%, transparent 70%)'
              : isSuccess
                ? 'radial-gradient(circle, rgba(16,185,129,0.34) 0%, rgba(110,231,183,0.16) 45%, transparent 72%)'
                : 'radial-gradient(circle, rgba(134,239,172,0.28) 0%, rgba(16,185,129,0.1) 48%, transparent 72%)',
          }}
          initial={{ opacity: 0.45, scale: 1 }}
          animate={{
            opacity: isSuccess ? 0.72 : isPasswordHidden ? 0.35 : 0.48,
            scale: isSuccess && !prefersReducedMotion ? [1, 1.08, 1] : 1,
          }}
          transition={{ duration: 0.5 }}
        />

        <svg
          viewBox="0 0 420 400"
          className="pointer-events-none relative z-10 h-full w-full overflow-visible"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            {/* Fluffy cream-white fur */}
            <radialGradient id={furWhite} cx="46%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="68%" stopColor="#F5F3EE" />
              <stop offset="92%" stopColor="#E3DED4" />
              <stop offset="100%" stopColor="#D3CCC0" />
            </radialGradient>

            {/* Belly shading */}
            <radialGradient id={furBelly} cx="50%" cy="38%" r="62%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="62%" stopColor="#F2EFE8" />
              <stop offset="100%" stopColor="#CBC5B8" />
            </radialGradient>

            {/* Soft charcoal fur with plush top sheen */}
            <radialGradient id={furDark} cx="36%" cy="28%" r="76%">
              <stop offset="0%" stopColor="#464C56" />
              <stop offset="48%" stopColor="#262A31" />
              <stop offset="86%" stopColor="#16181D" />
              <stop offset="100%" stopColor="#0E1014" />
            </radialGradient>

            {/* Warm taupe-pink paw pads matching reference panda */}
            <radialGradient id={pawPad} cx="42%" cy="34%" r="70%">
              <stop offset="0%" stopColor="#DFC0A8" />
              <stop offset="65%" stopColor="#C19A82" />
              <stop offset="100%" stopColor="#9A7662" />
            </radialGradient>

            {/* Expressive dark warm-brown glossy eye iris */}
            <radialGradient id={irisGrad} cx="42%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#5D3A24" />
              <stop offset="42%" stopColor="#291810" />
              <stop offset="100%" stopColor="#0D0A09" />
            </radialGradient>

            {/* Fresh green bamboo stalk */}
            <linearGradient id={bambooGrad} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#9CE168" />
              <stop offset="42%" stopColor="#6FB842" />
              <stop offset="82%" stopColor="#4B8B28" />
              <stop offset="100%" stopColor="#35661B" />
            </linearGradient>

            {/* Bamboo leaf */}
            <linearGradient id={leafGrad} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8FD45B" />
              <stop offset="55%" stopColor="#5DA334" />
              <stop offset="100%" stopColor="#3B721D" />
            </linearGradient>

            {/* Rosy shy/happy blush */}
            <radialGradient id={cheekGrad} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FF9BB0" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#FF9BB0" stopOpacity="0" />
            </radialGradient>

            {/* Glossy nose */}
            <radialGradient id={noseGrad} cx="38%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#62524C" />
              <stop offset="48%" stopColor="#2E2624" />
              <stop offset="100%" stopColor="#141111" />
            </radialGradient>

            {/* Soft ground contact shadow */}
            <radialGradient id={groundShadow} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E293B" stopOpacity="0.22" />
              <stop offset="68%" stopColor="#1E293B" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#1E293B" stopOpacity="0" />
            </radialGradient>

            <radialGradient id={auraGrad} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Ground shadow */}
          <motion.ellipse
            cx="210"
            cy="374"
            rx="132"
            ry="18"
            fill={`url(#${groundShadow})`}
            initial={{ scaleX: 1, opacity: 1 }}
            animate={
              isSuccess && !prefersReducedMotion
                ? { scaleX: [1, 0.88, 1], opacity: [0.95, 0.65, 0.95] }
                : { scaleX: 1, opacity: 1 }
            }
            transition={{ duration: 0.6, ease: 'easeInOut' }}
            style={{ originX: '210px', originY: '374px' }}
          />

          {/* Subtle celebratory sparkles & bamboo leaves (SUCCESS ONLY) */}
          <AnimatePresence>
            {isSuccess && !prefersReducedMotion && (
              <motion.g
                key="celebration"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {[
                  { x: 96, y: 108, delay: 0, size: 9, color: '#10B981', dx: -16, dy: -22 },
                  { x: 326, y: 104, delay: 0.08, size: 10, color: '#F59E0B', dx: 18, dy: -26 },
                  { x: 146, y: 48, delay: 0.14, size: 8, color: '#34D399', dx: -8, dy: -22 },
                  { x: 274, y: 46, delay: 0.05, size: 8, color: '#FBBF24', dx: 10, dy: -20 },
                  { x: 70, y: 178, delay: 0.18, size: 7, color: '#6EE7B7', dx: -18, dy: -12 },
                  { x: 350, y: 172, delay: 0.12, size: 7, color: '#10B981', dx: 20, dy: -14 },
                ].map((s, idx) => (
                  <motion.g
                    key={idx}
                    initial={{ x: 0, y: 10, scale: 0, opacity: 0 }}
                    animate={{
                      x: [0, s.dx],
                      y: [10, s.dy],
                      scale: [0, 1.15, 0.9],
                      opacity: [0, 1, 0.25],
                      rotate: [0, idx % 2 === 0 ? 35 : -35],
                    }}
                    transition={{
                      duration: 1.05,
                      delay: s.delay,
                      repeat: Infinity,
                      repeatDelay: 0.35,
                      ease: 'easeOut',
                    }}
                    style={{ originX: `${s.x}px`, originY: `${s.y}px` }}
                  >
                    <path
                      d={`M ${s.x} ${s.y - s.size} L ${s.x + s.size * 0.28} ${s.y - s.size * 0.28} L ${s.x + s.size} ${s.y} L ${s.x + s.size * 0.28} ${s.y + s.size * 0.28} L ${s.x} ${s.y + s.size} L ${s.x - s.size * 0.28} ${s.y + s.size * 0.28} L ${s.x - s.size} ${s.y} L ${s.x - s.size * 0.28} ${s.y - s.size * 0.28} Z`}
                      fill={s.color}
                    />
                  </motion.g>
                ))}
              </motion.g>
            )}
          </AnimatePresence>

          {/* Subtle error indicator (? + soft sweat drop) */}
          <AnimatePresence>
            {isError && (
              <motion.g
                key="error-mark"
                initial={{ opacity: 0, y: 8, scale: 0.7 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.8 }}
                transition={{ type: 'spring', stiffness: 320, damping: 20 }}
              >
                <text
                  x="324"
                  y="92"
                  fill="#EF4444"
                  fontSize="30"
                  fontWeight="800"
                  fontFamily="Plus Jakarta Sans, Inter, sans-serif"
                  transform="rotate(12 324 92)"
                >
                  ?
                </text>
                {/* Tiny sweat drop */}
                <path
                  d="M 294 128 C 294 128 302 140 302 146 C 302 151 298.5 154 294 154 C 289.5 154 286 151 286 146 C 286 140 294 128 294 128 Z"
                  fill="#93C5FD"
                  opacity="0.88"
                />
                <circle cx="291.5" cy="145" r="2" fill="#FFFFFF" opacity="0.8" />
              </motion.g>
            )}
          </AnimatePresence>

          {/* Main Panda Group (subtle joyful hop on success, gentle breathing otherwise) */}
          <motion.g
            animate={
              isSuccess && !prefersReducedMotion
                ? { y: [0, -14, 0, -6, 0] }
                : isError && !prefersReducedMotion
                  ? { x: [0, -6, 6, -4, 4, 0] }
                  : !prefersReducedMotion
                    ? { y: [0, -2.5, 0] }
                    : { y: 0 }
            }
            transition={
              isSuccess
                ? { duration: 0.78, ease: 'easeOut' }
                : isError
                  ? { duration: 0.5, ease: 'easeInOut' }
                  : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
            }
          >
            {/* ==================== BODY & TORSO ==================== */}
            <motion.g
              style={{ originX: '210px', originY: '350px' }}
              animate={
                !prefersReducedMotion
                  ? { scaleX: [1, 1.016, 1], scaleY: [1, 0.99, 1] }
                  : { scaleX: 1, scaleY: 1 }
              }
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
            >
              {/* Dark charcoal upper shoulders / back fluff */}
              <ellipse cx="210" cy="274" rx="102" ry="86" fill={`url(#${furDark})`} />
              {/* Cute rounded white belly */}
              <ellipse cx="210" cy="296" rx="82" ry="71" fill={`url(#${furBelly})`} />
              {/* Subtle soft belly shading arc */}
              <path
                d="M 142 320 Q 210 356 278 320"
                fill="none"
                stroke="#C5BEB1"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.35"
              />
            </motion.g>

            {/* ==================== SITTING BACK FEET ==================== */}
            {/* Left foot */}
            <g transform="translate(132, 336) rotate(-14)">
              <ellipse cx="0" cy="0" rx="44" ry="42" fill={`url(#${furDark})`} />
              <ellipse cx="-2" cy="8" rx="22" ry="20" fill={`url(#${pawPad})`} />
              {/* 4 cute toe beans */}
              <ellipse cx="-20" cy="-14" rx="6.5" ry="7.8" fill={`url(#${pawPad})`} transform="rotate(-24 -20 -14)" />
              <ellipse cx="-7" cy="-21" rx="6.5" ry="8.2" fill={`url(#${pawPad})`} transform="rotate(-8 -7 -21)" />
              <ellipse cx="7" cy="-20" rx="6.5" ry="8" fill={`url(#${pawPad})`} transform="rotate(10 7 -20)" />
              <ellipse cx="19" cy="-12" rx="6" ry="7.2" fill={`url(#${pawPad})`} transform="rotate(26 19 -12)" />
            </g>

            {/* Right foot */}
            <g transform="translate(288, 336) rotate(14)">
              <ellipse cx="0" cy="0" rx="44" ry="42" fill={`url(#${furDark})`} />
              <ellipse cx="2" cy="8" rx="22" ry="20" fill={`url(#${pawPad})`} />
              {/* 4 cute toe beans */}
              <ellipse cx="-19" cy="-12" rx="6" ry="7.2" fill={`url(#${pawPad})`} transform="rotate(-26 -19 -12)" />
              <ellipse cx="-7" cy="-20" rx="6.5" ry="8" fill={`url(#${pawPad})`} transform="rotate(-10 -7 -20)" />
              <ellipse cx="7" cy="-21" rx="6.5" ry="8.2" fill={`url(#${pawPad})`} transform="rotate(8 7 -21)" />
              <ellipse cx="20" cy="-14" rx="6.5" ry="7.8" fill={`url(#${pawPad})`} transform="rotate(24 20 -14)" />
            </g>

            {/* ==================== HEAD GROUP ==================== */}
            <motion.g
              style={{ originX: '210px', originY: '210px' }}
              animate={{
                rotate: headRotate,
                x: headX,
                y: headY,
              }}
              transition={headTransition}
            >
              {/* Left Ear */}
              <motion.g
                style={{ originX: '132px', originY: '98px' }}
                animate={
                  !prefersReducedMotion && isTypingOrSuccess(state)
                    ? { rotate: [0, -4, 0] }
                    : { rotate: 0 }
                }
                transition={{ duration: 0.7, repeat: isSuccess ? 1 : 0 }}
              >
                <circle cx="128" cy="82" r="35" fill={`url(#${furDark})`} />
                <circle cx="131" cy="86" r="19" fill="#181A1F" opacity="0.5" />
                <path
                  d="M 106 66 Q 119 52 138 56"
                  fill="none"
                  stroke="#5E6572"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  opacity="0.4"
                />
              </motion.g>

              {/* Right Ear */}
              <motion.g
                style={{ originX: '288px', originY: '98px' }}
                animate={
                  !prefersReducedMotion && isTypingOrSuccess(state)
                    ? { rotate: [0, 4, 0] }
                    : { rotate: 0 }
                }
                transition={{ duration: 0.7, repeat: isSuccess ? 1 : 0, delay: 0.08 }}
              >
                <circle cx="292" cy="82" r="35" fill={`url(#${furDark})`} />
                <circle cx="289" cy="86" r="19" fill="#181A1F" opacity="0.5" />
                <path
                  d="M 314 66 Q 301 52 282 56"
                  fill="none"
                  stroke="#5E6572"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  opacity="0.4"
                />
              </motion.g>

              {/* Head Silhouette — plush wide baby panda cheeks */}
              <path
                d="M 210 66
                   C 274 66, 314 106, 316 164
                   C 318 212, 276 238, 210 238
                   C 144 238, 102 212, 104 164
                   C 106 106, 146 66, 210 66 Z"
                fill={`url(#${furWhite})`}
              />

              {/* Subtle cheek tufts for plushness */}
              <ellipse cx="122" cy="186" rx="18" ry="14" fill="#FFFFFF" opacity="0.55" />
              <ellipse cx="298" cy="186" rx="18" ry="14" fill="#FFFFFF" opacity="0.55" />

              {/* Soft Eye Patches (angled outward slightly like the reference) */}
              <ellipse
                cx="158"
                cy="160"
                rx="32"
                ry="38"
                fill={`url(#${furDark})`}
                transform="rotate(20 158 160)"
              />
              <ellipse
                cx="262"
                cy="160"
                rx="32"
                ry="38"
                fill={`url(#${furDark})`}
                transform="rotate(-20 262 160)"
              />

              {/* ==================== EYES & EYELIDS ==================== */}
              {/* Left Eye */}
              <g>
                {/* Happy crescent eye (success only) */}
                {isSuccess ? (
                  <motion.path
                    d="M 145 162 Q 163 142 181 162"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.35 }}
                  />
                ) : (
                  <g>
                    {/* Sclera */}
                    <circle cx="163" cy="159" r="19" fill="#FFFDF8" />
                    {/* Iris + Pupil */}
                    <motion.g
                      animate={{ x: pupilX, y: pupilY }}
                      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                    >
                      <circle cx="163" cy="159" r="14.5" fill={`url(#${irisGrad})`} />
                      <circle cx="163" cy="159" r="8.2" fill="#0A0908" />
                      {/* Big glossy curved catchlight */}
                      <ellipse
                        cx="158"
                        cy="152.5"
                        rx="4.8"
                        ry="3.6"
                        fill="#FFFFFF"
                        transform="rotate(-24 158 152.5)"
                      />
                      {/* Secondary tiny sparkle */}
                      <circle cx="168.5" cy="165" r="2.2" fill="#FFFFFF" opacity="0.88" />
                    </motion.g>
                    {/* Upper eyelid for natural blinking & gentle error squint */}
                    <motion.path
                      d="M 142 140 Q 163 136 184 140 L 184 180 L 142 180 Z"
                      fill="#1B1E24"
                      style={{ originX: '163px', originY: '139px' }}
                      animate={{
                        scaleY: isBlinking || isPasswordHidden ? 1 : isError ? 0.34 : 0.04,
                        rotate: isError ? -10 : 0,
                      }}
                      transition={{ duration: isBlinking ? 0.08 : 0.22 }}
                    />
                  </g>
                )}
              </g>

              {/* Right Eye */}
              <g>
                {isSuccess ? (
                  <motion.path
                    d="M 239 162 Q 257 142 275 162"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.35, delay: 0.04 }}
                  />
                ) : (
                  <g>
                    {/* Sclera */}
                    <circle cx="257" cy="159" r="19" fill="#FFFDF8" />
                    {/* Iris + Pupil */}
                    <motion.g
                      animate={{ x: pupilX, y: pupilY }}
                      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                    >
                      <circle cx="257" cy="159" r="14.5" fill={`url(#${irisGrad})`} />
                      <circle cx="257" cy="159" r="8.2" fill="#0A0908" />
                      {/* Big glossy curved catchlight */}
                      <ellipse
                        cx="252"
                        cy="152.5"
                        rx="4.8"
                        ry="3.6"
                        fill="#FFFFFF"
                        transform="rotate(-24 252 152.5)"
                      />
                      {/* Secondary tiny sparkle */}
                      <circle cx="262.5" cy="165" r="2.2" fill="#FFFFFF" opacity="0.88" />
                    </motion.g>
                    {/* Upper eyelid for natural blinking & gentle error squint */}
                    <motion.path
                      d="M 236 140 Q 257 136 278 140 L 278 180 L 236 180 Z"
                      fill="#1B1E24"
                      style={{ originX: '257px', originY: '139px' }}
                      animate={{
                        scaleY: isBlinking || isPasswordHidden ? 1 : isError ? 0.34 : 0.04,
                        rotate: isError ? 10 : 0,
                      }}
                      transition={{ duration: isBlinking ? 0.08 : 0.22 }}
                    />
                  </g>
                )}
              </g>

              {/* Soft Confused/Concerned Brows (Error only) */}
              <AnimatePresence>
                {isError && (
                  <motion.g
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <path
                      d="M 140 129 Q 156 121 174 128"
                      fill="none"
                      stroke="#1F242D"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 246 128 Q 264 121 280 129"
                      fill="none"
                      stroke="#1F242D"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                    />
                  </motion.g>
                )}
              </AnimatePresence>

              {/* Cute Rosy Blush Cheeks (shy password & happy success) */}
              <motion.ellipse
                cx="128"
                cy="196"
                rx="18"
                ry="11"
                fill={`url(#${cheekGrad})`}
                initial={{ opacity: 0.22 }}
                animate={{ opacity: isPasswordHidden || isSuccess ? 0.95 : isPasswordVisible ? 0.5 : 0.22 }}
                transition={{ duration: 0.35 }}
              />
              <motion.ellipse
                cx="292"
                cy="196"
                rx="18"
                ry="11"
                fill={`url(#${cheekGrad})`}
                initial={{ opacity: 0.22 }}
                animate={{ opacity: isPasswordHidden || isSuccess ? 0.95 : isPasswordVisible ? 0.5 : 0.22 }}
                transition={{ duration: 0.35 }}
              />

              {/* Raised fluffy snout/muzzle */}
              <ellipse cx="210" cy="204" rx="37" ry="26" fill="#FFFFFF" opacity="0.92" />

              {/* Cute rounded heart-triangular nose */}
              <path
                d="M 192 191
                   C 192 184, 228 184, 228 191
                   C 228 198, 217 205, 210 205
                   C 203 205, 192 198, 192 191 Z"
                fill={`url(#${noseGrad})`}
              />
              {/* Nose highlight */}
              <ellipse
                cx="204"
                cy="189.5"
                rx="6.2"
                ry="2.6"
                fill="#FFFFFF"
                opacity="0.42"
                transform="rotate(-10 204 189.5)"
              />

              {/* Expressive Mouth — chews bamboo, smiles on success, gentle frown on error */}
              <motion.g
                style={{ originX: '210px', originY: '211px' }}
                animate={
                  isChewing
                    ? { scaleY: [1, 0.72, 1.08, 0.85, 1], y: [0, 1.2, -0.4, 0.8, 0] }
                    : { scaleY: 1, y: 0 }
                }
                transition={
                  isChewing
                    ? { duration: 0.95, repeat: Infinity, ease: 'easeInOut' }
                    : { duration: 0.2 }
                }
              >
                {isSuccess ? (
                  <g>
                    <path
                      d="M 192 210 Q 210 232 228 210 Z"
                      fill="#E16E80"
                    />
                    <path
                      d="M 192 210 Q 210 218 228 210"
                      fill="none"
                      stroke="#2A2220"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    {/* Vertical philtrum line */}
                    <line x1="210" y1="204" x2="210" y2="211" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
                  </g>
                ) : isError ? (
                  <g>
                    <line x1="210" y1="204" x2="210" y2="212" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
                    <path
                      d="M 195 219 Q 210 209 225 219"
                      fill="none"
                      stroke="#2A2220"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                  </g>
                ) : isPasswordHidden ? (
                  <g>
                    <line x1="210" y1="204" x2="210" y2="211" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
                    <path
                      d="M 200 214 Q 210 219 220 214"
                      fill="none"
                      stroke="#2A2220"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                  </g>
                ) : isPasswordVisible ? (
                  <g>
                    <line x1="210" y1="204" x2="210" y2="211" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
                    <ellipse cx="210" cy="216" rx="6" ry="4.5" fill="#2A2220" />
                    <ellipse cx="210" cy="217.5" rx="3.4" ry="1.8" fill="#E16E80" />
                  </g>
                ) : (
                  <g>
                    {/* Sweet cat/panda chewing mouth */}
                    <line x1="210" y1="204" x2="210" y2="210" stroke="#2A2220" strokeWidth="2.8" strokeLinecap="round" />
                    <path
                      d="M 193 211 Q 201.5 220 210 211 Q 218.5 220 227 211"
                      fill="none"
                      stroke="#2A2220"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                )}
              </motion.g>
            </motion.g>

            {/* ==================== BAMBOO STALK & LEAVES ==================== */}
            <motion.g
              style={{ originX: '210px', originY: '245px' }}
              animate={
                isPasswordHidden
                  ? { y: 42, rotate: -7, scale: 0.96 }
                  : isPasswordVisible
                    ? { y: 26, rotate: -3, scale: 0.98 }
                    : isSuccess
                      ? { y: 50, rotate: 6, scale: 0.94 }
                      : isError
                        ? { y: 34, rotate: -10, scale: 0.95 }
                        : isChewing
                          ? { y: [0, -2.5, 1.5, -1, 0], rotate: [-1, 1.2, -0.6, 0.4, -1] }
                          : { y: 0, rotate: 0 }
              }
              transition={
                isChewing
                  ? { duration: 0.95, repeat: Infinity, ease: 'easeInOut' }
                  : { type: 'spring', stiffness: 160, damping: 20 }
              }
            >
              {/* Small secondary shoot nibbled near mouth */}
              <g transform="rotate(-24 218 228)">
                <rect x="200" y="218" width="98" height="10" rx="5" fill={`url(#${bambooGrad})`} />
                <line x1="234" y1="217" x2="234" y2="229" stroke="#36621C" strokeWidth="2" />
                <line x1="268" y1="217" x2="268" y2="229" stroke="#36621C" strokeWidth="2" />
              </g>

              {/* Main diagonal bamboo stalk */}
              <g transform="rotate(-18 196 244)">
                <rect x="66" y="236" width="246" height="15" rx="7" fill={`url(#${bambooGrad})`} />
                {/* Glossy highlight strip */}
                <rect x="74" y="239" width="230" height="3.5" rx="1.75" fill="#C9F39E" opacity="0.55" />
                {/* Bamboo node rings */}
                {[114, 168, 224, 274].map((nx) => (
                  <g key={nx}>
                    <rect x={nx - 2} y="234.5" width="4" height="18" rx="2" fill="#35661B" />
                    <rect x={nx + 1.5} y="235.5" width="1.8" height="16" rx="0.9" fill="#B5EB84" opacity="0.6" />
                  </g>
                ))}
                {/* End cut opening */}
                <ellipse cx="312" cy="243.5" rx="3.5" ry="7.2" fill="#B9E98B" />
                <ellipse cx="312" cy="243.5" rx="1.8" ry="4" fill="#639E35" />

                {/* Sprouting bamboo leaf cluster on right tip */}
                <motion.g
                  style={{ originX: '306px', originY: '238px' }}
                  animate={
                    !prefersReducedMotion
                      ? { rotate: [-2, 4, -2] }
                      : { rotate: 0 }
                  }
                  transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <path
                    d="M 304 238 C 324 226, 348 220, 368 226 C 350 236, 326 240, 304 238 Z"
                    fill={`url(#${leafGrad})`}
                  />
                  <path
                    d="M 306 239 C 326 240, 350 248, 366 264 C 344 260, 322 250, 306 239 Z"
                    fill={`url(#${leafGrad})`}
                  />
                  <path
                    d="M 294 236 C 314 218, 336 204, 356 202 C 340 218, 318 230, 294 236 Z"
                    fill="#78C244"
                  />
                </motion.g>
              </g>
            </motion.g>

            {/* ==================== FRONT ARMS / PAWS ==================== */}
            {/* Left Paw — holds bamboo when awake, sweeps UP to completely cover LEFT eye when shy! */}
            <motion.g
              style={{ originX: '152px', originY: '240px' }}
              animate={
                isPasswordHidden
                  ? { x: 11, y: -80, rotate: 22, scale: 1.08 }
                  : isPasswordVisible
                    ? { x: -12, y: 18, rotate: -14, scale: 0.98 }
                    : isSuccess
                      ? { x: -24, y: -14, rotate: -26, scale: 1.03 }
                      : isError
                        ? { x: -10, y: 20, rotate: -12, scale: 0.98 }
                        : isChewing
                          ? { x: 0, y: [0, -2.5, 1.5, -1, 0], rotate: [0, 1.5, -1, 0] }
                          : { x: 0, y: 0, rotate: 0, scale: 1 }
              }
              transition={
                isChewing
                  ? { duration: 0.95, repeat: Infinity, ease: 'easeInOut' }
                  : pawTransition
              }
            >
              {/* Shoulder connection sleeve */}
              <ellipse cx="144" cy="258" rx="34" ry="44" fill={`url(#${furDark})`} transform="rotate(-18 144 258)" />
              {/* Plump rounded paw tip */}
              <ellipse cx="152" cy="236" rx="36" ry="38" fill={`url(#${furDark})`} />
              {/* Subtle plush fur highlight */}
              <path
                d="M 129 218 Q 144 204 166 212"
                fill="none"
                stroke="#646C7A"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.35"
              />
              {/* Tiny soft inner toe marks */}
              <ellipse cx="139" cy="236" rx="4" ry="2.2" fill="#8C7B72" opacity="0.5" transform="rotate(-14 139 236)" />
              <ellipse cx="149" cy="242" rx="4" ry="2.2" fill="#8C7B72" opacity="0.5" transform="rotate(-8 149 242)" />
              <ellipse cx="160" cy="240" rx="4" ry="2.2" fill="#8C7B72" opacity="0.5" transform="rotate(6 160 240)" />
            </motion.g>

            {/* Right Paw — holds bamboo when awake, sweeps UP to completely cover RIGHT eye when shy! */}
            <motion.g
              style={{ originX: '268px', originY: '224px' }}
              animate={
                isPasswordHidden
                  ? { x: -11, y: -64, rotate: -22, scale: 1.08 }
                  : isPasswordVisible
                    ? { x: 14, y: 26, rotate: 14, scale: 0.98 }
                    : isSuccess
                      ? { x: 24, y: -12, rotate: 26, scale: 1.03 }
                      : isError
                        ? { x: 10, y: 24, rotate: 12, scale: 0.98 }
                        : isChewing
                          ? { x: 0, y: [0, -2.5, 1.5, -1, 0], rotate: [0, -1.5, 1, 0] }
                          : { x: 0, y: 0, rotate: 0, scale: 1 }
              }
              transition={
                isChewing
                  ? { duration: 0.95, repeat: Infinity, ease: 'easeInOut' }
                  : pawTransition
              }
            >
              {/* Shoulder connection sleeve */}
              <ellipse cx="276" cy="252" rx="34" ry="44" fill={`url(#${furDark})`} transform="rotate(18 276 252)" />
              {/* Plump rounded paw tip */}
              <ellipse cx="268" cy="224" rx="36" ry="38" fill={`url(#${furDark})`} />
              {/* Subtle plush fur highlight */}
              <path
                d="M 254 202 Q 274 196 290 212"
                fill="none"
                stroke="#646C7A"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.35"
              />
              {/* Tiny soft inner toe marks */}
              <ellipse cx="260" cy="228" rx="4" ry="2.2" fill="#8C7B72" opacity="0.5" transform="rotate(-6 260 228)" />
              <ellipse cx="271" cy="230" rx="4" ry="2.2" fill="#8C7B72" opacity="0.5" transform="rotate(8 271 230)" />
              <ellipse cx="281" cy="224" rx="4" ry="2.2" fill="#8C7B72" opacity="0.5" transform="rotate(14 281 224)" />
            </motion.g>
          </motion.g>
        </svg>
      </div>

      {/* Expressive status pill synced to panda animation state */}
      <div className="mt-2 h-7 flex items-center justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={state}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 5, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-sm backdrop-blur-sm',
              meta.tone,
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isError
                  ? 'bg-red-500'
                  : isPasswordHidden
                    ? 'bg-slate-500'
                    : isPasswordVisible
                      ? 'bg-amber-500'
                      : 'bg-emerald-500',
              )}
            />
            {meta.label}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
});

function isTypingOrSuccess(state: PandaState): boolean {
  return state === 'typing' || state === 'success';
}
