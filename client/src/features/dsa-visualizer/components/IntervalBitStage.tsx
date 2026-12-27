import { cn } from '../../../lib/utils';
import { BitVisualData, IntervalVisualData } from '../types';
import { TONE_BOX_CLASS } from './toneStyles';

export function IntervalStage({ data }: { data: IntervalVisualData }) {
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / data.domainMax) * 100))}%`;
  const ticks = [0, 5, 10, 15, data.domainMax];

  const renderTrack = (title: string, items: IntervalVisualData['input']) => (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{title}</p>
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white/90 p-3 dark:border-slate-800 dark:bg-[#141916]">
        {items.length === 0 ? (
          <p className="py-2 text-center font-mono text-xs text-slate-400">empty</p>
        ) : (
          items.map((bar) => (
            <div key={bar.id} className="relative h-8 w-full rounded-md bg-slate-100/80 dark:bg-[#0E110F]">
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
        <div className="flex justify-between pt-1 font-mono text-[10px] text-slate-400">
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
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/90 px-4 py-3 dark:border-slate-800 dark:bg-[#141916]"
          >
            <div className="flex items-center gap-3">
              <span className="min-w-[78px] font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                        ? 'border-amber-500 bg-amber-100 text-amber-900 dark:border-[#D6A85E] dark:bg-[#D6A85E]/25 dark:text-[#F4E3C1]'
                        : b === '1'
                          ? 'border-blue-500 bg-blue-50 text-blue-800 dark:border-[#6FA37A] dark:bg-[#4D7C5A]/30 dark:text-[#E5F2E8]'
                          : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-[#0E110F] dark:text-slate-500',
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
