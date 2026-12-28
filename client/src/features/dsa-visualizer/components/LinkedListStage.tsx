import { LinkedListVisualData } from '../types';
import { TONE_EDGE_STROKE, TONE_SVG_FILL } from './toneStyles';

export function LinkedListStage({ data }: { data: LinkedListVisualData }) {
  const n = data.nodes.length;
  const nodeW = 54;
  const nodeH = 44;
  const gap = 42;
  const startX = 36;
  const centerY = 98;
  const totalW = startX * 2 + n * nodeW + (n - 1) * gap;
  const totalH = 195;

  const getX = (id: number) => startX + id * (nodeW + gap);

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${totalW} ${totalH}`}
          className="mx-auto h-auto max-h-[210px] w-full min-w-[440px] max-w-[700px]"
          role="img"
          aria-label="Linked list visualization"
        >
          <defs>
            <marker
              id="rc-ll-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 Z" fill="var(--rc-text-secondary)" />
            </marker>
            <marker
              id="rc-ll-arrow-green"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 Z" fill="#16A34A" />
            </marker>
            <marker
              id="rc-ll-arrow-amber"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 Z" fill="#D97706" />
            </marker>
          </defs>

          {/* Edges */}
          {data.nodes.map((node) => {
            if (node.next === null) return null;
            const fromX = getX(node.id);
            const toX = getX(node.next);

            if (node.isCycle) {
              const x1 = fromX + nodeW / 2;
              const x2 = toX + nodeW / 2;
              const arcY = centerY + 62;
              return (
                <path
                  key={`edge-${node.id}`}
                  d={`M ${x1} ${centerY + nodeH / 2} C ${x1} ${arcY + 24}, ${x2} ${arcY + 24}, ${x2} ${centerY + nodeH / 2 + 4}`}
                  fill="none"
                  stroke={TONE_EDGE_STROKE.window}
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                  markerEnd="url(#rc-ll-arrow-amber)"
                />
              );
            }

            const isBackward = node.next < node.id;
            const x1 = isBackward ? fromX : fromX + nodeW;
            const x2 = isBackward ? toX + nodeW + 3 : toX - 3;
            const strokeColor = node.isReversed ? TONE_EDGE_STROKE.found : 'var(--rc-text-secondary)';
            const marker = node.isReversed ? 'url(#rc-ll-arrow-green)' : 'url(#rc-ll-arrow)';

            return (
              <line
                key={`edge-${node.id}`}
                x1={x1}
                y1={centerY}
                x2={x2}
                y2={centerY}
                stroke={strokeColor}
                strokeWidth="2.5"
                markerEnd={marker}
              />
            );
          })}

          {/* Nodes */}
          {data.nodes.map((node) => {
            const x = getX(node.id);
            const y = centerY - nodeH / 2;
            const colors = TONE_SVG_FILL[node.tone ?? 'default'];

            return (
              <g key={node.id}>
                {/* Pointer labels above node */}
                {(node.pointers ?? []).map((ptr, idx) => (
                  <g key={ptr} transform={`translate(${x + nodeW / 2}, ${y - 16 - idx * 20})`}>
                    <rect
                      x={-22}
                      y={-12}
                      width={44}
                      height={17}
                      rx={4}
                      fill={
                        ptr === 'slow' || ptr === 'curr'
                          ? '#2563EB'
                          : ptr === 'fast' || ptr === 'next'
                            ? '#D97706'
                            : '#16A34A'
                      }
                    />
                    <text
                      textAnchor="middle"
                      y="0"
                      fontSize="10"
                      fontWeight="700"
                      fill="#FFFFFF"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {ptr}
                    </text>
                  </g>
                ))}

                <rect
                  x={x}
                  y={y}
                  width={nodeW}
                  height={nodeH}
                  rx={10}
                  fill={colors.fill}
                  stroke={colors.stroke}
                  strokeWidth="2.5"
                />
                <text
                  x={x + nodeW / 2}
                  y={centerY + 5}
                  textAnchor="middle"
                  fontSize="15"
                  fontWeight="700"
                  fill={colors.text}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {node.val}
                </text>
                {node.next === null && (
                  <text
                    x={x + nodeW / 2}
                    y={y + nodeH + 16}
                    textAnchor="middle"
                    fontSize="10"
                    fill="var(--rc-text-secondary)"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    → null
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {data.note && (
        <p className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-3 py-1 font-mono text-xs text-[var(--rc-text-secondary)]">
          {data.note}
        </p>
      )}
    </div>
  );
}
