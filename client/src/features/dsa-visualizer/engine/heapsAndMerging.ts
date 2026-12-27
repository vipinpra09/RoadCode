import {
  DsaPatternDefinition,
  NodeTone,
  TreeGraphEdge,
  TreeGraphNode,
  VisualizerStep,
  layoutCompleteBinaryTree,
  parseNumberArray,
  parsePatternInteger,
  splitPatternInput,
} from '../types';

function siftUpMin(heap: number[], idx: number) {
  while (idx > 0) {
    const p = Math.floor((idx - 1) / 2);
    if (heap[p] <= heap[idx]) break;
    [heap[p], heap[idx]] = [heap[idx], heap[p]];
    idx = p;
  }
}

function siftDownMin(heap: number[], idx: number) {
  const n = heap.length;
  while (true) {
    let smallest = idx;
    const l = 2 * idx + 1;
    const r = 2 * idx + 2;
    if (l < n && heap[l] < heap[smallest]) smallest = l;
    if (r < n && heap[r] < heap[smallest]) smallest = r;
    if (smallest === idx) break;
    [heap[idx], heap[smallest]] = [heap[smallest], heap[idx]];
    idx = smallest;
  }
}

function siftUpMax(heap: number[], idx: number) {
  while (idx > 0) {
    const p = Math.floor((idx - 1) / 2);
    if (heap[p] >= heap[idx]) break;
    [heap[p], heap[idx]] = [heap[idx], heap[p]];
    idx = p;
  }
}

function siftDownMax(heap: number[], idx: number) {
  const n = heap.length;
  while (true) {
    let largest = idx;
    const l = 2 * idx + 1;
    const r = 2 * idx + 2;
    if (l < n && heap[l] > heap[largest]) largest = l;
    if (r < n && heap[r] > heap[largest]) largest = r;
    if (largest === idx) break;
    [heap[idx], heap[largest]] = [heap[largest], heap[idx]];
    idx = largest;
  }
}

function makeTopKSteps(rawInput?: string): VisualizerStep[] {
  const [arrayInput, parameter] = splitPatternInput(rawInput);
  const arr = parseNumberArray(arrayInput, [3, 10, 5, 2, 8, 12, 6], 3, 10);
  const k = parsePatternInteger(parameter, 3);
  if (k < 1 || k > arr.length) throw new Error(`Enter a k between 1 and ${arr.length}.`);
  const heap: number[] = [];
  const steps: VisualizerStep[] = [];
  let id = 0;

  steps.push({
    id: id++,
    title: `Find top ${k} largest using a min-heap`,
    action: 'init',
    explanation: `Keep a min-heap of size at most ${k}. The smallest candidate sits at the root so we can evict it in O(log k) whenever size > ${k}.`,
    activeLine: 0,
    variables: { k, heapSize: 0 },
    visual: {
      kind: 'graph',
      width: 440,
      height: 220,
      nodes: [],
      edges: [],
      arrayStrip: { label: 'Input stream', values: arr, showIndices: true },
      auxLabel: 'Min-Heap (root = min)',
      auxItems: [],
      auxKind: 'list',
    },
  });

  for (let i = 0; i < arr.length; i++) {
    const val = arr[i];
    heap.push(val);
    siftUpMin(heap, heap.length - 1);
    const tree = layoutCompleteBinaryTree(heap, 440, 220, { 0: 'window' });

    steps.push({
      id: id++,
      title: `Push ${val} into min-heap`,
      action: 'push',
      explanation: `Insert ${val} and bubble up to restore the min-heap invariant. Heap size is now ${heap.length}.`,
      activeLine: 2,
      variables: { i, val, minRoot: heap[0], size: heap.length },
      visual: {
        kind: 'graph',
        width: 440,
        height: 220,
        nodes: tree.nodes,
        edges: tree.edges,
        arrayStrip: {
          label: 'Input stream',
          values: arr,
          tones: { [i]: 'active' },
          pointers: [{ label: 'i', index: i, tone: 'blue' }],
          showIndices: true,
        },
        auxLabel: `Min-Heap (${heap.length}/${k})`,
        auxItems: heap.map(String),
        auxKind: 'list',
      },
    });

    if (heap.length > k) {
      const evicted = heap[0];
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        siftDownMin(heap, 0);
      }
      const after = layoutCompleteBinaryTree(heap, 440, 220, { 0: 'found' });
      steps.push({
        id: id++,
        title: `Heap > ${k} → evict min (${evicted})`,
        action: 'pop',
        explanation: `${evicted} is too small to be in the top ${k}. Pop the root and sift down.`,
        activeLine: 4,
        variables: { evicted, newRoot: heap[0], size: heap.length },
        visual: {
          kind: 'graph',
          width: 440,
          height: 220,
          nodes: after.nodes,
          edges: after.edges,
          arrayStrip: {
            label: 'Input stream',
            values: arr,
            tones: { [i]: 'window' },
            showIndices: true,
          },
          auxLabel: `Min-Heap (${heap.length}/${k})`,
          auxItems: heap.map(String),
          auxKind: 'list',
        },
      });
    }
  }

  const allFound = Object.fromEntries(heap.map((_, idx) => [idx, 'found' as NodeTone]));
  const finalTree = layoutCompleteBinaryTree(heap, 440, 220, allFound);
  const sortedTopK = [...heap].sort((a, b) => b - a);
  steps.push({
    id,
    title: `Top ${k} elements: [${sortedTopK.join(', ')}]`,
    action: 'done',
    explanation: `The min-heap holds exactly the ${k} largest elements. Total time O(n log k) instead of O(n log n).`,
    activeLine: 5,
    variables: { topK: `[${sortedTopK.join(', ')}]` },
    visual: {
      kind: 'graph',
      width: 440,
      height: 220,
      nodes: finalTree.nodes,
      edges: finalTree.edges,
      arrayStrip: { label: 'Input stream', values: arr, showIndices: true },
      auxLabel: `Top ${k} result`,
      auxItems: sortedTopK.map(String),
      auxKind: 'list',
    },
  });

  return steps;
}

function makeTwoHeapsSteps(): VisualizerStep[] {
  const stream = [5, 15, 1, 3, 8, 7];
  const maxHeap: number[] = []; // lower half
  const minHeap: number[] = []; // upper half
  const steps: VisualizerStep[] = [];
  let id = 0;

  const getMedian = () => {
    if (maxHeap.length === 0) return '—';
    if (maxHeap.length > minHeap.length) return String(maxHeap[0]);
    return ((maxHeap[0] + minHeap[0]) / 2).toFixed(1).replace(/\.0$/, '');
  };

  const makeSnap = (streamIndex: number, title: string, explanation: string, activeLine: number, action: VisualizerStep['action']) => {
    const leftTree = layoutCompleteBinaryTree(maxHeap, 240, 175, maxHeap.length ? { 0: 'found' } : {}, 'mx');
    const rightTree = layoutCompleteBinaryTree(minHeap, 240, 175, minHeap.length ? { 0: 'found' } : {}, 'mn');
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: {
        streamIdx: streamIndex,
        leftMax: maxHeap[0] ?? '—',
        rightMin: minHeap[0] ?? '—',
        median: getMedian(),
      },
      visual: {
        kind: 'two-heaps',
        stream,
        streamIndex,
        maxHeap: { label: 'Max-Heap (lower half)', nodes: leftTree.nodes, edges: leftTree.edges, values: [...maxHeap] },
        minHeap: { label: 'Min-Heap (upper half)', nodes: rightTree.nodes, edges: rightTree.edges, values: [...minHeap] },
        median: getMedian(),
      },
    });
  };

  makeSnap(-1, 'Initialize two balanced heaps', 'Lower half lives in a Max-Heap; upper half lives in a Min-Heap. Their roots instantly give the running median in O(1).', 0, 'init');

  for (let i = 0; i < stream.length; i++) {
    const num = stream[i];
    if (maxHeap.length === 0 || num <= maxHeap[0]) {
      maxHeap.push(num);
      siftUpMax(maxHeap, maxHeap.length - 1);
    } else {
      minHeap.push(num);
      siftUpMin(minHeap, minHeap.length - 1);
    }

    // Rebalance so maxHeap.length is equal to minHeap.length or minHeap.length + 1
    if (maxHeap.length > minHeap.length + 1) {
      const moved = maxHeap[0];
      const last = maxHeap.pop()!;
      if (maxHeap.length > 0) {
        maxHeap[0] = last;
        siftDownMax(maxHeap, 0);
      }
      minHeap.push(moved);
      siftUpMin(minHeap, minHeap.length - 1);
    } else if (minHeap.length > maxHeap.length) {
      const moved = minHeap[0];
      const last = minHeap.pop()!;
      if (minHeap.length > 0) {
        minHeap[0] = last;
        siftDownMin(minHeap, 0);
      }
      maxHeap.push(moved);
      siftUpMax(maxHeap, maxHeap.length - 1);
    }

    makeSnap(
      i,
      `Add ${num} → running median is ${getMedian()}`,
      `Inserted ${num} and rebalanced sizes (${maxHeap.length} vs ${minHeap.length}). Median = ${getMedian()}.`,
      maxHeap.length === minHeap.length ? 5 : 4,
      'update',
    );
  }

  return steps;
}

function makeKWayMergeSteps(): VisualizerStep[] {
  const lists = [
    [1, 4, 7],
    [2, 5, 8],
    [3, 6, 9],
  ];
  const ptrs = [0, 0, 0];
  const merged: number[] = [];
  const steps: VisualizerStep[] = [];
  let id = 0;

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], pickList?: number) => {
    const frontier = lists
      .map((l, li) => (ptrs[li] < l.length ? `L${li}:${l[ptrs[li]]}` : null))
      .filter(Boolean) as string[];
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { mergedCount: merged.length, heapSize: frontier.length },
      visual: {
        kind: 'array',
        strips: lists.map((list, li) => {
          const tones: Record<number, NodeTone> = {};
          for (let j = 0; j < list.length; j++) {
            if (j < ptrs[li]) tones[j] = 'discarded';
            else if (j === ptrs[li]) tones[j] = li === pickList ? 'found' : 'window';
          }
          return {
            label: `Sorted List ${li}`,
            values: list,
            tones,
            pointers: ptrs[li] < list.length ? [{ label: 'head', index: ptrs[li], tone: li === pickList ? 'emerald' : 'amber' }] : [],
          };
        }),
        listOutput: { title: 'Merged output', items: [...merged] },
        stack: { title: 'Min-Heap frontier', items: frontier },
      },
    });
  };

  snap('Initialize min-heap with head of each sorted list', 'Push the first element of all K sorted lists into a min-heap of size K.', 0, 'init');

  while (true) {
    let bestLi = -1;
    let bestVal = Infinity;
    for (let li = 0; li < lists.length; li++) {
      if (ptrs[li] < lists[li].length && lists[li][ptrs[li]] < bestVal) {
        bestVal = lists[li][ptrs[li]];
        bestLi = li;
      }
    }
    if (bestLi === -1) break;

    merged.push(bestVal);
    ptrs[bestLi]++;
    snap(
      `Extract min ${bestVal} from List ${bestLi}`,
      `Pop ${bestVal} from the min-heap and append to output.${
        ptrs[bestLi] < lists[bestLi].length
          ? ` Push next item (${lists[bestLi][ptrs[bestLi]]}) from List ${bestLi}.`
          : ` List ${bestLi} is exhausted.`
      }`,
      3,
      'pop',
      bestLi,
    );
  }

  snap('K-way merge complete', `All 9 elements merged in sorted order: [${merged.join(', ')}].`, 5, 'done');
  return steps;
}

function makeTrieSteps(): VisualizerStep[] {
  const words = ['cat', 'car', 'dog'];
  interface TrieNode {
    id: string;
    ch: string;
    children: Record<string, TrieNode>;
    isEnd: boolean;
    x: number;
    y: number;
  }

  const root: TrieNode = { id: 'root', ch: '∅', children: {}, isEnd: false, x: 280, y: 32 };
  const allNodes: TrieNode[] = [root];
  const allEdges: TreeGraphEdge[] = [];
  let seq = 1;

  const xPositions: Record<string, number> = {
    c: 170,
    ca: 170,
    cat: 115,
    car: 225,
    d: 390,
    do: 390,
    dog: 390,
  };

  const toGraph = (activeIds: Set<string>, foundId?: string): { nodes: TreeGraphNode[]; edges: TreeGraphEdge[] } => ({
    nodes: allNodes.map((n) => ({
      id: n.id,
      label: n.ch,
      x: n.x,
      y: n.y,
      isEnd: n.isEnd,
      tone: n.id === foundId ? 'found' : activeIds.has(n.id) ? 'active' : n.isEnd ? 'window' : 'default',
    })),
    edges: allEdges.map((e) => ({
      ...e,
      tone: activeIds.has(e.to) ? 'active' : 'default',
    })),
  });

  const steps: VisualizerStep[] = [];
  let id = 0;

  steps.push({
    id: id++,
    title: 'Initialize empty Trie root',
    action: 'init',
    explanation: 'A Trie shares common prefixes across words. We will insert ["cat", "car", "dog"] and then search for "car".',
    activeLine: 0,
    variables: { words: words.join(', ') },
    visual: {
      kind: 'graph',
      width: 560,
      height: 245,
      ...toGraph(new Set(['root'])),
      auxLabel: 'Dictionary',
      auxItems: [],
      auxKind: 'list',
    },
  });

  const inserted: string[] = [];
  for (const w of words) {
    let curr = root;
    let prefix = '';
    const path = new Set<string>(['root']);

    for (const ch of w) {
      prefix += ch;
      if (!curr.children[ch]) {
        const nodeId = `t${seq++}`;
        const child: TrieNode = {
          id: nodeId,
          ch,
          children: {},
          isEnd: false,
          x: xPositions[prefix] ?? 280,
          y: 32 + prefix.length * 60,
        };
        curr.children[ch] = child;
        allNodes.push(child);
        allEdges.push({ from: curr.id, to: child.id, label: ch });
      }
      curr = curr.children[ch];
      path.add(curr.id);
      steps.push({
        id: id++,
        title: `Insert "${w}" → node '${ch}'`,
        action: 'update',
        explanation: `Prefix "${prefix}" ${curr.isEnd ? 'exists' : 'traversed/created'} in the Trie.`,
        activeLine: 3,
        variables: { word: w, char: ch, prefix },
        visual: {
          kind: 'graph',
          width: 560,
          height: 245,
          ...toGraph(path),
          auxLabel: 'Inserted',
          auxItems: [...inserted],
          auxKind: 'list',
        },
      });
    }
    curr.isEnd = true;
    inserted.push(w);
    steps.push({
      id: id++,
      title: `Mark end-of-word for "${w}"`,
      action: 'found',
      explanation: `Set isEnd = true on node '${curr.ch}' so "${w}" is recognized as a complete word (ring outline).`,
      activeLine: 4,
      variables: { word: w, isEnd: 'true' },
      visual: {
        kind: 'graph',
        width: 560,
        height: 245,
        ...toGraph(path, curr.id),
        auxLabel: 'Inserted',
        auxItems: [...inserted],
        auxKind: 'list',
      },
    });
  }

  // Search "car"
  const query = 'car';
  let cur = root;
  const searchPath = new Set<string>(['root']);
  for (const ch of query) {
    cur = cur.children[ch];
    searchPath.add(cur.id);
    steps.push({
      id: id++,
      title: `Search "${query}" → matched '${ch}'`,
      action: 'visit',
      explanation: `Follow edge '${ch}' in O(1) dictionary lookup.`,
      activeLine: 6,
      variables: { query, char: ch },
      visual: {
        kind: 'graph',
        width: 560,
        height: 245,
        ...toGraph(searchPath),
        auxLabel: 'Searching',
        auxItems: [query],
        auxKind: 'list',
      },
    });
  }

  steps.push({
    id,
    title: `Found "${query}" in O(${query.length}) time!`,
    action: 'done',
    explanation: `Reached end of "${query}" and node.isEnd is true. Lookup depends only on word length, not dictionary size.`,
    activeLine: 7,
    variables: { query, found: 'true' },
    visual: {
      kind: 'graph',
      width: 560,
      height: 245,
      ...toGraph(searchPath, cur.id),
      auxLabel: 'Inserted',
      auxItems: [...inserted],
      auxKind: 'list',
    },
  });

  return steps;
}

export const HEAPS_AND_MERGING_PATTERNS: DsaPatternDefinition[] = [
  {
    id: 'top-k-elements',
    name: "Top 'K' Elements",
    shortName: 'Top K Heap',
    category: 'Heaps & Merging',
    difficulty: 'Intermediate',
    summary: 'Maintain a bounded heap of size K to track the K largest or smallest items without sorting the entire array.',
    whenToUse: [
      'K largest / K smallest / K closest elements',
      'K most frequent elements',
      'Streaming top-K leaderboards',
    ],
    timeComplexity: 'O(n log k)',
    spaceComplexity: 'O(k)',
    pseudocode: [
      'minHeap = []',
      'for num in nums:',
      '  heappush(minHeap, num)',
      '  if len(minHeap) > k:',
      '    heappop(minHeap)',
      'return minHeap',
    ],
    practiceProblems: [
      { title: 'Kth Largest Element in an Array', difficulty: 'Medium', leetcode: 215 },
      { title: 'Top K Frequent Elements', difficulty: 'Medium', leetcode: 347 },
      { title: 'K Closest Points to Origin', difficulty: 'Medium', leetcode: 973 },
    ],
    inputConfig: {
      label: 'Array | k',
      placeholder: '3,10,5,2,8,12,6 | 3',
      defaultValue: '3,10,5,2,8,12,6 | 3',
      hint: 'Comma-separated integers, then | k value.',
    },
    generateSteps: makeTopKSteps,
  },
  {
    id: 'two-heaps',
    name: 'Two Heaps (Median)',
    shortName: 'Two Heaps',
    category: 'Heaps & Merging',
    difficulty: 'Advanced',
    summary: 'Partition a data stream into a lower Max-Heap and an upper Min-Heap so the median is always available at the roots.',
    whenToUse: [
      'Find median from a live data stream',
      'Sliding window median',
      'Balanced partitioning around a moving center',
    ],
    timeComplexity: 'O(log n) insert, O(1) median',
    spaceComplexity: 'O(n)',
    pseudocode: [
      'maxHeap = [], minHeap = []',
      'addNum(num):',
      '  push to maxHeap if num <= maxHeap[0] else minHeap',
      '  rebalance sizes so |max| - |min| ∈ {0, 1}',
      'median(): return maxHeap[0] if |max| > |min|',
      '  else (maxHeap[0] + minHeap[0]) / 2',
    ],
    practiceProblems: [
      { title: 'Find Median from Data Stream', difficulty: 'Hard', leetcode: 295 },
      { title: 'Sliding Window Median', difficulty: 'Hard', leetcode: 480 },
      { title: 'IPO', difficulty: 'Hard', leetcode: 502 },
    ],
    generateSteps: makeTwoHeapsSteps,
  },
  {
    id: 'k-way-merge',
    name: 'K-way Merge',
    shortName: 'K-way Merge',
    category: 'Heaps & Merging',
    difficulty: 'Advanced',
    summary: 'Use a min-heap holding the front element of K sorted sequences to merge them efficiently into one sorted stream.',
    whenToUse: [
      'Merge K sorted linked lists or arrays',
      'Smallest range covering elements from K lists',
      'Kth smallest element in a sorted matrix',
    ],
    timeComplexity: 'O(N log K)',
    spaceComplexity: 'O(K)',
    pseudocode: [
      'heap = [(list[0], i, 0) for i, list in lists]',
      'while heap not empty:',
      '  val, listIdx, idx = heappop(heap)',
      '  output.append(val)',
      '  if idx + 1 < len(lists[listIdx]): heappush(next)',
      'return output',
    ],
    practiceProblems: [
      { title: 'Merge k Sorted Lists', difficulty: 'Hard', leetcode: 23 },
      { title: 'Kth Smallest Element in a Sorted Matrix', difficulty: 'Medium', leetcode: 378 },
      { title: 'Find K Pairs with Smallest Sums', difficulty: 'Medium', leetcode: 373 },
    ],
    generateSteps: makeKWayMergeSteps,
  },
  {
    id: 'prefix-trie',
    name: 'Prefix Search (Trie)',
    shortName: 'Trie Search',
    category: 'Heaps & Merging',
    difficulty: 'Intermediate',
    summary: 'Store strings character-by-character along shared prefix paths for O(L) insertion, exact search, and autocomplete.',
    whenToUse: [
      'Autocomplete or prefix matching (startsWith)',
      'Word search on a 2D board with multiple words',
      'Longest common prefix / dictionary indexing',
    ],
    timeComplexity: 'O(L) per operation',
    spaceComplexity: 'O(total chars)',
    pseudocode: [
      'root = TrieNode()',
      'insert(word):',
      '  for ch in word:',
      '    node = node.children.setdefault(ch, Node())',
      '  node.isEnd = true',
      'search(word):',
      '  walk children for ch in word',
      '  return node.isEnd',
    ],
    practiceProblems: [
      { title: 'Implement Trie (Prefix Tree)', difficulty: 'Medium', leetcode: 208 },
      { title: 'Design Add and Search Words', difficulty: 'Medium', leetcode: 211 },
      { title: 'Word Search II', difficulty: 'Hard', leetcode: 212 },
    ],
    generateSteps: makeTrieSteps,
  },
];
