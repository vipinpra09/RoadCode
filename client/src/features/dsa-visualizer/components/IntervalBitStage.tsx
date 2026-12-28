import { cn } from '../../../lib/utils';
import { BitVisualData, IntervalVisualData } from '../types';
import { TONE_BOX_CLASS } from './toneStyles';

export function IntervalStage({ data }: { data: IntervalVisualData }) {
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / data.domainMax) * 100))}%`;
  const ticks = [0, 5, 10, 15, data.domainMax];

  const renderTrack = (title: string, items: IntervalVisualData['input']) => (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-[var(--rc-text-secondary)]">{title}</p>
      <div className="space-y-2 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] p-3">
        {items.length === 0 ? (
          <p className="py-2 text-center font-mono text-xs text-[var(--rc-placeholder)]">empty</p>
        ) : (
          items.map((bar) => (
            <div key={bar.id} className="relative h-8 w-full rounded-md bg-[var(--rc-bg-secondary)]">
              <div
                style={{ left: pct(bar.start), width: `max(12%, ${((bar.end - bar.start) / data.domainMax) * 100}%)` }}
                className={cn(
                  'absolute inset-y-0.5 flex items-center justify-center rounded-md border-2 px-2 font-mono text-[11px] font-bold transition-all duration-300',
                  TONE_BOX_CLASS[bar.tone ?? 'default'],
                )}
              >
                [{bar.start}, {bar.end}]
              </div>
            </div>
          ))
        )}
        <div className="flex justify-between pt-1 font-mono text-[10px] text-[var(--rc-text-secondary)]">
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="grid w-full gap-4 md:grid-cols-2">
      {renderTrack('Input intervals (sorted)', data.input)}
      {renderTrack('Merged output', data.merged)}
    </div>
  );
}

export function BitStage({ data }: { data: BitVisualData }) {
  return (
    <div className="w-full space-y-3">
      {data.rows.map((row, rIdx) => {
        const bits = row.value.toString(2).padStart(data.bitWidth, '0').split('');
        return (
          <div
            key={`${row.label}-${rIdx}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rc-border)] bg-[var(--rc-surface)] px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <span className="min-w-[78px] font-mono text-xs font-semibold text-[var(--rc-text-secondary)]">
                {row.label}
              </span>
              <span
                className={cn(
                  'rounded-md border px-2 py-0.5 font-mono text-xs font-bold',
                  TONE_BOX_CLASS[row.tone ?? 'default'],
                )}
              >
                {row.value}
              </span>
            </div>
            <div className="flex gap-1">
              {bits.map((b, i) => {
                const bitPos = data.bitWidth - 1 - i;
                const isFlipped = row.highlightBits?.includes(bitPos);
                return (
                  <div
                    key={bitPos}
                    className={cn(
                      'flex h-9 w-8 flex-col items-center justify-center rounded-md border font-mono text-sm font-bold',
                      isFlipped
                        ? 'border-amber-500 bg-amber-100 text-amber-900 dark:border-amber-400 dark:bg-amber-500/25 dark:text-amber-100'
                        : b === '1'
                          ? 'border-blue-500 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-500/25 dark:text-blue-200'
                          : 'border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] text-[var(--rc-text-secondary)]',
                    )}
                  >
                    <span>{b}</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
