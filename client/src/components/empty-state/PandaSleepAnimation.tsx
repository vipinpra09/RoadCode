import { motion, useReducedMotion } from 'framer-motion';

export function PandaSleepAnimation({ active }: { active: boolean }) {
  const prefersReducedMotion = useReducedMotion();

  if (!active) return null;

  const zs = [
    { x: 162, y: 68, size: 13, delay: 0, driftX: 12, driftY: -26 },
    { x: 176, y: 54, size: 16, delay: 0.75, driftX: 16, driftY: -34 },
    { x: 192, y: 40, size: 11, delay: 1.5, driftX: 14, driftY: -24 },
  ];

  if (prefersReducedMotion) {
    return (
      <g aria-hidden="true" opacity="0.65">
        <text
          x="166"
          y="64"
          fontSize="13"
          fontWeight="700"
          fill="#059669"
          fontFamily="Plus Jakarta Sans, Inter, sans-serif"
        >
          z
        </text>
        <text
          x="180"
          y="48"
          fontSize="16"
          fontWeight="700"
          fill="#10B981"
          fontFamily="Plus Jakarta Sans, Inter, sans-serif"
        >
          Z
        </text>
      </g>
    );
  }

  return (
    <g aria-hidden="true">
      {zs.map((item, idx) => (
        <motion.text
          key={idx}
          x={item.x}
          y={item.y}
          fontSize={item.size}
          fontWeight="800"
          fill={idx === 1 ? '#10B981' : '#34D399'}
          fontFamily="Plus Jakarta Sans, Inter, sans-serif"
          initial={{ opacity: 0, x: 0, y: 0, scale: 0.75 }}
          animate={{
            opacity: [0, 0.9, 0.85, 0],
            x: [0, item.driftX],
            y: [0, item.driftY],
            scale: [0.75, 1.05, 1.15],
            rotate: [0, idx % 2 === 0 ? 10 : -8],
          }}
          transition={{
            duration: 2.8,
            delay: item.delay,
            repeat: Infinity,
            ease: 'easeOut',
          }}
          style={{ originX: `${item.x}px`, originY: `${item.y}px` }}
        >
          {idx === 1 ? 'Z' : 'z'}
        </motion.text>
      ))}
    </g>
  );
}
