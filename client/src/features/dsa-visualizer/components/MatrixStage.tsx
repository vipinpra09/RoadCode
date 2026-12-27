import { cn } from '../../../lib/utils';
import { MatrixVisualData } from '../types';
import { TONE_BOX_CLASS } from './toneStyles';

export function MatrixStage({ data }: { data: MatrixVisualData }) {
  return (
    <div className="flex w-full flex-col items-center gap-4">
      {data.summaryBadges && data.summaryBadges.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {data.summaryBadges.map((b) => (
            <div
              key={b.label}
              className={cn(
                'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold',
                TONE_BOX_CLASS[b.tone ?? 'default'],
              )}
            >
              <span>{b.label}:</span>
              <span className="font-mono text-sm font-bold">{b.value}</span>
            </div>
          ))}
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <table className="mx-auto border-separate border-spacing-1.5">
          {data.colHeaders && (
            <thead>
              <tr>
                <th className="px-2 py-1 font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {data.cornerHeader ?? ''}
                </th>
                {data.colHeaders.map((h) => (
                  <th
                    key={h}
                    className="px-2 py-1 font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {data.cells.map((row, rIdx) => (
              <tr key={rIdx}>
                {data.rowHeaders && (
                  <th className="whitespace-nowrap pr-2 text-right font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {data.rowHeaders[rIdx]}
                  </th>
                )}
                {row.map((cell, cIdx) => (
                  <td key={cIdx}>
                    <div
                      className={cn(
                        'relative flex h-12 w-12 flex-col items-center justify-center rounded-lg border-2 font-mono text-sm font-bold transition-colors sm:h-14 sm:w-14',
                        TONE_BOX_CLASS[cell.tone ?? 'default'],
                      )}
                    >
                      <span>{cell.value}</span>
                      {cell.tag && (
                        <span className="absolute right-1 top-0.5 text-[9px] font-bold opacity-80">
                          {cell.tag}
                        </span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
