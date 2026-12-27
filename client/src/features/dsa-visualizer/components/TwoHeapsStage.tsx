import { cn } from '../../../lib/utils';
import { NodeTone, TwoHeapsVisualData } from '../types';
import { ArrayStrip } from './ArrayStage';
import { TONE_SVG_FILL } from './toneStyles';

function MiniHeapSvg({
  label,
  nodes,
  edges,
}: {
  label: string;
  nodes: TwoHeapsVisualData['maxHeap']['nodes'];
  edges: TwoHeapsVisualData['maxHeap']['edges'];
}) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return (
    <div className="rounded-xl border border-slate-200 bg-white/90 p-3 dark:border-slate-800 dark:bg-[#141916]">
      <p className="mb-1 text-center text-xs font-semibold text-slate-600 dark:text-slate-300">
        {label}
      </p>
      {nodes.length === 0 ? (
        <div className="flex h-[155px] items-center justify-center font-mono text-xs text-slate-400">
          empty
        </div>
      ) : (
        <svg viewBox="0 0 240 175" className="mx-auto h-auto max-h-[165px] w-full">
          {edges.map((e, i) => {
            const f = byId.get(e.from);
            const t = byId.get(e.to);
            if (!f || !t) return null;
            return (
              <line key={i} x1={f.x} y1={f.y} x2={t.x} y2={t.y} stroke="#94A3B8" strokeWidth="2" />
            );
          })}
          {nodes.map((n) => {
            const c = TONE_SVG_FILL[n.tone ?? 'default'];
            return (
              <g key={n.id}>
                <circle cx={n.x} cy={n.y} r="16" fill={c.fill} stroke={c.stroke} strokeWidth="2.5" />
                <text
                  x={n.x}
                  y={n.y + 4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill={c.text}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

export function TwoHeapsStage({ data }: { data: TwoHeapsVisualData }) {
  const tones: Record<number, NodeTone> = {};
  data.stream.forEach((_, i) => {
    tones[i] = i === data.streamIndex ? 'active' : i < data.streamIndex ? 'found' : 'default';
  });

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1">
          <ArrayStrip
            strip={{
              label: 'Data stream',
              values: data.stream,
              tones,
              pointers:
                data.streamIndex >= 0
                  ? [{ label: 'curr', index: data.streamIndex, tone: 'blue' }]
                  : [],
              showIndices: false,
            }}
          />
        </div>
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-center dark:border-[#6FA37A]/50 dark:bg-[#4D7C5A]/25">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-[#A9D1B1]">
            Current Median
          </p>
          <p className="font-mono text-2xl font-bold text-emerald-900 dark:text-[#EDF1EE]">
            {data.median}
          </p>
        </div>
      </div>

      <div className={cn('grid gap-4 sm:grid-cols-2')}>
        <MiniHeapSvg
          label={data.maxHeap.label}
          nodes={data.maxHeap.nodes}
          edges={data.maxHeap.edges}
        />
        <MiniHeapSvg
          label={data.minHeap.label}
          nodes={data.minHeap.nodes}
          edges={data.minHeap.edges}
        />
      </div>
    </div>
  );
}
