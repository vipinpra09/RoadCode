import {
  DsaPatternDefinition,
  MatrixCellVisual,
  NodeTone,
  TreeGraphEdge,
  TreeGraphNode,
  VisualizerStep,
} from '../types';

function makeTreeTraversalSteps(_raw?: string, mode = 'bfs'): VisualizerStep[] {
  const vals = [1, 2, 3, 4, 5, 6, 7];
  const positions = [
    { x: 260, y: 36 },
    { x: 140, y: 112 },
    { x: 380, y: 112 },
    { x: 80, y: 192 },
    { x: 200, y: 192 },
    { x: 320, y: 192 },
    { x: 440, y: 192 },
  ];
  const children: Record<number, number[]> = { 0: [1, 2], 1: [3, 4], 2: [5, 6] };
  const baseEdges: TreeGraphEdge[] = [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
    { from: '2', to: '5' },
    { from: '2', to: '6' },
  ];

  const steps: VisualizerStep[] = [];
  let id = 0;
  const visited: number[] = [];

  const renderNodes = (active?: number, frontier: number[] = []): TreeGraphNode[] =>
    vals.map((v, i) => ({
      id: String(i),
      label: String(v),
      x: positions[i].x,
      y: positions[i].y,
      tone:
        i === active
          ? 'active'
          : visited.includes(i)
            ? 'found'
            : frontier.includes(i)
              ? 'window'
              : 'default',
    }));

  if (mode === 'bfs') {
    const queue = [0];
    steps.push({
      id: id++,
      title: 'BFS (Level-Order) — enqueue root 1',
      action: 'init',
      explanation: 'BFS uses a FIFO queue so nodes are visited level by level from top to bottom, left to right.',
      activeLine: 0,
      variables: { mode: 'Level-Order BFS', queue: '[1]' },
      visual: {
        kind: 'graph',
        width: 520,
        height: 230,
        nodes: renderNodes(undefined, queue),
        edges: baseEdges,
        auxLabel: 'Queue (FIFO)',
        auxItems: queue.map((i) => String(vals[i])),
        auxKind: 'queue',
        secondaryLabel: 'Visit order',
        secondaryItems: [],
      },
    });

    while (queue.length > 0) {
      const curr = queue.shift()!;
      visited.push(curr);
      for (const nxt of children[curr] ?? []) queue.push(nxt);
      steps.push({
        id: id++,
        title: `Dequeue & visit node ${vals[curr]}`,
        action: 'visit',
        explanation: `Visited ${vals[curr]}. Enqueue its children: ${(children[curr] ?? []).map((c) => vals[c]).join(', ') || 'none'}.`,
        activeLine: 2,
        variables: { visited: visited.length, current: vals[curr] },
        visual: {
          kind: 'graph',
          width: 520,
          height: 230,
          nodes: renderNodes(curr, queue),
          edges: baseEdges,
          auxLabel: 'Queue (FIFO)',
          auxItems: queue.map((i) => String(vals[i])),
          auxKind: 'queue',
          secondaryLabel: 'Visit order',
          secondaryItems: visited.map((i) => String(vals[i])),
        },
      });
    }
  } else {
    const orderLabel = mode === 'inorder' ? 'Inorder (L→Root→R)' : mode === 'postorder' ? 'Postorder (L→R→Root)' : 'Preorder (Root→L→R)';
    const order: number[] = [];
    const dfs = (u: number) => {
      const ch = children[u] ?? [];
      if (mode === 'preorder') order.push(u);
      if (ch[0] !== undefined) dfs(ch[0]);
      if (mode === 'inorder') order.push(u);
      if (ch[1] !== undefined) dfs(ch[1]);
      if (mode === 'postorder') order.push(u);
    };
    dfs(0);

    steps.push({
      id: id++,
      title: `DFS ${orderLabel} — start at root 1`,
      action: 'init',
      explanation: `Depth-First Search follows a branch as deep as possible before backtracking.`,
      activeLine: 0,
      variables: { mode: orderLabel },
      visual: {
        kind: 'graph',
        width: 520,
        height: 230,
        nodes: renderNodes(0),
        edges: baseEdges,
        auxLabel: 'Traversal',
        auxItems: [orderLabel],
        auxKind: 'list',
        secondaryLabel: 'Visit order',
        secondaryItems: [],
      },
    });

    for (const u of order) {
      visited.push(u);
      steps.push({
        id: id++,
        title: `Visit node ${vals[u]}`,
        action: 'visit',
        explanation: `${orderLabel} records node ${vals[u]}. Sequence so far: [${visited.map((i) => vals[i]).join(', ')}].`,
        activeLine: 4,
        variables: { current: vals[u], visited: visited.length },
        visual: {
          kind: 'graph',
          width: 520,
          height: 230,
          nodes: renderNodes(u),
          edges: baseEdges,
          auxLabel: 'Traversal',
          auxItems: [orderLabel],
          auxKind: 'list',
          secondaryLabel: 'Visit order',
          secondaryItems: visited.map((i) => String(vals[i])),
        },
      });
    }
  }

  steps.push({
    id,
    title: 'Tree traversal complete',
    action: 'done',
    explanation: `Final order: [${visited.map((i) => vals[i]).join(' → ')}].`,
    activeLine: 5,
    variables: { result: visited.map((i) => vals[i]).join(',') },
    visual: {
      kind: 'graph',
      width: 520,
      height: 230,
      nodes: renderNodes(),
      edges: baseEdges,
      secondaryLabel: 'Final order',
      secondaryItems: visited.map((i) => String(vals[i])),
    },
  });

  return steps;
}

function makeMatrixIslandsSteps(): VisualizerStep[] {
  const grid = [
    [1, 1, 0, 0, 0],
    [1, 1, 0, 0, 1],
    [0, 0, 0, 1, 1],
    [0, 0, 0, 0, 0],
    [1, 0, 1, 1, 0],
  ];
  const R = grid.length;
  const C = grid[0].length;
  const visited = Array.from({ length: R }, () => new Array(C).fill(false));
  const islandId = Array.from({ length: R }, () => new Array(C).fill(0));
  const steps: VisualizerStep[] = [];
  let id = 0;
  let islands = 0;

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], activeCell?: [number, number]) => {
    const cells: MatrixCellVisual[][] = grid.map((row, r) =>
      row.map((val, c) => {
        const isActive = activeCell && activeCell[0] === r && activeCell[1] === c;
        let tone: NodeTone = val === 0 ? 'discarded' : 'default';
        if (visited[r][c]) tone = 'found';
        if (isActive) tone = 'active';
        return {
          value: val === 0 ? '0' : '1',
          tone,
          tag: islandId[r][c] > 0 ? `#${islandId[r][c]}` : undefined,
        };
      }),
    );
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { islands, active: activeCell ? `(${activeCell[0]},${activeCell[1]})` : '—' },
      visual: {
        kind: 'matrix',
        rows: R,
        cols: C,
        cells,
        rowHeaders: ['r0', 'r1', 'r2', 'r3', 'r4'],
        colHeaders: ['c0', 'c1', 'c2', 'c3', 'c4'],
        summaryBadges: [{ label: 'Islands found', value: String(islands), tone: 'found' }],
      },
    });
  };

  snap('Scan 2D grid for unvisited land (1)', 'Whenever we hit an unvisited land cell (1), increment the island count and flood-fill all 4-directionally connected land.', 0, 'init');

  const dfs = (r: number, c: number) => {
    if (r < 0 || c < 0 || r >= R || c >= C || grid[r][c] === 0 || visited[r][c]) return;
    visited[r][c] = true;
    islandId[r][c] = islands;
    snap(`Flood-fill cell (${r}, ${c}) for Island #${islands}`, `Mark (${r}, ${c}) visited and recurse to its 4 neighbors (up, down, left, right).`, 5, 'visit', [r, c]);
    dfs(r - 1, c);
    dfs(r + 1, c);
    dfs(r, c - 1);
    dfs(r, c + 1);
  };

  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      if (grid[r][c] === 1 && !visited[r][c]) {
        islands++;
        snap(`Discovered Island #${islands} at (${r}, ${c})`, `Unvisited land cell found! Start DFS flood-fill to mark the whole island.`, 3, 'found', [r, c]);
        dfs(r, c);
      }
    }
  }

  snap(`Done! Total islands = ${islands}`, `Every cell was visited at most once → O(R × C) time.`, 6, 'done');
  return steps;
}

const SAMPLE_GRAPH = {
  nodes: [
    { id: 'A', x: 90, y: 110 },
    { id: 'B', x: 220, y: 48 },
    { id: 'C', x: 220, y: 172 },
    { id: 'D', x: 360, y: 48 },
    { id: 'E', x: 360, y: 172 },
    { id: 'F', x: 470, y: 110 },
  ],
  edges: [
    ['A', 'B'],
    ['A', 'C'],
    ['B', 'D'],
    ['C', 'E'],
    ['D', 'F'],
    ['E', 'F'],
    ['B', 'E'],
  ] as Array<[string, string]>,
  adj: {
    A: ['B', 'C'],
    B: ['A', 'D', 'E'],
    C: ['A', 'E'],
    D: ['B', 'F'],
    E: ['C', 'B', 'F'],
    F: ['D', 'E'],
  } as Record<string, string[]>,
};

function makeGraphDfsSteps(): VisualizerStep[] {
  const visited = new Set<string>();
  const order: string[] = [];
  const stack: string[] = [];
  const steps: VisualizerStep[] = [];
  let id = 0;

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], active?: string) => {
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { current: active ?? '—', visited: order.join(' → ') || 'none' },
      visual: {
        kind: 'graph',
        width: 550,
        height: 220,
        nodes: SAMPLE_GRAPH.nodes.map((n) => ({
          id: n.id,
          label: n.id,
          x: n.x,
          y: n.y,
          tone: n.id === active ? 'active' : visited.has(n.id) ? 'found' : 'default',
        })),
        edges: SAMPLE_GRAPH.edges.map(([u, v]) => ({
          from: u,
          to: v,
          tone: visited.has(u) && visited.has(v) ? 'window' : 'default',
        })),
        auxLabel: 'Call Stack',
        auxItems: [...stack],
        auxKind: 'stack',
        secondaryLabel: 'Visit order',
        secondaryItems: [...order],
      },
    });
  };

  snap('Graph DFS starting from A', 'Explore as deeply as possible along each branch using recursion/stack and a visited set to avoid cycles.', 0, 'init');

  const dfs = (u: string) => {
    visited.add(u);
    order.push(u);
    stack.push(u);
    snap(`Visit ${u} (push to call stack)`, `Marked ${u} as visited. Check neighbors: [${SAMPLE_GRAPH.adj[u].join(', ')}].`, 2, 'visit', u);
    for (const v of SAMPLE_GRAPH.adj[u]) {
      if (!visited.has(v)) {
        dfs(v);
      }
    }
    stack.pop();
  };

  dfs('A');
  snap('DFS complete', `Visited all reachable nodes: ${order.join(' → ')}. Time: O(V + E).`, 5, 'done');
  return steps;
}

function makeGraphBfsSteps(): VisualizerStep[] {
  const visited = new Set<string>(['A']);
  const queue = ['A'];
  const dist: Record<string, number> = { A: 0 };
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
      variables: { current: active ?? '—', queueSize: queue.length, visited: order.join(' → ') || 'none' },
      visual: {
        kind: 'graph',
        width: 550,
        height: 220,
        nodes: SAMPLE_GRAPH.nodes.map((n) => ({
          id: n.id,
          label: n.id,
          sublabel: dist[n.id] !== undefined ? `d=${dist[n.id]}` : undefined,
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
        edges: SAMPLE_GRAPH.edges.map(([u, v]) => ({
          from: u,
          to: v,
          tone: order.includes(u) && visited.has(v) ? 'window' : 'default',
        })),
        auxLabel: 'Queue (FIFO)',
        auxItems: [...queue],
        auxKind: 'queue',
        secondaryLabel: 'Visit order',
        secondaryItems: [...order],
      },
    });
  };

  snap('Graph BFS starting from A (d = 0)', 'BFS expands outward in concentric waves, guaranteeing the shortest path in unweighted graphs.', 0, 'init', 'A');

  while (queue.length > 0) {
    const u = queue.shift()!;
    order.push(u);
    const added: string[] = [];
    for (const v of SAMPLE_GRAPH.adj[u]) {
      if (!visited.has(v)) {
        visited.add(v);
        dist[v] = dist[u] + 1;
        queue.push(v);
        added.push(v);
      }
    }
    snap(
      `Dequeue ${u} (distance ${dist[u]})`,
      added.length
        ? `Discovered neighbors [${added.join(', ')}] at distance ${dist[u] + 1} and pushed them to the queue.`
        : `All neighbors of ${u} are already visited.`,
      3,
      'visit',
      u,
    );
  }

  snap('BFS complete — shortest unweighted distances found', `Visited order: ${order.join(' → ')}. Node F reached in ${dist.F} hops.`, 5, 'done');
  return steps;
}

export const TREES_AND_GRIDS_PATTERNS: DsaPatternDefinition[] = [
  {
    id: 'tree-traversal',
    name: 'Binary Tree Traversal',
    shortName: 'Tree BFS / DFS',
    category: 'Trees & Grids',
    difficulty: 'Beginner',
    summary: 'Switch between Level-Order BFS (Queue) and Preorder, Inorder, and Postorder DFS traversals on a binary tree.',
    whenToUse: [
      'Level-by-level tree views (BFS)',
      'BST sorted output (Inorder DFS)',
      'Evaluating/deleting bottom-up subtrees (Postorder DFS)',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(w) BFS / O(h) DFS',
    pseudocode: [
      'queue = [root]',
      'while queue not empty:',
      '  node = queue.popleft()',
      '  visit(node)',
      '  enqueue node.left, node.right',
      'return order',
    ],
    modes: [
      { id: 'bfs', label: 'Level-Order' },
      { id: 'preorder', label: 'Preorder' },
      { id: 'inorder', label: 'Inorder' },
      { id: 'postorder', label: 'Postorder' },
    ],
    practiceProblems: [
      { title: 'Binary Tree Level Order Traversal', difficulty: 'Medium', leetcode: 102 },
      { title: 'Binary Tree Inorder Traversal', difficulty: 'Easy', leetcode: 94 },
      { title: 'Maximum Depth of Binary Tree', difficulty: 'Easy', leetcode: 104 },
    ],
    generateSteps: makeTreeTraversalSteps,
  },
  {
    id: 'matrix-traversal',
    name: 'Matrix Traversal (Islands)',
    shortName: 'Matrix Islands',
    category: 'Trees & Grids',
    difficulty: 'Intermediate',
    summary: 'Treat a 2D grid as an implicit graph and flood-fill connected components (up, down, left, right) with DFS or BFS.',
    whenToUse: [
      'Number of islands / max area of island',
      'Flood fill / rotting oranges',
      'Shortest path in a binary maze',
    ],
    timeComplexity: 'O(R × C)',
    spaceComplexity: 'O(R × C)',
    pseudocode: [
      'for r in 0..R-1, c in 0..C-1:',
      '  if grid[r][c] == 1 and not visited[r][c]:',
      '    islands += 1',
      '    dfs(r, c)  // mark entire component',
      'function dfs(r, c):',
      '  mark visited; recurse on 4 neighbors',
      'return islands',
    ],
    practiceProblems: [
      { title: 'Number of Islands', difficulty: 'Medium', leetcode: 200 },
      { title: 'Max Area of Island', difficulty: 'Medium', leetcode: 695 },
      { title: 'Rotting Oranges', difficulty: 'Medium', leetcode: 994 },
    ],
    generateSteps: makeMatrixIslandsSteps,
  },
  {
    id: 'graph-dfs',
    name: 'Depth-First Search (DFS)',
    shortName: 'Graph DFS',
    category: 'Trees & Grids',
    difficulty: 'Beginner',
    summary: 'Explore a graph branch-by-branch using a recursion stack and visited set to detect cycles, components, or paths.',
    whenToUse: [
      'Connected components & reachability',
      'Cycle detection in directed/undirected graphs',
      'Clone graph / path existence',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    pseudocode: [
      'visited = set()',
      'function dfs(u):',
      '  visited.add(u); record(u)',
      '  for v in adj[u]:',
      '    if v not in visited: dfs(v)',
      'dfs(start)',
    ],
    practiceProblems: [
      { title: 'Clone Graph', difficulty: 'Medium', leetcode: 133 },
      { title: 'Number of Provinces', difficulty: 'Medium', leetcode: 547 },
      { title: 'All Paths From Source to Target', difficulty: 'Medium', leetcode: 797 },
    ],
    generateSteps: makeGraphDfsSteps,
  },
  {
    id: 'graph-bfs',
    name: 'Breadth-First Search (BFS)',
    shortName: 'Graph BFS',
    category: 'Trees & Grids',
    difficulty: 'Beginner',
    summary: 'Explore a graph wave-by-wave with a queue to guarantee the shortest path in any unweighted graph.',
    whenToUse: [
      'Shortest path in unweighted graphs',
      'Word ladder / minimum mutations',
      'Multi-source wave propagation',
    ],
    timeComplexity: 'O(V + E)',
    spaceComplexity: 'O(V)',
    pseudocode: [
      'queue = [start]; visited = {start}',
      'while queue not empty:',
      '  u = queue.popleft()',
      '  for v in adj[u]:',
      '    if v not in visited: visit & enqueue v',
      'return distances',
    ],
    practiceProblems: [
      { title: 'Word Ladder', difficulty: 'Hard', leetcode: 127 },
      { title: 'Shortest Path in Binary Matrix', difficulty: 'Medium', leetcode: 1091 },
      { title: 'Open the Lock', difficulty: 'Medium', leetcode: 752 },
    ],
    generateSteps: makeGraphBfsSteps,
  },
];
