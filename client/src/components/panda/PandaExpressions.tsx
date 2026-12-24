import { AnimatePresence, motion } from 'framer-motion';
import type { PandaMoodState } from './types';

export interface ExpressionConfig {
  label: string;
  useCrescentEyes: boolean;
  eyesClosed: boolean;
  showConcernedBrows: boolean;
  blushOpacity: number;
  headRotate: number;
  headY: number;
  pupilOffset: { x: number; y: number };
  leftPawPose: { x: number; y: number; rotate: number };
  rightPawPose: { x: number; y: number; rotate: number };
  showBamboo: boolean;
}

export function getExpressionConfig(
  state: PandaMoodState,
  lookDir: { x: number; y: number },
): ExpressionConfig {
  switch (state) {
    case 'HAPPY':
      return {
        label: 'Happy',
        useCrescentEyes: true,
        eyesClosed: false,
        showConcernedBrows: false,
        blushOpacity: 0.85,
        headRotate: 0,
        headY: -3,
        pupilOffset: { x: 0, y: 0 },
        leftPawPose: { x: -16, y: -44, rotate: -38 },
        rightPawPose: { x: 16, y: -44, rotate: 38 },
        showBamboo: false,
      };
    case 'EXCITED':
      return {
        label: 'Excited',
        useCrescentEyes: false,
        eyesClosed: false,
        showConcernedBrows: false,
        blushOpacity: 0.9,
        headRotate: 4,
        headY: -4,
        pupilOffset: { x: 0, y: -2 },
        leftPawPose: { x: -20, y: -48, rotate: -46 },
        rightPawPose: { x: 20, y: -48, rotate: 46 },
        showBamboo: false,
      };
    case 'CELEBRATING':
      return {
        label: 'Celebrating',
        useCrescentEyes: true,
        eyesClosed: false,
        showConcernedBrows: false,
        blushOpacity: 0.95,
        headRotate: 0,
        headY: -5,
        pupilOffset: { x: 0, y: 0 },
        leftPawPose: { x: -24, y: -62, rotate: -58 },
        rightPawPose: { x: 24, y: -62, rotate: 58 },
        showBamboo: false,
      };
    case 'SLEEPING':
      return {
        label: 'Sleeping',
        useCrescentEyes: false,
        eyesClosed: true,
        showConcernedBrows: false,
        blushOpacity: 0.45,
        headRotate: -11,
        headY: 7,
        pupilOffset: { x: 0, y: 2 },
        leftPawPose: { x: 10, y: 4, rotate: 12 },
        rightPawPose: { x: -10, y: 4, rotate: -12 },
        showBamboo: false,
      };
    case 'WAKING_UP':
      return {
        label: 'Waking up',
        useCrescentEyes: false,
        eyesClosed: false,
        showConcernedBrows: false,
        blushOpacity: 0.55,
        headRotate: 5,
        headY: -2,
        pupilOffset: { x: 0, y: -1 },
        leftPawPose: { x: -28, y: -36, rotate: -55 },
        rightPawPose: { x: 28, y: -36, rotate: 55 },
        showBamboo: false,
      };
    case 'ENCOURAGING':
      return {
        label: 'Encouraging',
        useCrescentEyes: false,
        eyesClosed: false,
        showConcernedBrows: true,
        blushOpacity: 0.42,
        headRotate: -9,
        headY: 2,
        pupilOffset: { x: -1, y: 1 },
        leftPawPose: { x: 0, y: 0, rotate: 6 },
        rightPawPose: { x: 12, y: -26, rotate: 32 },
        showBamboo: true,
      };
    case 'IDLE':
    default:
      return {
        label: 'Idle',
        useCrescentEyes: false,
        eyesClosed: false,
        showConcernedBrows: false,
        blushOpacity: 0.34,
        headRotate: lookDir.x * 1.1,
        headY: 0,
        pupilOffset: lookDir,
        leftPawPose: { x: 0, y: 0, rotate: 0 },
        rightPawPose: { x: 0, y: 0, rotate: 0 },
        showBamboo: true,
      };
  }
}

export function PandaEffectsOverlay({
  state,
  animate,
}: {
  state: PandaMoodState;
  animate: boolean;
}) {
  if (!animate) return null;

  const isSparkle = state === 'HAPPY' || state === 'EXCITED';
  const isCelebrating = state === 'CELEBRATING';
  const isSleeping = state === 'SLEEPING';

  return (
    <AnimatePresence>
      {isSleeping && (
        <motion.g
          key="sleep-z"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {[
            { x: 294, y: 112, size: 22, delay: 0 },
            { x: 320, y: 80, size: 28, delay: 0.7 },
            { x: 350, y: 44, size: 32, delay: 1.4 },
          ].map((z, idx) => (
            <motion.text
              key={idx}
              x={z.x}
              y={z.y}
              fill="#6FA37A"
              fontSize={z.size}
              fontWeight="800"
              fontFamily="Plus Jakarta Sans, Inter, sans-serif"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: [0, 0.9, 0], y: [8, -14, -28] }}
              transition={{
                duration: 2.6,
                delay: z.delay,
                repeat: Infinity,
                ease: 'easeOut',
              }}
            >
              Z
            </motion.text>
          ))}
        </motion.g>
      )}

      {isSparkle && (
        <motion.g
          key="happy-sparkles"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {[
            { x: 92, y: 98, size: 10, color: '#6FA37A', delay: 0 },
            { x: 332, y: 96, size: 11, color: '#EAB308', delay: 0.1 },
            { x: 146, y: 42, size: 8, color: '#86EFAC', delay: 0.16 },
            { x: 282, y: 44, size: 8, color: '#FDE047', delay: 0.08 },
          ].map((s, idx) => (
            <motion.path
              key={idx}
              d={`M ${s.x} ${s.y - s.size} L ${s.x + s.size * 0.28} ${s.y - s.size * 0.28} L ${s.x + s.size} ${s.y} L ${s.x + s.size * 0.28} ${s.y + s.size * 0.28} L ${s.x} ${s.y + s.size} L ${s.x - s.size * 0.28} ${s.y + s.size * 0.28} L ${s.x - s.size} ${s.y} L ${s.x - s.size * 0.28} ${s.y - s.size * 0.28} Z`}
              fill={s.color}
              style={{ originX: `${s.x}px`, originY: `${s.y}px` }}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0, 1.15, 0.85, 0], opacity: [0, 1, 0.8, 0] }}
              transition={{
                duration: 1.1,
                delay: s.delay,
                repeat: Infinity,
                repeatDelay: 0.4,
                ease: 'easeOut',
              }}
            />
          ))}
        </motion.g>
      )}

      {isCelebrating && (
        <motion.g
          key="celebration-confetti"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {/* Confetti pieces */}
          {[
            { x: 86, y: 78, dx: -36, dy: -30, r: 45, c: '#6FA37A', d: 0 },
            { x: 122, y: 48, dx: -22, dy: -36, r: -60, c: '#F59E0B', d: 0.08 },
            { x: 170, y: 34, dx: -10, dy: -34, r: 120, c: '#34D399', d: 0.04 },
            { x: 256, y: 32, dx: 12, dy: -38, r: -95, c: '#60A5FA', d: 0.1 },
            { x: 302, y: 50, dx: 24, dy: -34, r: 70, c: '#FBBF24', d: 0.06 },
            { x: 338, y: 80, dx: 38, dy: -26, r: -50, c: '#A7F3D0', d: 0.14 },
            { x: 64, y: 140, dx: -32, dy: 8, r: 85, c: '#FB7185', d: 0.12 },
            { x: 356, y: 142, dx: 30, dy: 10, r: -110, c: '#6FA37A', d: 0.18 },
          ].map((c, idx) => (
            <motion.rect
              key={`c-${idx}`}
              x={c.x}
              y={c.y}
              width="10"
              height="6"
              rx="2"
              fill={c.c}
              style={{ originX: `${c.x + 5}px`, originY: `${c.y + 3}px` }}
              initial={{ x: 0, y: 0, scale: 0, opacity: 0, rotate: 0 }}
              animate={{
                x: [0, c.dx, c.dx * 1.15],
                y: [0, c.dy, c.dy + 42],
                scale: [0, 1.1, 0.8],
                opacity: [0, 1, 0],
                rotate: [0, c.r, c.r * 1.8],
              }}
              transition={{
                duration: 1.5,
                delay: c.d,
                repeat: Infinity,
                repeatDelay: 0.35,
                ease: 'easeOut',
              }}
            />
          ))}

          {/* Subtle radial firework rings */}
          {[
            { cx: 88, cy: 84, color: '#86EFAC', delay: 0 },
            { cx: 334, cy: 82, color: '#FDE047', delay: 0.45 },
          ].map((fw, idx) => (
            <motion.circle
              key={`fw-${idx}`}
              cx={fw.cx}
              cy={fw.cy}
              r="8"
              fill="none"
              stroke={fw.color}
              strokeWidth="2.5"
              strokeDasharray="4 5"
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{ scale: [0.3, 2.6], opacity: [0.95, 0] }}
              transition={{
                duration: 1.15,
                delay: fw.delay,
                repeat: Infinity,
                repeatDelay: 0.7,
                ease: 'easeOut',
              }}
              style={{ originX: `${fw.cx}px`, originY: `${fw.cy}px` }}
            />
          ))}
        </motion.g>
      )}
    </AnimatePresence>
  );
}
