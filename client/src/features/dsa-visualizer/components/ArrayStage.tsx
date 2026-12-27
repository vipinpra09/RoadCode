import { motion } from 'framer-motion';
import { cn } from '../../../lib/utils';
import { ArrayStripVisual, ArrayVisualData } from '../types';
import { POINTER_BADGE_CLASS, TONE_BOX_CLASS } from './toneStyles';

export function ArrayStrip({ strip }: { strip: ArrayStripVisual }) {
  const [winStart, winEnd] = strip.windowRange ?? [-1, -1];

  return (
    <div className="space-y-2">
      {strip.label && (
        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{strip.label}</p>
      )}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex min-w-full flex-wrap items-end justify-center gap-1.5 sm:gap-2">
          {strip.values.map((val, idx) => {
            const tone = strip.tones?.[idx] ?? 'default';
            const ptrs = (strip.pointers ?? []).filter((p) => p.index === idx);
            const inWindow = winStart >= 0 && idx >= winStart && idx <= winEnd;
            const isSwapEndpoint =
              strip.swapArc && (strip.swapArc[0] === idx || strip.swapArc[1] === idx);

            return (
              <div key={idx} className="flex flex-col items-center gap-1">
                <div className="flex min-h-[20px] flex-wrap justify-center gap-0.5">
                  {ptrs.map((p) => (
                    <span
                      key={p.label}
                      className={cn(
                        'rounded px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none shadow-sm',
                        POINTER_BADGE_CLASS[p.tone ?? 'blue'],
                      )}
                    >
                      {p.label}
                    </span>
                  ))}
                </div>

                <motion.div
                  layout
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className={cn(
                    'relative flex h-12 min-w-[44px] items-center justify-center rounded-lg border-2 px-2.5 font-mono text-sm font-bold shadow-sm transition-colors sm:h-14 sm:min-w-[52px] sm:text-base',
                    TONE_BOX_CLASS[tone],
                    inWindow && 'ring-2 ring-amber-400/50 dark:ring-[#D6A85E]/50',
                    isSwapEndpoint && 'ring-2 ring-blue-500/50 dark:ring-[#6FA37A]/60',
                  )}
                >
                  {val === '' ? '·' : String(val)}
                </motion.div>

                {strip.showIndices && (
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {idx}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {strip.swapArc && (
        <p className="text-center font-mono text-[11px] font-medium text-blue-700 dark:text-[#9AC6A4]">
          ⇄ swapping index {strip.swapArc[0]} and index {strip.swapArc[1]}
        </p>
      )}
    </div>
  );
}

export function ArrayStage({ data }: { data: ArrayVisualData }) {
  const hasAux = Boolean(data.stack || data.mapEntries || data.listOutput);

  return (
    <div className={cn('grid w-full gap-5', hasAux && 'lg:grid-cols-[1fr_240px]')}>
      <div className="flex flex-col justify-center gap-5">
        {data.strips.map((strip, idx) => (
          <ArrayStrip key={idx} strip={strip} />
        ))}
        {data.listOutput && (
          <div className="space-y-2 border-t border-slate-200/70 pt-3 dark:border-slate-800/70">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {data.listOutput.title}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {data.listOutput.items.length === 0 ? (
                <span className="font-mono text-xs text-slate-400">empty</span>
              ) : (
                data.listOutput.items.map((item, i) => (
                  <span
                    key={i}
                    className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-800 dark:border-[#6FA37A]/50 dark:bg-[#4D7C5A]/25 dark:text-[#E5F2E8]"
                  >
                    {item}
                  </span>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {hasAux && (data.stack || data.mapEntries) && (
        <div className="flex flex-col gap-4">
          {data.stack && (
            <div className="rounded-xl border border-slate-200 bg-white/90 p-3 dark:border-slate-800 dark:bg-[#141916]">
              <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {data.stack.title}
              </p>
              <div className="flex flex-col-reverse gap-1.5">
                {data.stack.items.length === 0 ? (
                  <p className="py-2 text-center font-mono text-xs text-slate-400">[ empty ]</p>
                ) : (
                  data.stack.items.map((item, i) => (
                    <div
                      key={`${item}-${i}`}
                      className={cn(
                        'rounded-lg border px-2.5 py-1.5 text-center font-mono text-xs font-semibold',
                        TONE_BOX_CLASS[data.stack?.tones?.[i] ?? 'default'],
                      )}
                    >
                      {item}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {data.mapEntries && (
            <div className="rounded-xl border border-slate-200 bg-white/90 p-3 dark:border-slate-800 dark:bg-[#141916]">
              <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {data.mapEntries.title}
              </p>
              {data.mapEntries.entries.length === 0 ? (
                <p className="py-2 text-center font-mono text-xs text-slate-400">{'{ empty }'}</p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {data.mapEntries.entries.map((entry) => (
                    <div
                      key={entry.key}
                      className={cn(
                        'flex items-center justify-between rounded-md border px-2 py-1 font-mono text-xs font-bold',
                        TONE_BOX_CLASS[entry.tone ?? 'default'],
                      )}
                    >
                      <span>{entry.key}</span>
                      <span className="opacity-75">:{entry.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
