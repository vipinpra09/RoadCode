import { cn } from '../../../lib/utils';
import { TreeGraphVisualData } from '../types';
import { ArrayStrip } from './ArrayStage';
import { TONE_BOX_CLASS, TONE_EDGE_STROKE, TONE_SVG_FILL } from './toneStyles';

export function TreeGraphStage({ data }: { data: TreeGraphVisualData }) {
  const nodeById = new Map(data.nodes.map((n) => [n.id, n]));
  const hasSide = Boolean(data.auxLabel || data.secondaryLabel || data.distanceTable);

  return (
    <div className="flex w-full flex-col gap-4">
      {data.arrayStrip && <ArrayStrip strip={data.arrayStrip} />}

      <div className={cn('grid w-full gap-4', hasSide && 'lg:grid-cols-[1fr_210px]')}>
        <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-white/85 p-2 dark:border-slate-800 dark:bg-[#141916]/90">
          {data.nodes.length === 0 ? (
            <div className="flex h-[200px] items-center justify-center font-mono text-xs text-slate-400">
              Structure is empty — step forward to insert nodes
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${data.width} ${data.height}`}
              className="mx-auto h-auto max-h-[260px] w-full min-w-[320px]"
              role="img"
              aria-label="Tree or graph visualization"
            >
              <defs>
                <marker
                  id="rc-graph-arrow"
                  markerWidth="7"
                  markerHeight="7"
                  refX="18"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,0 L7,3.5 L0,7 Z" fill="#64748B" />
                </marker>
              </defs>

              {data.edges.map((edge, idx) => {
                const from = nodeById.get(edge.from);
                const to = nodeById.get(edge.to);
                if (!from || !to) return null;
                const stroke = TONE_EDGE_STROKE[edge.tone ?? 'default'];
                const midX = (from.x + to.x) / 2;
                const midY = (from.y + to.y) / 2;
                return (
                  <g key={`${edge.from}-${edge.to}-${idx}`}>
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={stroke}
                      strokeWidth={edge.tone === 'window' || edge.tone === 'active' ? 3 : 2}
                      strokeOpacity={edge.tone === 'discarded' ? 0.35 : 0.85}
                      markerEnd={edge.directed ? 'url(#rc-graph-arrow)' : undefined}
                    />
                    {(edge.weight !== undefined || edge.label) && (
                      <g transform={`translate(${midX}, ${midY})`}>
                        <rect
                          x={-13}
                          y={-9}
                          width={26}
                          height={18}
                          rx={5}
                          fill="var(--rc-surface)"
                          stroke={stroke}
                          strokeWidth="1"
                        />
                        <text
                          textAnchor="middle"
                          y="4"
                          fontSize="10"
                          fontWeight="700"
                          fill="var(--rc-text)"
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        >
                          {edge.label ?? edge.weight}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {data.nodes.map((node) => {
                const colors = TONE_SVG_FILL[node.tone ?? 'default'];
                const r = node.label.length > 3 ? 21 : 18;
                return (
                  <g key={node.id}>
                    {node.isEnd && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={r + 4}
                        fill="none"
                        stroke="#16A34A"
                        strokeWidth="2"
                      />
                    )}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={r}
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth="2.5"
                    />
                    <text
                      x={node.x}
                      y={node.y + 4}
                      textAnchor="middle"
                      fontSize={node.label.length > 4 ? '10' : '12'}
                      fontWeight="700"
                      fill={colors.text}
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {node.label}
                    </text>
                    {node.sublabel && (
                      <text
                        x={node.x}
                        y={node.y + r + 13}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="var(--rc-text-muted)"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {node.sublabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {hasSide && (
          <div className="flex flex-col gap-3">
            {data.auxLabel && (
              <div className="rounded-xl border border-slate-200 bg-white/90 p-3 dark:border-slate-800 dark:bg-[#141916]">
                <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {data.auxLabel}
                </p>
                <div
                  className={cn(
                    'flex gap-1.5',
                    data.auxKind === 'stack' ? 'flex-col-reverse' : 'flex-wrap',
                  )}
                >
                  {(data.auxItems ?? []).length === 0 ? (
                    <span className="font-mono text-xs text-slate-400">empty</span>
                  ) : (
                    (data.auxItems ?? []).map((item, i) => (
                      <span
                        key={`${item}-${i}`}
                        className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-center font-mono text-xs font-bold text-blue-800 dark:border-[#6FA37A]/40 dark:bg-[#6FA37A]/15 dark:text-[#E5F2E8]"
                      >
                        {item}
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}

            {data.secondaryLabel && (
              <div className="rounded-xl border border-slate-200 bg-white/90 p-3 dark:border-slate-800 dark:bg-[#141916]">
                <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {data.secondaryLabel}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(data.secondaryItems ?? []).length === 0 ? (
                    <span className="font-mono text-xs text-slate-400">none yet</span>
                  ) : (
                    (data.secondaryItems ?? []).map((item, i) => (
                      <span
                        key={`${item}-${i}`}
                        className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-xs font-bold text-emerald-800 dark:border-[#6FA37A]/40 dark:bg-[#4D7C5A]/25 dark:text-[#E5F2E8]"
                      >
                        {item}
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}

            {data.distanceTable && (
              <div className="rounded-xl border border-slate-200 bg-white/90 p-3 dark:border-slate-800 dark:bg-[#141916]">
                <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Distance table
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {data.distanceTable.map((row) => (
                    <div
                      key={row.node}
                      className={cn(
                        'rounded-md border px-2 py-1 text-center font-mono text-xs font-bold',
                        TONE_BOX_CLASS[row.tone ?? 'default'],
                      )}
                    >
                      {row.node}:{row.dist}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
