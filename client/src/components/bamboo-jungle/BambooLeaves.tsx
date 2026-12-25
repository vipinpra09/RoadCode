import { memo, useId } from 'react';
import { cn } from '../../lib/utils';
import type { BambooLayerDepth } from './BambooStalks';

export interface BambooLeavesProps {
  depth: BambooLayerDepth;
  orientation?: 'vertical' | 'horizontal';
  /** Gently pause CSS breeze animations when page hidden or reduced motion */
  animate?: boolean;
  /** Show drifting falling leaf for the panda catch interaction */
  showFallingLeaf?: boolean;
  /** Incrementing key to shed loose bamboo leaves on fast scroll or celebration */
  shedLeafTick?: number;
  /** Show a joyful multi-leaf burst during celebration */
  celebrating?: boolean;
  className?: string;
}

interface LeafClusterSpec {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  delay: string;
}

const BACK_CLUSTERS: LeafClusterSpec[] = [
  { x: 42, y: 120, scale: 0.9, rotate: -18, delay: '0s' },
  { x: 64, y: 290, scale: 0.85, rotate: -26, delay: '-1.4s' },
  { x: 38, y: 505, scale: 0.92, rotate: -14, delay: '-2.8s' },
  { x: 60, y: 740, scale: 0.88, rotate: -22, delay: '-0.9s' },
  { x: 44, y: 910, scale: 0.84, rotate: -16, delay: '-3.1s' },
];

const MID_CLUSTERS: LeafClusterSpec[] = [
  { x: 52, y: 112, scale: 1.05, rotate: -20, delay: '-0.4s' },
  { x: 74, y: 214, scale: 0.95, rotate: -30, delay: '-2.1s' },
  { x: 50, y: 382, scale: 1.1, rotate: -15, delay: '-1.2s' },
  { x: 74, y: 484, scale: 1.0, rotate: -28, delay: '-3.4s' },
  { x: 50, y: 644, scale: 1.06, rotate: -18, delay: '-0.8s' },
  { x: 74, y: 750, scale: 0.96, rotate: -26, delay: '-2.6s' },
  { x: 54, y: 905, scale: 0.98, rotate: -22, delay: '-1.7s' },
];

const FRONT_CLUSTERS: LeafClusterSpec[] = [
  { x: 70, y: 142, scale: 1.18, rotate: -24, delay: '-0.2s' },
  { x: 68, y: 300, scale: 1.08, rotate: -16, delay: '-1.9s' },
  { x: 72, y: 452, scale: 1.16, rotate: -28, delay: '-3.0s' },
  { x: 68, y: 602, scale: 1.04, rotate: -14, delay: '-1.1s' },
  { x: 72, y: 754, scale: 1.12, rotate: -25, delay: '-2.4s' },
  { x: 70, y: 892, scale: 1.05, rotate: -18, delay: '-0.6s' },
];

function getClusters(depth: BambooLayerDepth): LeafClusterSpec[] {
  if (depth === 'back') return BACK_CLUSTERS;
  if (depth === 'front') return FRONT_CLUSTERS;
  return MID_CLUSTERS;
}

/**
 * Renders natural bamboo leaf sprays layered around stalks.
 * Motion combines CSS gentle breeze with scroll-velocity sway (--bj-leaf-sway).
 */
export const BambooLeaves = memo(function BambooLeaves({
  depth,
  orientation = 'vertical',
  animate = true,
  showFallingLeaf = false,
  shedLeafTick = 0,
  celebrating = false,
  className,
}: BambooLeavesProps) {
  const uid = useId().replace(/:/g, '');
  const leafGradId = `${uid}-leaf-${depth}`;
  const clusters = getClusters(depth);
  const isHorizontal = orientation === 'horizontal';

  return (
    <svg
      viewBox={isHorizontal ? '0 0 1000 100' : '0 0 100 1000'}
      preserveAspectRatio={isHorizontal ? 'xMidYMin slice' : 'xMaxYMid slice'}
      className={cn(
        'pointer-events-none absolute inset-0 h-full w-full overflow-visible select-none',
        className,
      )}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={leafGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop
            offset="0%"
            stopColor={
              depth === 'back'
                ? 'var(--bj-leaf-back-a)'
                : depth === 'front'
                  ? 'var(--bj-leaf-front-a)'
                  : 'var(--bj-leaf-mid-a)'
            }
          />
          <stop
            offset="100%"
            stopColor={
              depth === 'back'
                ? 'var(--bj-leaf-back-b)'
                : depth === 'front'
                  ? 'var(--bj-leaf-front-b)'
                  : 'var(--bj-leaf-mid-b)'
            }
          />
        </linearGradient>
      </defs>

      <g transform={isHorizontal ? 'translate(1000, 0) rotate(90)' : undefined}>
      {clusters.map((cluster, idx) => (
        <g
          key={idx}
          transform={`translate(${cluster.x} ${cluster.y}) rotate(${cluster.rotate}) scale(${cluster.scale})`}
          opacity={depth === 'back' ? 0.48 : depth === 'mid' ? 0.8 : 0.94}
        >
          <g
            className={animate ? 'bj-leaf-sway' : undefined}
            style={{
              transformOrigin: '0px 0px',
              animationDelay: `${(idx * 0.38).toFixed(2)}s`,
            }}
          >
            {/* Primary slender lanceolate bamboo leaf */}
            <path
              d="M 0 0 C -14 -8, -28 -5, -36 4 C -24 7, -10 5, 0 0 Z"
              fill={`url(#${leafGradId})`}
            />
            <path
              d="M -2 0 Q -18 -2 -32 3"
              fill="none"
              stroke="var(--bj-leaf-vein)"
              strokeWidth="0.65"
              opacity="0.45"
            />

            {/* Upper angled companion leaf */}
            <path
              d="M -1 -1 C -10 -15, -22 -22, -31 -18 C -23 -9, -12 -3, -1 -1 Z"
              fill={`url(#${leafGradId})`}
              opacity="0.92"
            />

            {/* Lower drooping small leaf */}
            <path
              d="M 1 2 C -8 9, -18 16, -24 22 C -14 19, -5 12, 1 2 Z"
              fill={`url(#${leafGradId})`}
              opacity="0.86"
            />
          </g>
        </g>
      ))}
      </g>

      {/* Occasional gently falling bamboo leaf during LEAF_CATCH */}
      {depth === 'front' && showFallingLeaf && animate && (
        <g className="bj-falling-leaf" transform={isHorizontal ? 'translate(320, 10)' : 'translate(26, 260)'}>
          <path
            d="M 0 0 C -8 -5, -18 -3, -24 3 C -16 5, -7 4, 0 0 Z"
            fill={`url(#${leafGradId})`}
            opacity="0.92"
          />
        </g>
      )}

      {/* Loose leaves shaken free on fast scroll or joyful celebration */}
      {depth === 'front' && animate && (shedLeafTick > 0 || celebrating) && (
        <g key={`${shedLeafTick}-${celebrating ? 'cel' : 'shed'}`}>
          {(celebrating ? [0, 1, 2, 3] : [0, 1]).map((leafIdx) => (
            <g
              key={leafIdx}
              className={isHorizontal ? 'bj-shed-leaf-h' : 'bj-shed-leaf-v'}
              style={{
                animationDelay: `${leafIdx * 0.22}s`,
                transformOrigin: '0 0',
              }}
              transform={
                isHorizontal
                  ? `translate(${180 + leafIdx * 190}, ${14 + (leafIdx % 2) * 16})`
                  : `translate(${24 + (leafIdx % 2) * 32}, ${180 + leafIdx * 160})`
              }
            >
              <path
                d="M 0 0 C -9 -5, -19 -3, -26 4 C -17 6, -8 5, 0 0 Z"
                fill={`url(#${leafGradId})`}
                opacity={celebrating ? '0.96' : '0.84'}
              />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
});
