import { memo, useId } from 'react';
import { cn } from '../../lib/utils';

export type BambooLayerDepth = 'back' | 'mid' | 'front';

export interface BambooStalksProps {
  depth: BambooLayerDepth;
  orientation?: 'vertical' | 'horizontal';
  className?: string;
}

interface StalkSpec {
  x: number;
  width: number;
  tilt: number;
  nodes: number[];
  opacity: number;
  branchNodes?: Array<{ y: number; side: 'left' | 'right'; len: number; angle: number }>;
}

const BACK_STALKS: StalkSpec[] = [
  {
    x: 68,
    width: 7.5,
    tilt: -0.6,
    nodes: [90, 210, 340, 465, 595, 725, 860, 990],
    opacity: 0.42,
  },
  {
    x: 42,
    width: 5.5,
    tilt: 0.5,
    nodes: [60, 185, 315, 440, 560, 690, 825, 955],
    opacity: 0.34,
  },
];

const MID_STALKS: StalkSpec[] = [
  {
    x: 56,
    width: 10,
    tilt: -0.35,
    nodes: [120, 255, 390, 520, 650, 780, 915],
    opacity: 0.78,
    branchNodes: [
      { y: 120, side: 'left', len: 24, angle: -28 },
      { y: 390, side: 'left', len: 28, angle: -22 },
      { y: 650, side: 'left', len: 22, angle: -30 },
    ],
  },
  {
    x: 82,
    width: 11.5,
    tilt: 0.2,
    nodes: [80, 220, 355, 490, 625, 755, 890, 1020],
    opacity: 0.86,
    branchNodes: [
      { y: 220, side: 'left', len: 20, angle: -34 },
      { y: 490, side: 'left', len: 26, angle: -25 },
      { y: 755, side: 'left', len: 18, angle: -32 },
    ],
  },
];

const FRONT_STALKS: StalkSpec[] = [
  {
    x: 74,
    width: 13,
    tilt: 0.45,
    nodes: [145, 295, 445, 595, 745, 895],
    opacity: 0.92,
  },
];

function getStalkSpecs(depth: BambooLayerDepth): StalkSpec[] {
  if (depth === 'back') return BACK_STALKS;
  if (depth === 'front') return FRONT_STALKS;
  return MID_STALKS;
}

/**
 * Renders a layered vertical SVG sheet of bamboo stalks with subtle nodes,
 * specular highlights, and side twigs. Harmonized for light & dark themes.
 */
export const BambooStalks = memo(function BambooStalks({
  depth,
  orientation = 'vertical',
  className,
}: BambooStalksProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `${uid}-stalk-${depth}`;
  const highlightId = `${uid}-hi-${depth}`;
  const stalks = getStalkSpecs(depth);
  const isHorizontal = orientation === 'horizontal';

  return (
    <svg
      viewBox={isHorizontal ? '0 0 1000 100' : '0 0 100 1000'}
      preserveAspectRatio={isHorizontal ? 'xMidYMin slice' : 'xMaxYMid slice'}
      className={cn(
        'pointer-events-none absolute inset-0 h-full w-full overflow-visible select-none',
        depth === 'back' && 'bj-depth-back',
        className,
      )}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {depth === 'back' && (
          <linearGradient
            id={gradId}
            x1="0%"
            y1="0%"
            x2={isHorizontal ? '0%' : '100%'}
            y2={isHorizontal ? '100%' : '0%'}
          >
            <stop offset="0%" stopColor="var(--bj-stalk-back-a)" />
            <stop offset="50%" stopColor="var(--bj-stalk-back-b)" />
            <stop offset="100%" stopColor="var(--bj-stalk-back-c)" />
          </linearGradient>
        )}
        {depth === 'mid' && (
          <linearGradient
            id={gradId}
            x1="0%"
            y1="0%"
            x2={isHorizontal ? '0%' : '100%'}
            y2={isHorizontal ? '100%' : '0%'}
          >
            <stop offset="0%" stopColor="var(--bj-stalk-mid-a)" />
            <stop offset="38%" stopColor="var(--bj-stalk-mid-b)" />
            <stop offset="100%" stopColor="var(--bj-stalk-mid-c)" />
          </linearGradient>
        )}
        {depth === 'front' && (
          <linearGradient
            id={gradId}
            x1="0%"
            y1="0%"
            x2={isHorizontal ? '0%' : '100%'}
            y2={isHorizontal ? '100%' : '0%'}
          >
            <stop offset="0%" stopColor="var(--bj-stalk-front-a)" />
            <stop offset="35%" stopColor="var(--bj-stalk-front-b)" />
            <stop offset="100%" stopColor="var(--bj-stalk-front-c)" />
          </linearGradient>
        )}
        <linearGradient
          id={highlightId}
          x1="0%"
          y1="0%"
          x2={isHorizontal ? '0%' : '100%'}
          y2={isHorizontal ? '100%' : '0%'}
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="45%" stopColor="#FFFFFF" stopOpacity={depth === 'back' ? '0.18' : '0.28'} />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      <g transform={isHorizontal ? 'translate(1000, 0) rotate(90)' : undefined}>
      {stalks.map((stalk, idx) => (
        <g
          key={idx}
          opacity={stalk.opacity}
          transform={`rotate(${stalk.tilt} ${stalk.x} 500)`}
        >
          {/* Main vertical culm */}
          <rect
            x={stalk.x - stalk.width / 2}
            y={-40}
            width={stalk.width}
            height={1080}
            rx={stalk.width * 0.42}
            fill={`url(#${gradId})`}
          />

          {/* Soft longitudinal specular sheen */}
          <rect
            x={stalk.x - stalk.width * 0.28}
            y={-40}
            width={stalk.width * 0.42}
            height={1080}
            fill={`url(#${highlightId})`}
          />

          {/* Bamboo node rings */}
          {stalk.nodes.map((ny) => (
            <g key={ny}>
              <rect
                x={stalk.x - stalk.width * 0.62}
                y={ny - 2.2}
                width={stalk.width * 1.24}
                height={3.6}
                rx={1.8}
                fill="var(--bj-node)"
                opacity={depth === 'back' ? 0.55 : 0.85}
              />
              <line
                x1={stalk.x - stalk.width * 0.5}
                y1={ny + 2.2}
                x2={stalk.x + stalk.width * 0.5}
                y2={ny + 2.2}
                stroke="var(--bj-node-hi)"
                strokeWidth="1"
                strokeLinecap="round"
                opacity="0.45"
              />
            </g>
          ))}

          {/* Fine side twigs branching naturally off nodes */}
          {stalk.branchNodes?.map((b, bIdx) => {
            const startX = stalk.x - stalk.width * 0.42;
            const endX = startX - b.len;
            const endY = b.y + Math.sin((b.angle * Math.PI) / 180) * b.len;
            return (
              <path
                key={bIdx}
                d={`M ${startX} ${b.y} Q ${startX - b.len * 0.5} ${b.y - 4} ${endX} ${endY}`}
                fill="none"
                stroke="var(--bj-node)"
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.72"
              />
            );
          })}
        </g>
      ))}
      </g>
    </svg>
  );
});
