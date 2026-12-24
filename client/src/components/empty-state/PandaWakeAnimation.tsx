import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export function PandaWakeAnimation({
  mode,
}: {
  mode: 'idle' | 'wake' | 'happy';
}) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion || mode === 'idle') return null;

  const isHappy = mode === 'happy';
  const sparkles = isHappy
    ? [
        { x: 58, y: 58, dx: -14, dy: -20, size: 7, color: '#10B981', delay: 0 },
        { x: 186, y: 56, dx: 14, dy: -22, size: 8, color: '#F59E0B', delay: 0.06 },
        { x: 112, y: 32, dx: -4, dy: -18, size: 6.5, color: '#34D399', delay: 0.1 },
        { x: 144, y: 34, dx: 6, dy: -18, size: 6, color: '#FBBF24', delay: 0.04 },
        { x: 46, y: 102, dx: -12, dy: -8, size: 5.5, color: '#6EE7B7', delay: 0.12 },
        { x: 204, y: 96, dx: 12, dy: -10, size: 5.5, color: '#10B981', delay: 0.08 },
      ]
    : [
        { x: 176, y: 46, dx: 8, dy: -10, size: 5.5, color: '#10B981', delay: 0.04 },
        { x: 70, y: 58, dx: -6, dy: -8, size: 4.5, color: '#34D399', delay: 0.1 },
      ];

  return (
    <AnimatePresence>
      <motion.g
        key={mode}
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {sparkles.map((s, idx) => (
          <motion.path
            key={idx}
            d={`M ${s.x} ${s.y - s.size} L ${s.x + s.size * 0.3} ${s.y - s.size * 0.3} L ${s.x + s.size} ${s.y} L ${s.x + s.size * 0.3} ${s.y + s.size * 0.3} L ${s.x} ${s.y + s.size} L ${s.x - s.size * 0.3} ${s.y + s.size * 0.3} L ${s.x - s.size} ${s.y} L ${s.x - s.size * 0.3} ${s.y - s.size * 0.3} Z`}
            fill={s.color}
            initial={{ x: 0, y: 4, scale: 0, opacity: 0 }}
            animate={{
              x: [0, s.dx],
              y: [4, s.dy],
              scale: [0, 1.15, 0.85],
              opacity: [0, 1, isHappy ? 0.35 : 0.7],
              rotate: [0, idx % 2 === 0 ? 28 : -28],
            }}
            transition={{
              duration: isHappy ? 0.95 : 0.65,
              delay: s.delay,
              repeat: isHappy ? 1 : 0,
              ease: 'easeOut',
            }}
            style={{ originX: `${s.x}px`, originY: `${s.y}px` }}
          />
        ))}
      </motion.g>
    </AnimatePresence>
  );
}
