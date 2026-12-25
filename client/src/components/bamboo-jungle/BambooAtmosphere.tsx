import { memo } from 'react';
import { cn } from '../../lib/utils';

export interface BambooAtmosphereProps {
  orientation?: 'vertical' | 'horizontal';
  animate?: boolean;
  isNight?: boolean;
}

const FIREFLIES = [
  { x: '18%', y: '18%', size: 3.2, delay: '0s', duration: '5.4s', warm: false },
  { x: '62%', y: '34%', size: 2.6, delay: '-1.8s', duration: '6.2s', warm: true },
  { x: '34%', y: '56%', size: 3.0, delay: '-3.1s', duration: '4.9s', warm: false },
  { x: '78%', y: '68%', size: 2.4, delay: '-2.2s', duration: '5.8s', warm: true },
  { x: '26%', y: '82%', size: 2.8, delay: '-0.9s', duration: '6.5s', warm: false },
];

const HORIZONTAL_FIREFLIES = [
  { x: '14%', y: '36%', size: 2.8, delay: '0s', duration: '5.2s', warm: false },
  { x: '31%', y: '64%', size: 2.4, delay: '-1.4s', duration: '6.0s', warm: true },
  { x: '48%', y: '30%', size: 3.0, delay: '-2.6s', duration: '5.5s', warm: false },
  { x: '67%', y: '58%', size: 2.6, delay: '-0.8s', duration: '6.4s', warm: true },
  { x: '84%', y: '38%', size: 2.8, delay: '-3.2s', duration: '5.0s', warm: false },
];

/**
 * Ambient forest atmosphere:
 * - Light mode: soft morning mist & dappled diagonal light shafts.
 * - Dark mode: tiny softly glowing drifting fireflies (extra cozy late at night).
 */
export const BambooAtmosphere = memo(function BambooAtmosphere({
  orientation = 'vertical',
  animate = true,
  isNight = false,
}: BambooAtmosphereProps) {
  const isHorizontal = orientation === 'horizontal';
  const dots = isHorizontal ? HORIZONTAL_FIREFLIES : FIREFLIES;

  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-0 overflow-hidden',
        !animate && 'bj-paused',
      )}
      aria-hidden="true"
    >
      {/* Light mode: dappled sunlit canopy shafts & soft mist */}
      <div
        className={cn(
          'bj-sun-shafts absolute inset-0',
          isHorizontal ? 'bj-sun-shafts-horizontal' : 'bj-sun-shafts-vertical',
        )}
      />

      {/* Dark mode: gentle floating fireflies */}
      <div className={cn('bj-fireflies absolute inset-0', isNight && 'bj-fireflies-bright')}>
        {dots.map((dot, idx) => (
          <span
            key={idx}
            className={cn('bj-firefly', dot.warm && 'bj-firefly-warm')}
            style={{
              left: dot.x,
              top: dot.y,
              width: dot.size,
              height: dot.size,
              animationDelay: dot.delay,
              animationDuration: dot.duration,
            }}
          />
        ))}
      </div>
    </div>
  );
});
