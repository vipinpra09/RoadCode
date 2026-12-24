import { motion, useReducedMotion } from 'framer-motion';
import { memo, useId } from 'react';
import { cn } from '../../lib/utils';
import { PandaSleepAnimation } from './PandaSleepAnimation';
import { PandaWakeAnimation } from './PandaWakeAnimation';

export type PandaEmptyStateType =
  | 'roadmaps'
  | 'tasks'
  | 'achievements'
  | 'activity'
  | 'search'
  | 'bookmarks'
  | 'notifications'
  | 'generic';

export type PandaMood = 'sleep' | 'wake' | 'thinking' | 'happy';

export interface PandaIllustrationProps {
  type?: PandaEmptyStateType;
  mood?: PandaMood;
  className?: string;
}

const ARIA_LABELS: Record<PandaEmptyStateType, string> = {
  roadmaps: 'Sleeping panda resting on a bamboo pillow waiting for a roadmap',
  tasks: 'Sleeping panda resting beside an empty checklist',
  achievements: 'Sleeping panda resting beside an empty trophy shelf',
  activity: 'Sleeping panda resting beside a closed notebook',
  search: 'Curious panda looking around with a magnifying glass',
  bookmarks: 'Sleeping panda hugging an empty bookmark ribbon',
  notifications: 'Peacefully sleeping panda enjoying a quiet moment',
  generic: 'Peacefully sleeping panda resting on bamboo leaves',
};

export const PandaIllustration = memo(function PandaIllustration({
  type = 'generic',
  mood = 'sleep',
  className,
}: PandaIllustrationProps) {
  const prefersReducedMotion = useReducedMotion();
  const uid = useId().replace(/:/g, '');

  const isSleeping = mood === 'sleep';
  const isWake = mood === 'wake';
  const isThinking = mood === 'thinking';
  const isHappy = mood === 'happy';

  const furWhite = `${uid}-white`;
  const furDark = `${uid}-dark`;
  const bamboo = `${uid}-bamboo`;
  const leaf = `${uid}-leaf`;
  const shadow = `${uid}-shadow`;
  const blush = `${uid}-blush`;
  const pad = `${uid}-pad`;

  return (
    <div
      role="img"
      aria-label={ARIA_LABELS[type]}
      data-panda-mood={mood}
      data-panda-type={type}
      className={cn('relative mx-auto w-full select-none', className)}
    >
      <svg
        viewBox="0 0 260 176"
        className="h-full w-full overflow-visible"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <radialGradient id={furWhite} cx="45%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="72%" stopColor="#F5F3EE" />
            <stop offset="100%" stopColor="#DDD7CB" />
          </radialGradient>

          <radialGradient id={furDark} cx="36%" cy="28%" r="76%">
            <stop offset="0%" stopColor="#464D57" />
            <stop offset="52%" stopColor="#252930" />
            <stop offset="100%" stopColor="#13161B" />
          </radialGradient>

          <linearGradient id={bamboo} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9CE168" />
            <stop offset="50%" stopColor="#69B33C" />
            <stop offset="100%" stopColor="#3F7A21" />
          </linearGradient>

          <linearGradient id={leaf} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#86D455" />
            <stop offset="100%" stopColor="#458225" />
          </linearGradient>

          <radialGradient id={shadow} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
            <stop offset="70%" stopColor="#0F172A" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={blush} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FF9BB0" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#FF9BB0" stopOpacity="0" />
          </radialGradient>

          <radialGradient id={pad} cx="42%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#DEC0A9" />
            <stop offset="100%" stopColor="#A9826C" />
          </radialGradient>
        </defs>

        {/* Subtle swaying background bamboo leaves */}
        <motion.g
          style={{ originX: '44px', originY: '126px' }}
          animate={
            prefersReducedMotion ? { rotate: 0 } : { rotate: [-2.5, 2.5, -2.5] }
          }
          transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
          opacity="0.72"
        >
          <path
            d="M 42 126 C 24 108, 18 88, 22 68 C 36 86, 44 104, 42 126 Z"
            fill={`url(#${leaf})`}
          />
          <path
            d="M 44 128 C 22 118, 10 104, 6 88 C 24 98, 38 110, 44 128 Z"
            fill="#9CE168"
            opacity="0.85"
          />
        </motion.g>

        <motion.g
          style={{ originX: '214px', originY: '126px' }}
          animate={
            prefersReducedMotion ? { rotate: 0 } : { rotate: [2, -2, 2] }
          }
          transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
          opacity="0.58"
        >
          <path
            d="M 212 126 C 228 108, 236 88, 234 70 C 220 88, 212 104, 212 126 Z"
            fill={`url(#${leaf})`}
          />
        </motion.g>

        {/* Soft ground contact shadow */}
        <motion.ellipse
          cx="126"
          cy="152"
          rx="84"
          ry="11"
          fill={`url(#${shadow})`}
          initial={{ scaleX: 1, opacity: 1 }}
          animate={
            isHappy && !prefersReducedMotion
              ? { scaleX: [1, 0.86, 1], opacity: [1, 0.65, 1] }
              : { scaleX: 1, opacity: 1 }
          }
          transition={{ duration: 0.55 }}
          style={{ originX: '126px', originY: '152px' }}
        />

        {/* Bamboo pillow / resting branch base */}
        <g transform="translate(0, 6)">
          <rect x="34" y="130" width="166" height="14" rx="7" fill={`url(#${bamboo})`} />
          <rect x="42" y="132.5" width="150" height="3" rx="1.5" fill="#C9F39E" opacity="0.5" />
          <rect x="74" y="128.5" width="3.5" height="17" rx="1.75" fill="#35661B" />
          <rect x="132" y="128.5" width="3.5" height="17" rx="1.75" fill="#35661B" />
          <rect x="176" y="128.5" width="3.5" height="17" rx="1.75" fill="#35661B" />
          <ellipse cx="200" cy="137" rx="3" ry="6.5" fill="#B9E98B" />
        </g>

        {/* Roadmaps pillow accent under head */}
        {(type === 'roadmaps' || type === 'generic') && (
          <g transform="translate(124, 118)">
            <ellipse cx="22" cy="12" rx="30" ry="13" fill="#DCFCE7" stroke="#6EE7B7" strokeWidth="1.5" />
            <path d="M 4 12 Q 22 4 40 12" fill="none" stroke="#86EFAC" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        {/* ==================== MAIN PANDA FIGURE ==================== */}
        <motion.g
          animate={
            isHappy && !prefersReducedMotion
              ? { y: [0, -14, 0, -6, 0] }
              : isWake && !prefersReducedMotion
                ? { y: -4 }
                : isThinking && !prefersReducedMotion
                  ? { y: -2 }
                  : prefersReducedMotion
                    ? { y: 0 }
                    : { y: [0, -2, 0] }
          }
          transition={
            isHappy
              ? { duration: 0.72, ease: 'easeOut' }
              : isSleeping
                ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
                : { type: 'spring', stiffness: 180, damping: 18 }
          }
        >
          {/* Body (lounging horizontally when sleeping, perks up gently when awake/happy/thinking) */}
          <motion.g
            style={{ originX: '108px', originY: '132px' }}
            animate={
              isSleeping && !prefersReducedMotion
                ? { scaleX: [1, 1.028, 1], scaleY: [1, 0.975, 1] }
                : isHappy
                  ? { scaleX: 0.96, scaleY: 1.04 }
                  : { scaleX: 1, scaleY: 1 }
            }
            transition={
              isSleeping
                ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
                : { type: 'spring', stiffness: 180, damping: 18 }
            }
          >
            {/* Rounded sleeping back/rump */}
            <ellipse cx="88" cy="116" rx="46" ry="30" fill={`url(#${furDark})`} />
            {/* Soft fluffy white torso */}
            <ellipse cx="98" cy="122" rx="34" ry="23" fill={`url(#${furWhite})`} />
            {/* Tucked cute back paw */}
            <g transform="translate(56, 131) rotate(-18)">
              <ellipse cx="0" cy="0" rx="16" ry="13" fill={`url(#${furDark})`} />
              <ellipse cx="-2" cy="2" rx="7" ry="6" fill={`url(#${pad})`} />
              <circle cx="-8" cy="-4" r="2.2" fill={`url(#${pad})`} />
              <circle cx="-2" cy="-7" r="2.2" fill={`url(#${pad})`} />
              <circle cx="4" cy="-5" r="2.1" fill={`url(#${pad})`} />
            </g>
          </motion.g>

          {/* Head */}
          <motion.g
            style={{ originX: '140px', originY: '108px' }}
            animate={
              isThinking
                ? { rotate: prefersReducedMotion ? -6 : [-6, 5, -6], y: -12, x: -6 }
                : isHappy
                  ? { rotate: 0, y: -16, x: -4 }
                  : isWake
                    ? { rotate: 3, y: -10, x: -2 }
                    : prefersReducedMotion
                      ? { rotate: 6, y: 0, x: 0 }
                      : { rotate: [5, 7.5, 5], y: [0, -1.5, 0], x: 0 }
            }
            transition={
              isThinking
                ? { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
                : isSleeping
                  ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
                  : { type: 'spring', stiffness: 170, damping: 18 }
            }
          >
            {/* Ears with occasional gentle twitch */}
            <motion.circle
              cx="114"
              cy="68"
              r="14.5"
              fill={`url(#${furDark})`}
              style={{ originX: '114px', originY: '78px' }}
              animate={
                isSleeping && !prefersReducedMotion
                  ? { rotate: [0, 0, -5, 0, 0] }
                  : { rotate: 0 }
              }
              transition={{ duration: 4.5, repeat: Infinity, times: [0, 0.7, 0.78, 0.86, 1] }}
            />
            <circle cx="166" cy="68" r="14.5" fill={`url(#${furDark})`} />

            {/* Fluffy round head */}
            <ellipse cx="140" cy="98" rx="40" ry="34" fill={`url(#${furWhite})`} />

            {/* Classic eye patches */}
            <ellipse
              cx="124"
              cy="97"
              rx="12.5"
              ry="14.5"
              fill={`url(#${furDark})`}
              transform="rotate(18 124 97)"
            />
            <ellipse
              cx="156"
              cy="97"
              rx="12.5"
              ry="14.5"
              fill={`url(#${furDark})`}
              transform="rotate(-18 156 97)"
            />

            {/* Eyes based on mood */}
            {isSleeping ? (
              <g stroke="#F8FAFC" strokeWidth="2.8" strokeLinecap="round" fill="none">
                <path d="M 116 98 Q 124 104 132 98" />
                <path d="M 148 98 Q 156 104 164 98" />
              </g>
            ) : isHappy ? (
              <g stroke="#F8FAFC" strokeWidth="3" strokeLinecap="round" fill="none">
                <path d="M 116 99 Q 124 90 132 99" />
                <path d="M 148 99 Q 156 90 164 99" />
              </g>
            ) : (
              <g>
                {/* Open cute eyes for wake / thinking */}
                <circle cx="124.5" cy="96.5" r="7.2" fill="#FFFDF8" />
                <circle cx="155.5" cy="96.5" r="7.2" fill="#FFFDF8" />
                <motion.g
                  animate={
                    isThinking && !prefersReducedMotion
                      ? { x: [-1.5, 2.2, -1.5], y: [-0.5, 0.5, -0.5] }
                      : { x: 0, y: 0 }
                  }
                  transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <circle cx="124.5" cy="96.5" r="4.8" fill="#1C1410" />
                  <circle cx="122.7" cy="94.5" r="1.8" fill="#FFFFFF" />
                  <circle cx="155.5" cy="96.5" r="4.8" fill="#1C1410" />
                  <circle cx="153.7" cy="94.5" r="1.8" fill="#FFFFFF" />
                </motion.g>
              </g>
            )}

            {/* Rosy cheeks */}
            <motion.ellipse
              cx="111"
              cy="108"
              rx="7.5"
              ry="4.5"
              fill={`url(#${blush})`}
              initial={{ opacity: 0.45 }}
              animate={{ opacity: isHappy ? 0.95 : isWake ? 0.72 : 0.45 }}
              transition={{ duration: 0.3 }}
            />
            <motion.ellipse
              cx="169"
              cy="108"
              rx="7.5"
              ry="4.5"
              fill={`url(#${blush})`}
              initial={{ opacity: 0.45 }}
              animate={{ opacity: isHappy ? 0.95 : isWake ? 0.72 : 0.45 }}
              transition={{ duration: 0.3 }}
            />

            {/* Snout & nose */}
            <ellipse cx="140" cy="112" rx="14" ry="10" fill="#FFFFFF" opacity="0.92" />
            <path
              d="M 133.5 108 C 133.5 104.5, 146.5 104.5, 146.5 108 C 146.5 111, 142.5 114, 140 114 C 137.5 114, 133.5 111, 133.5 108 Z"
              fill="#282220"
            />
            <ellipse cx="137.5" cy="107.2" rx="2.2" ry="1" fill="#FFFFFF" opacity="0.45" />

            {/* Mouth */}
            {isHappy ? (
              <path
                d="M 132 116 Q 140 125 148 116 Z"
                fill="#E16E80"
                stroke="#282220"
                strokeWidth="1.6"
              />
            ) : isThinking ? (
              <path
                d="M 136 118 Q 140 115.5 144 118"
                fill="none"
                stroke="#282220"
                strokeWidth="2"
                strokeLinecap="round"
              />
            ) : isWake ? (
              <path
                d="M 133 116 Q 140 121.5 147 116"
                fill="none"
                stroke="#282220"
                strokeWidth="2"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M 136 117 Q 140 120 144 117"
                fill="none"
                stroke="#282220"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            )}
          </motion.g>

          {/* Front Paws */}
          <motion.g
            style={{ originX: '122px', originY: '132px' }}
            animate={
              isHappy && !prefersReducedMotion
                ? { y: -14, x: -6, rotate: -26 }
                : isWake
                  ? { y: -5, x: -3, rotate: -10 }
                  : { y: 0, x: 0, rotate: 0 }
            }
            transition={{ type: 'spring', stiffness: 190, damping: 18 }}
          >
            <ellipse cx="116" cy="134" rx="14" ry="11" fill={`url(#${furDark})`} />
          </motion.g>

          <motion.g
            style={{ originX: '154px', originY: '132px' }}
            animate={
              isHappy && !prefersReducedMotion
                ? { y: -16, x: 8, rotate: 28 }
                : isWake
                  ? { y: -6, x: 4, rotate: 12 }
                  : { y: 0, x: 0, rotate: 0 }
            }
            transition={{ type: 'spring', stiffness: 190, damping: 18 }}
          >
            <ellipse cx="152" cy="134" rx="14" ry="11" fill={`url(#${furDark})`} />
          </motion.g>

          {/* ==================== CONTEXTUAL SCENE PROPS ==================== */}
          {/* Bookmarks: Green bookmark ribbon hugged by panda */}
          {type === 'bookmarks' && (
            <g transform="translate(154, 118) rotate(-14)">
              <path
                d="M 0 0 L 20 0 L 20 34 L 10 26 L 0 34 Z"
                fill="#10B981"
                stroke="#047857"
                strokeWidth="1.5"
              />
              <circle cx="10" cy="9" r="3" fill="#D1FAE5" />
            </g>
          )}

          {/* Tasks: Empty checklist clipboard */}
          {type === 'tasks' && (
            <g transform="translate(184, 78) rotate(8)">
              <rect
                x="0"
                y="6"
                width="44"
                height="56"
                rx="6"
                fill="#FFFFFF"
                stroke="#94A3B8"
                strokeWidth="1.8"
              />
              <rect x="13" y="0" width="18" height="10" rx="3" fill="#10B981" />
              {[20, 33, 46].map((y) => (
                <g key={y}>
                  <rect
                    x="8"
                    y={y}
                    width="8"
                    height="8"
                    rx="2"
                    fill="#ECFDF5"
                    stroke="#6EE7B7"
                    strokeWidth="1.4"
                  />
                  <line
                    x1="21"
                    y1={y + 4}
                    x2="36"
                    y2={y + 4}
                    stroke="#CBD5E1"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </g>
              ))}
            </g>
          )}

          {/* Achievements: Empty trophy shelf */}
          {type === 'achievements' && (
            <g transform="translate(184, 78)">
              <rect x="0" y="54" width="52" height="7" rx="3.5" fill="#94A3B8" opacity="0.65" />
              <path
                d="M 14 14 H 38 V 28 C 38 35 32 40 26 40 C 20 40 14 35 14 28 Z"
                fill="#FEF3C7"
                fillOpacity="0.45"
                stroke="#F59E0B"
                strokeWidth="1.8"
                strokeDasharray="3.5 2.5"
              />
              <line x1="26" y1="40" x2="26" y2="50" stroke="#F59E0B" strokeWidth="1.8" strokeDasharray="3 2" />
              <rect x="18" y="49" width="16" height="5" rx="2" fill="#FDE68A" stroke="#F59E0B" strokeWidth="1.4" />
            </g>
          )}

          {/* Activity: Closed notebook with green bookmark */}
          {type === 'activity' && (
            <g transform="translate(182, 86) rotate(10)">
              <rect
                x="0"
                y="0"
                width="44"
                height="54"
                rx="5"
                fill="#F8FAFC"
                stroke="#64748B"
                strokeWidth="1.8"
              />
              <rect x="0" y="0" width="9" height="54" rx="3" fill="#059669" />
              <line x1="16" y1="16" x2="35" y2="16" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="16" y1="25" x2="32" y2="25" stroke="#CBD5E1" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M 30 54 L 30 62 L 34 59 L 38 62 L 38 54 Z" fill="#10B981" />
            </g>
          )}

          {/* Search: Curious magnifying glass */}
          {type === 'search' && (
            <motion.g
              style={{ originX: '176px', originY: '122px' }}
              animate={
                prefersReducedMotion
                  ? { rotate: 0 }
                  : { rotate: [-6, 10, -6], x: [-2, 3, -2] }
              }
              transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            >
              <line
                x1="176"
                y1="118"
                x2="198"
                y2="138"
                stroke="#475569"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              <circle
                cx="166"
                cy="108"
                r="17"
                fill="#E0F2FE"
                fillOpacity="0.65"
                stroke="#059669"
                strokeWidth="4"
              />
              <path
                d="M 157 101 Q 162 96 169 97"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.8"
                strokeLinecap="round"
                opacity="0.85"
              />
            </motion.g>
          )}

          {/* Notifications: Peaceful quiet bell */}
          {type === 'notifications' && (
            <g transform="translate(188, 86)">
              <path
                d="M 20 8 C 12 8 8 14 8 24 L 4 36 H 36 L 32 24 C 32 14 28 8 20 8 Z"
                fill="#ECFDF5"
                stroke="#10B981"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="20" cy="40" r="4" fill="#10B981" />
              <circle cx="20" cy="6" r="2.2" fill="#059669" />
            </g>
          )}
        </motion.g>

        {/* Floating Zzz sleep particles */}
        <PandaSleepAnimation active={isSleeping} />

        {/* Wake-up / Happy celebration sparkles */}
        <PandaWakeAnimation mode={isHappy ? 'happy' : isWake ? 'wake' : 'idle'} />
      </svg>
    </div>
  );
});
