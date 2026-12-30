import {
  DsaPatternDefinition,
  MatrixCellVisual,
  NodeTone,
  TreeGraphEdge,
  VisualizerStep,
} from '../types';

function makeDijkstraSteps(): VisualizerStep[] {
  const nodes = [
    { id: 'A', x: 80, y: 110 },
    { id: 'B', x: 220, y: 45 },
    { id: 'C', x: 220, y: 175 },
    { id: 'D', x: 370, y: 45 },
    { id: 'E', x: 370, y: 175 },
    { id: 'F', x: 485, y: 110 },
  ];
  const edges: Array<[string, string, number]> = [
    ['A', 'B', 4],
    ['A', 'C', 2],
    ['C', 'B', 1],
    ['B', 'D', 5],
    ['C', 'E', 8],
    ['D', 'E', 2],
    ['D', 'F', 6],
    ['E', 'F', 3],
  ];
  const adj: Record<string, Array<{ to: string; w: number }>> = {};
  nodes.forEach((n) => (adj[n.id] = []));
  for (const [u, v, w] of edges) {
    adj[u].push({ to: v, w });
    adj[v].push({ to: u, w });
  }

  const dist: Record<string, number> = { A: 0, B: Infinity, C: Infinity, D: Infinity, E: Infinity, F: Infinity };
  const parents: Record<string, string[]> = { A: [], B: [], C: [], D: [], E: [], F: [] };
  const settled = new Set<string>();
  const pq: Array<{ node: string; d: number }> = [{ node: 'A', d: 0 }];
  const steps: VisualizerStep[] = [];
  let id = 0;

  const reconstructPaths = (source: string, target: string): string[][] => {
    const results: string[][] = [];
    const dfs = (curr: string, trail: string[], seen: Set<string>) => {
      if (curr === source) {
        results.push([...trail].reverse());
        return;
      }
      for (const prev of parents[curr] ?? []) {
        if (seen.has(prev)) continue;
        seen.add(prev);
        trail.push(prev);
        dfs(prev, trail, seen);
        trail.pop();
        seen.delete(prev);
      }
    };
    dfs(target, [target], new Set([target]));
    return results;
  };

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], active?: string, relaxed?: [string, string]) => {
    const graphEdges: TreeGraphEdge[] = edges.map(([u, v, w]) => {
      const isRel = relaxed && ((relaxed[0] === u && relaxed[1] === v) || (relaxed[0] === v && relaxed[1] === u));
      return {
        from: u,
        to: v,
        weight: w,
        tone: isRel ? 'window' : settled.has(u) && settled.has(v) ? 'found' : 'default',
      };
    });
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { current: active ?? '—', settled: settled.size },
      visual: {
        kind: 'graph',
        width: 560,
        height: 225,
        nodes: nodes.map((n) => ({
          id: n.id,
          label: n.id,
          sublabel: dist[n.id] === Infinity ? '∞' : String(dist[n.id]),
          x: n.x,
          y: n.y,
          tone: n.id === active ? 'active' : settled.has(n.id) ? 'found' : dist[n.id] < Infinity ? 'window' : 'default',
        })),
        edges: graphEdges,
        auxLabel: 'Min-PQ',
        auxItems: [...pq].sort((a, b) => a.d - b.d).map((x) => `${x.node}:${x.d}`),
        auxKind: 'list',
        distanceTable: nodes.map((n) => ({
          node: n.id,
          dist: dist[n.id] === Infinity ? '∞' : String(dist[n.id]),
          tone: n.id === active ? 'active' : settled.has(n.id) ? 'found' : 'default',
        })),
      },
    });
  };

  snap('Initialize Dijkstra from source A (dist = 0)', 'Greedily settle the unvisited node with the smallest tentative distance, then relax its outgoing edges.', 0, 'init', 'A');

  while (pq.length > 0) {
    pq.sort((a, b) => a.d - b.d);
    const { node: u, d } = pq.shift()!;
    if (settled.has(u)) continue;
    settled.add(u);
    snap(`Settle node ${u} with shortest distance ${d}`, `Popped (${u}, ${d}) from the priority queue. Because all edge weights are non-negative, dist[${u}] = ${d} is final.`, 3, 'found', u);

    for (const { to: v, w } of adj[u]) {
      if (settled.has(v)) continue;
      if (d + w < dist[v]) {
        const old = dist[v] === Infinity ? '∞' : String(dist[v]);
        dist[v] = d + w;
        parents[v] = [u];
        pq.push({ node: v, d: dist[v] });
        snap(`Relax edge ${u}–${v} (w=${w}): ${old} → ${dist[v]}`, `Found shorter path to ${v} via ${u}: ${d} + ${w} = ${dist[v]} < ${old}. Push (${v}, ${dist[v]}) into PQ.`, 5, 'update', u, [u, v]);
      } else if (d + w === dist[v] && !parents[v].includes(u)) {
        parents[v].push(u);
      }
    }
  }

  const shortestPaths = reconstructPaths('A', 'F')
    .sort((a, b) => a.length - b.length || a.join('').localeCompare(b.join('')))
    .map((p) => p.join(' → '));
  const pathSummary = shortestPaths.length > 0 ? ` (${shortestPaths.join(' or ')})` : '';
  snap('All shortest paths settled!', `Shortest distance from A to F is ${dist.F}${pathSummary}.`, 6, 'done');
  return steps;
}

function makeTopologicalSortSteps(): VisualizerStep[] {
  const nodes = [
    { id: 'A', x: 80, y: 110 },
    { id: 'B', x: 220, y: 48 },
    { id: 'C', x: 220, y: 172 },
    { id: 'D', x: 365, y: 48 },
    { id: 'E', x: 365, y: 172 },
    { id: 'F', x: 490, y: 110 },
  ];
  const edges: Array<[string, string]> = [
    ['A', 'B'],
    ['A', 'C'],
    ['B', 'D'],
    ['C', 'D'],
    ['C', 'E'],
    ['D', 'F'],
    ['E', 'F'],
  ];
  const indeg: Record<string, number> = { A: 0, B: 1, C: 1, D: 2, E: 1, F: 2 };
  const adj: Record<string, string[]> = { A: ['B', 'C'], B: ['D'], C: ['D', 'E'], D: ['F'], E: ['F'], F: [] };
  const queue = ['A'];
  const order: string[] = [];
  const steps: VisualizerStep[] = [];
  let id = 0;

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], active?: string) => {
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { completed: order.length, queue: queue.join(',') || 'empty' },
      visual: {
        kind: 'graph',
        width: 560,
        height: 225,
        nodes: nodes.map((n) => ({
          id: n.id,
          label: n.id,
          sublabel: `in=${indeg[n.id]}`,
          x: n.x,
          y: n.y,
          tone:
            n.id === active
              ? 'active'
              : order.includes(n.id)
                ? 'found'
                : queue.includes(n.id)
                  ? 'window'
                  : 'default',
        })),
        edges: edges.map(([u, v]) => ({
          from: u,
          to: v,
          directed: true,
          tone: order.includes(u) ? 'discarded' : 'default',
        })),
        auxLabel: 'Zero in-degree Queue',
        auxItems: [...queue],
        auxKind: 'queue',
        secondaryLabel: 'Topo order',
        secondaryItems: [...order],
      },
    });
  };

  snap("Kahn's Algorithm — enqueue in-degree 0 nodes", 'A node can run once all its prerequisites are completed (in-degree = 0). Start with [A].', 0, 'init', 'A');

  while (queue.length > 0) {
    const u = queue.shift()!;
    order.push(u);
    const unlocked: string[] = [];
    for (const v of adj[u]) {
      indeg[v]--;
      if (indeg[v] === 0) {
        queue.push(v);
        unlocked.push(v);
      }
    }
    snap(
      `Process ${u} → decrement neighbors`,
      unlocked.length
        ? `Removed ${u}'s outgoing edges. [${unlocked.join(', ')}] hit in-degree 0 and joined the queue.`
        : `Removed ${u}'s outgoing edges. No neighbor reached in-degree 0 yet.`,
      3,
      'visit',
      u,
    );
  }

  snap('Valid topological ordering found!', `Order: ${order.join(' → ')}. If fewer than V nodes were output, the graph has a cycle.`, 5, 'done');
  return steps;
}

function makeUnionFindSteps(): VisualizerStep[] {
  const n = 6;
  const parent = [0, 1, 2, 3, 4, 5];
  const ops: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [3, 4],
    [4, 5],
    [2, 5],
  ];
  const positions = [
    { x: 75, y: 110 },
    { x: 165, y: 55 },
    { x: 255, y: 110 },
    { x: 345, y: 110 },
    { x: 435, y: 55 },
    { x: 525, y: 110 },
  ];

  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x];
    return x;
  };

  const steps: VisualizerStep[] = [];
  let id = 0;

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], pair?: [number, number], comps?: number) => {
    const edges: TreeGraphEdge[] = [];
    for (let i = 0; i < n; i++) {
      if (parent[i] !== i) {
        edges.push({ from: String(i), to: String(parent[i]), directed: true, tone: 'window' });
      }
    }
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { components: comps ?? new Set(parent.map((_, i) => find(i))).size },
      visual: {
        kind: 'graph',
        width: 600,
        height: 190,
        nodes: positions.map((p, i) => ({
          id: String(i),
          label: String(i),
          sublabel: `p=${parent[i]}`,
          x: p.x,
          y: p.y,
          tone: pair && (pair[0] === i || pair[1] === i) ? 'active' : parent[i] === i ? 'found' : 'default',
        })),
        edges,
        arrayStrip: {
          label: 'parent[] array',
          values: [...parent],
          showIndices: true,
        },
      },
    });
  };

  snap('Initialize 6 disjoint sets', 'Each node starts as its own root (parent[i] = i). Green nodes are component roots.', 0, 'init');

  for (const [a, b] of ops) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      parent[rb] = ra;
      snap(`union(${a}, ${b}) → connect root ${rb} to root ${ra}`, `find(${a}) = ${ra}, find(${b}) = ${rb}. Different components → set parent[${rb}] = ${ra}.`, 4, 'update', [a, b]);
    } else {
      snap(`union(${a}, ${b}) → already connected!`, `Both share root ${ra}. Adding edge (${a}, ${b}) would form a cycle.`, 3, 'compare', [a, b]);
    }
  }

  snap('All nodes unified into 1 component', 'Union-Find with path compression + union by rank runs in amortized O(α(n)) ≈ O(1) per op.', 5, 'done', undefined, 1);
  return steps;
}

function makeKnapsackSteps(): VisualizerStep[] {
  const weights = [1, 3, 4];
  const values = [15, 20, 30];
  const W = 5;
  const n = weights.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(W + 1).fill(0));
  const steps: VisualizerStep[] = [];
  let id = 0;

  const snap = (
    title: string,
    explanation: string,
    activeLine: number,
    action: VisualizerStep['action'],
    active?: [number, number],
    deps: Array<[number, number]> = [],
  ) => {
    const cells: MatrixCellVisual[][] = dp.map((row, i) =>
      row.map((val, w) => {
        const isAct = active && active[0] === i && active[1] === w;
        const isDep = deps.some(([dr, dc]) => dr === i && dc === w);
        let tone: NodeTone = i === 0 || w === 0 ? 'discarded' : val > 0 ? 'found' : 'default';
        if (isDep) tone = 'window';
        if (isAct) tone = 'active';
        return { value: val, tone };
      }),
    );
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: {
        capacity: W,
        items: `${n}`,
        best: dp[n][W],
      },
      visual: {
        kind: 'matrix',
        rows: n + 1,
        cols: W + 1,
        cells,
        cornerHeader: 'i \\ w',
        rowHeaders: ['0 items', 'w=1,v=15', 'w=3,v=20', 'w=4,v=30'],
        colHeaders: Array.from({ length: W + 1 }, (_, w) => String(w)),
        summaryBadges: [{ label: 'Max value', value: String(dp[n][W]), tone: 'found' }],
      },
    });
  };

  snap('Initialize 0/1 Knapsack DP table (W = 5)', 'dp[i][w] stores the best value using the first i items with capacity w. Row 0 and column 0 are base cases (0).', 0, 'init');

  for (let i = 1; i <= n; i++) {
    const wt = weights[i - 1];
    const val = values[i - 1];
    for (let w = 1; w <= W; w++) {
      const exclude = dp[i - 1][w];
      if (wt <= w) {
        const include = val + dp[i - 1][w - wt];
        dp[i][w] = Math.max(exclude, include);
        snap(
          `dp[${i}][${w}] = max(${exclude}, ${val} + ${dp[i - 1][w - wt]}) = ${dp[i][w]}`,
          `Item ${i} (w=${wt}, v=${val}) fits in capacity ${w}. Choose best of skipping (${exclude}) vs taking (${include}).`,
          4,
          'update',
          [i, w],
          [
            [i - 1, w],
            [i - 1, w - wt],
          ],
        );
      } else {
        dp[i][w] = exclude;
        snap(
          `dp[${i}][${w}] = ${exclude} (too heavy)`,
          `Item ${i} weighs ${wt} > capacity ${w}, so copy exclude value dp[${i - 1}][${w}] = ${exclude}.`,
          3,
          'compare',
          [i, w],
          [[i - 1, w]],
        );
      }
    }
  }

  snap(`Optimal knapsack value = ${dp[n][W]}`, `Take item 1 (w=1, v=15) and item 3 (w=4, v=30) for weight 5 and max value 45.`, 5, 'done', [n, W]);
  return steps;
}

export const GRAPHS_AND_DP_PATTERNS: DsaPatternDefinition[] = [
  {
    id: 'shortest-path-dijkstra',
    name: 'Shortest Path (Dijkstra)',
    shortName: 'Dijkstra',
    category: 'Advanced Graphs & DP',
    difficulty: 'Advanced',
    summary: 'Compute shortest paths from a source to all nodes in a non-negative weighted graph using a min-priority queue.',
    whenToUse: [
      'Weighted shortest path with non-negative weights',
      'Network delay time / cheapest flight with min-heap',
      'Path with minimum effort on weighted grids',
    ],
    timeComplexity: 'O((V + E) log V)',
    spaceComplexity: 'O(V + E)',
    pseudocode: [
      'dist[src] = 0; pq = [(0, src)]',
      'while pq not empty:',
      '  d, u = heappop(pq)',
      '  if d > dist[u]: continue',
      '  for v, w in adj[u]:',
      '    if d + w < dist[v]: update & push',
      'return dist',
    ],
    practiceProblems: [
      { title: 'Network Delay Time', difficulty: 'Medium', leetcode: 743 },
      { title: 'Path With Minimum Effort', difficulty: 'Medium', leetcode: 1631 },
      { title: 'Cheapest Flights Within K Stops', difficulty: 'Medium', leetcode: 787 },
    ],
    generateSteps: makeDijkstraSteps,
  },
  {
    id: 'topological-sort',
    name: "Topological Sort (Kahn's)",
    shortName: 'Topo Sort',
    category: 'Advanced Graphs & DP',
    difficulty: 'Intermediate',
    summary: 'Order nodes of a Directed Acyclic Graph (DAG) so every prerequisite appears before its dependents.',
    whenToUse: [
      'Course schedule & dependency resolution',
      'Build order / task scheduling',
      'Cycle detection in directed graphs',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V + E)',
    pseudocode: [
      'queue = [v for v if indegree[v] == 0]',
      'while queue not empty:',
      '  u = queue.popleft(); order.append(u)',
      '  for v in adj[u]:',
      '    indegree[v] -= 1; enqueue if 0',
      'return order',
    ],
    practiceProblems: [
      { title: 'Course Schedule', difficulty: 'Medium', leetcode: 207 },
      { title: 'Course Schedule II', difficulty: 'Medium', leetcode: 210 },
      { title: 'Alien Dictionary', difficulty: 'Hard', leetcode: 269 },
    ],
    generateSteps: makeTopologicalSortSteps,
  },
  {
    id: 'union-find',
    name: 'Union-Find (Disjoint Set)',
    shortName: 'Union-Find',
    category: 'Advanced Graphs & DP',
    difficulty: 'Intermediate',
    summary: 'Track dynamic connected components and detect cycles in undirected graphs in near-constant amortized time.',
    whenToUse: [
      'Merging groups or accounts dynamically',
      'Redundant connection / cycle detection',
      "Kruskal's Minimum Spanning Tree",
    ],
    timeComplexity: 'O(α(n)) amortized',
    spaceComplexity: 'O(n)',
    pseudocode: [
      'parent = [i for i in 0..n-1]',
      'find(x): compress path to root',
      'union(a, b):',
      '  ra, rb = find(a), find(b)',
      '  if ra != rb: parent[rb] = ra',
      'return components',
    ],
    practiceProblems: [
      { title: 'Redundant Connection', difficulty: 'Medium', leetcode: 684 },
      { title: 'Accounts Merge', difficulty: 'Medium', leetcode: 721 },
      { title: 'Graph Valid Tree', difficulty: 'Medium', leetcode: 261 },
    ],
    generateSteps: makeUnionFindSteps,
  },
  {
    id: 'dynamic-programming-knapsack',
    name: 'Dynamic Programming (0/1 Knapsack)',
    shortName: '0/1 Knapsack DP',
    category: 'Advanced Graphs & DP',
    difficulty: 'Advanced',
    summary: 'Solve overlapping subproblems once and cache them in a bottom-up table where each cell reads from prior decisions.',
    whenToUse: [
      'Choose/skip optimization under a capacity constraint',
      'Subset sum / partition equal subset sum',
      'Coin change, edit distance, LCS',
    ],
    timeComplexity: 'O(n × W)',
    spaceComplexity: 'O(n × W)',
    pseudocode: [
      'dp = zeros(n + 1, W + 1)',
      'for i from 1..n, w from 1..W:',
      '  if weight[i] > w:',
      '    dp[i][w] = dp[i-1][w]',
      '  else: dp[i][w] = max(skip, val[i] + dp[i-1][w-wt])',
      'return dp[n][W]',
    ],
    practiceProblems: [
      { title: 'Partition Equal Subset Sum', difficulty: 'Medium', leetcode: 416 },
      { title: 'Coin Change', difficulty: 'Medium', leetcode: 322 },
      { title: 'Target Sum', difficulty: 'Medium', leetcode: 494 },
    ],
    generateSteps: makeKnapsackSteps,
  },
];
