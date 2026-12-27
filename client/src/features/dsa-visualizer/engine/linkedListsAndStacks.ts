import {
  DsaPatternDefinition,
  ListNodeData,
  NodeTone,
  TreeGraphEdge,
  TreeGraphNode,
  VisualizerStep,
  parseNumberArray,
} from '../types';

function makeFastSlowSteps(): VisualizerStep[] {
  const vals = [1, 2, 3, 4, 5, 6];
  const cycleTarget = 2; // node index 2 (value 3)
  const nextIdx = (i: number) => (i === vals.length - 1 ? cycleTarget : i + 1);

  const buildNodes = (slow: number, fast: number, met = false): ListNodeData[] =>
    vals.map((val, i) => {
      const pointers: string[] = [];
      if (i === slow) pointers.push('slow');
      if (i === fast) pointers.push('fast');
      let tone: NodeTone = 'default';
      if (met && i === slow) tone = 'found';
      else if (i === slow && i === fast) tone = 'window';
      else if (i === slow) tone = 'active';
      else if (i === fast) tone = 'window';
      return {
        id: i,
        val,
        tone,
        pointers,
        next: nextIdx(i),
        isCycle: i === vals.length - 1,
      };
    });

  const steps: VisualizerStep[] = [];
  let id = 0;
  let slow = 0;
  let fast = 0;

  steps.push({
    id: id++,
    title: "Floyd's cycle detection — start at head",
    action: 'init',
    explanation: 'Node 6 loops back to node 3. Advance slow by 1 step and fast by 2 steps each iteration. If a cycle exists, they must meet.',
    activeLine: 0,
    variables: { slow: `node ${vals[slow]}`, fast: `node ${vals[fast]}`, step: 0 },
    visual: {
      kind: 'linked-list',
      nodes: buildNodes(slow, fast),
      cycleTargetId: cycleTarget,
      note: 'Tail (6) points back to node 3',
    },
  });

  for (let step = 1; step <= 10; step++) {
    slow = nextIdx(slow);
    fast = nextIdx(nextIdx(fast));
    if (slow === fast) {
      steps.push({
        id,
        title: `Cycle detected! Both met at node ${vals[slow]}`,
        action: 'found',
        explanation: `After ${step} iterations, slow and fast both landed on node ${vals[slow]}. Return true — a cycle exists!`,
        activeLine: 4,
        variables: { slow: `node ${vals[slow]}`, fast: `node ${vals[fast]}`, step, hasCycle: 'true' },
        visual: {
          kind: 'linked-list',
          nodes: buildNodes(slow, fast, true),
          cycleTargetId: cycleTarget,
          note: `Collision at node ${vals[slow]} proves cycle`,
        },
      });
      break;
    }

    steps.push({
      id: id++,
      title: `Step ${step}: slow → ${vals[slow]}, fast → ${vals[fast]}`,
      action: 'visit',
      explanation: `slow moves 1 hop to node ${vals[slow]}; fast moves 2 hops to node ${vals[fast]}. Not equal yet, keep racing.`,
      activeLine: 2,
      variables: { slow: `node ${vals[slow]}`, fast: `node ${vals[fast]}`, step },
      visual: {
        kind: 'linked-list',
        nodes: buildNodes(slow, fast),
        cycleTargetId: cycleTarget,
        note: 'fast closes the gap by 1 node per step inside the cycle',
      },
    });
  }

  return steps;
}

function makeListReversalSteps(): VisualizerStep[] {
  const vals = [1, 2, 3, 4, 5];
  const links: Array<number | null> = [1, 2, 3, 4, null];
  const reversed: boolean[] = [false, false, false, false, false];
  const steps: VisualizerStep[] = [];
  let id = 0;

  const buildNodes = (prev: number | null, curr: number | null, next: number | null): ListNodeData[] =>
    vals.map((val, i) => {
      const pointers: string[] = [];
      if (i === prev) pointers.push('prev');
      if (i === curr) pointers.push('curr');
      if (i === next) pointers.push('next');
      let tone: NodeTone = reversed[i] ? 'found' : 'default';
      if (i === curr) tone = 'active';
      else if (i === next) tone = 'window';
      else if (i === prev) tone = 'found';
      return {
        id: i,
        val,
        tone,
        pointers,
        next: links[i],
        isReversed: reversed[i],
      };
    });

  let prev: number | null = null;
  let curr: number | null = 0;

  steps.push({
    id: id++,
    title: 'Initialize prev = null, curr = head',
    action: 'init',
    explanation: 'Flip each node’s next pointer in-place using three pointers (prev, curr, next) without allocating new nodes.',
    activeLine: 0,
    variables: { prev: 'null', curr: 'node 1', next: '—' },
    visual: {
      kind: 'linked-list',
      nodes: buildNodes(prev, curr, null),
      note: 'Original list: 1 → 2 → 3 → 4 → 5 → null',
    },
  });

  while (curr !== null) {
    const next: number | null = links[curr];
    steps.push({
      id: id++,
      title: `Save next (${next !== null ? vals[next] : 'null'}) and flip node ${vals[curr]}`,
      action: 'update',
      explanation: `Store next = ${next !== null ? `node ${vals[next]}` : 'null'}, then set node ${vals[curr]}.next = ${prev !== null ? `node ${vals[prev]}` : 'null'}.`,
      activeLine: 3,
      variables: {
        prev: prev !== null ? `node ${vals[prev]}` : 'null',
        curr: `node ${vals[curr]}`,
        next: next !== null ? `node ${vals[next]}` : 'null',
      },
      visual: {
        kind: 'linked-list',
        nodes: buildNodes(prev, curr, next),
        note: `Flipping ${vals[curr]}.next → ${prev !== null ? vals[prev] : 'null'}`,
      },
    });

    links[curr] = prev;
    reversed[curr] = true;
    prev = curr;
    curr = next;
  }

  steps.push({
    id,
    title: 'Reversal complete — return prev (node 5)',
    action: 'done',
    explanation: 'curr reached null, so prev points to the new head: 5 → 4 → 3 → 2 → 1 → null.',
    activeLine: 6,
    variables: { newHead: 'node 5', curr: 'null' },
    visual: {
      kind: 'linked-list',
      nodes: buildNodes(prev, null, null),
      note: 'Reversed list: 5 → 4 → 3 → 2 → 1 → null',
    },
  });

  return steps;
}

function makeMonotonicStackSteps(rawInput?: string): VisualizerStep[] {
  const arr = parseNumberArray(rawInput, [2, 1, 5, 6, 2, 3], 3, 9);
  const res: (number | string)[] = new Array(arr.length).fill(-1);
  const stack: number[] = [];
  const steps: VisualizerStep[] = [];
  let id = 0;

  steps.push({
    id: id++,
    title: 'Next Greater Element using monotonic stack',
    action: 'init',
    explanation: 'Keep indices of unresolved elements in a decreasing stack. When a larger value arrives, pop smaller tops and record it as their Next Greater Element.',
    activeLine: 0,
    variables: { n: arr.length, stack: '[]' },
    visual: {
      kind: 'array',
      strips: [
        { label: 'Input array (nums)', values: arr, showIndices: true },
        { label: 'Next Greater Result', values: [...res], showIndices: true },
      ],
      stack: { title: 'Monotonic stack (idx:val)', items: [] },
    },
  });

  for (let i = 0; i < arr.length; i++) {
    while (stack.length > 0 && arr[i] > arr[stack[stack.length - 1]]) {
      const topIdx = stack.pop()!;
      res[topIdx] = arr[i];
      steps.push({
        id: id++,
        title: `Pop index ${topIdx} (${arr[topIdx]}) → NGE is ${arr[i]}`,
        action: 'pop',
        explanation: `nums[${i}] (${arr[i]}) > nums[${topIdx}] (${arr[topIdx]}). Pop ${topIdx} and set result[${topIdx}] = ${arr[i]}.`,
        activeLine: 4,
        variables: { i, 'nums[i]': arr[i], popped: topIdx, 'result[popped]': arr[i] },
        visual: {
          kind: 'array',
          strips: [
            {
              label: 'Input array (nums)',
              values: arr,
              tones: { [i]: 'active', [topIdx]: 'found' },
              pointers: [{ label: 'i', index: i, tone: 'blue' }],
              showIndices: true,
            },
            {
              label: 'Next Greater Result',
              values: [...res],
              tones: { [topIdx]: 'found' },
              showIndices: true,
            },
          ],
          stack: {
            title: 'Monotonic stack (idx:val)',
            items: stack.map((idx) => `${idx}:${arr[idx]}`),
          },
        },
      });
    }

    stack.push(i);
    steps.push({
      id: id++,
      title: `Push index ${i} (${arr[i]}) onto stack`,
      action: 'push',
      explanation: `Stack remains strictly decreasing by value. Wait for a future element greater than ${arr[i]}.`,
      activeLine: 5,
      variables: { i, 'nums[i]': arr[i], stackSize: stack.length },
      visual: {
        kind: 'array',
        strips: [
          {
            label: 'Input array (nums)',
            values: arr,
            tones: { [i]: 'window' },
            pointers: [{ label: 'i', index: i, tone: 'amber' }],
            showIndices: true,
          },
          { label: 'Next Greater Result', values: [...res], showIndices: true },
        ],
        stack: {
          title: 'Monotonic stack (idx:val)',
          items: stack.map((idx) => `${idx}:${arr[idx]}`),
          tones: stack.map((_, sIdx) => (sIdx === stack.length - 1 ? 'window' : 'default')),
        },
      },
    });
  }

  steps.push({
    id,
    title: 'Done! Remaining stack items have NGE = -1',
    action: 'done',
    explanation: `Final Next Greater Elements: [${res.join(', ')}]. Every index was pushed and popped at most once → O(n) total.`,
    activeLine: 6,
    variables: { result: `[${res.join(', ')}]` },
    visual: {
      kind: 'array',
      strips: [
        { label: 'Input array (nums)', values: arr, showIndices: true },
        {
          label: 'Next Greater Result',
          values: [...res],
          tones: Object.fromEntries(res.map((v, idx) => [idx, v === -1 ? 'discarded' : 'found'])),
          showIndices: true,
        },
      ],
      stack: {
        title: 'Remaining (no greater right)',
        items: stack.map((idx) => `${idx}:${arr[idx]}`),
      },
    },
  });

  return steps;
}

function makeBacktrackingSteps(): VisualizerStep[] {
  const nums = [1, 2, 3];
  const steps: VisualizerStep[] = [];
  let id = 0;

  const nodes: TreeGraphNode[] = [];
  const edges: TreeGraphEdge[] = [];
  const createdIds = new Set<string>();
  const subsets: string[] = [];

  const getCoord = (depth: number, pathMask: number): { x: number; y: number } => {
    const y = 34 + depth * 64;
    const slots = Math.pow(2, depth);
    const x = ((pathMask + 0.5) / slots) * 560 + 20;
    return { x, y };
  };

  const dfs = (index: number, path: number[], mask: number, parentId: string | null) => {
    const nodeId = `d${index}-m${mask}`;
    const label = `[${path.join(',')}]`;
    const { x, y } = getCoord(index, mask);

    if (!createdIds.has(nodeId)) {
      createdIds.add(nodeId);
      nodes.push({ id: nodeId, label, x, y, tone: 'active' });
      if (parentId) {
        edges.push({
          from: parentId,
          to: nodeId,
          label: mask % 2 === 1 ? `+${nums[index - 1]}` : 'skip',
          tone: 'active',
        });
      }
    }

    if (index === nums.length) {
      subsets.push(label);
      steps.push({
        id: id++,
        title: `Leaf reached → record subset ${label}`,
        action: 'found',
        explanation: `Decided include/skip for all ${nums.length} elements. Collect ${label} into results (total ${subsets.length}).`,
        activeLine: 2,
        variables: { index, path: label, collected: subsets.length },
        visual: {
          kind: 'graph',
          width: 600,
          height: 270,
          nodes: nodes.map((n) => ({
            ...n,
            tone: n.id === nodeId ? 'found' : n.tone === 'active' ? 'window' : n.tone,
          })),
          edges: edges.map((e) => ({ ...e, tone: e.to === nodeId ? 'found' : 'default' })),
          auxLabel: 'Current path',
          auxItems: path.length ? path.map(String) : ['∅'],
          auxKind: 'stack',
          secondaryLabel: `Collected (${subsets.length}/8)`,
          secondaryItems: [...subsets],
        },
      });
      return;
    }

    steps.push({
      id: id++,
      title: `Branch on element ${nums[index]} (index ${index})`,
      action: 'visit',
      explanation: `At path ${label}, explore both choices for ${nums[index]}: include it (right branch) or skip it (left branch).`,
      activeLine: 4,
      variables: { index, value: nums[index], path: label },
      visual: {
        kind: 'graph',
        width: 600,
        height: 270,
        nodes: nodes.map((n) => ({ ...n, tone: n.id === nodeId ? 'active' : 'default' })),
        edges: edges.map((e) => ({ ...e, tone: 'default' })),
        auxLabel: 'Current path',
        auxItems: path.length ? path.map(String) : ['∅'],
        auxKind: 'stack',
        secondaryLabel: `Collected (${subsets.length}/8)`,
        secondaryItems: [...subsets],
      },
    });

    // Skip
    dfs(index + 1, path, mask * 2, nodeId);
    // Include
    dfs(index + 1, [...path, nums[index]], mask * 2 + 1, nodeId);
  };

  dfs(0, [], 0, null);

  steps.push({
    id: id++,
    title: 'All 2³ = 8 subsets generated',
    action: 'done',
    explanation: 'Backtracking explored every choose / explore / unchoose branch in the decision tree.',
    activeLine: 6,
    variables: { totalSubsets: subsets.length },
    visual: {
      kind: 'graph',
      width: 600,
      height: 270,
      nodes: nodes.map((n) => ({
        ...n,
        tone: n.id.startsWith('d3-') ? 'found' : 'default',
      })),
      edges: edges.map((e) => ({ ...e, tone: 'default' })),
      auxLabel: 'Result',
      auxItems: ['8 subsets'],
      auxKind: 'list',
      secondaryLabel: 'All Subsets',
      secondaryItems: [...subsets],
    },
  });

  return steps;
}

export const LINKED_LISTS_AND_STACKS_PATTERNS: DsaPatternDefinition[] = [
  {
    id: 'fast-slow-pointers',
    name: 'Fast & Slow Pointers',
    shortName: 'Fast & Slow',
    category: 'Linked Lists & Stacks',
    difficulty: 'Intermediate',
    summary: 'Move two pointers at 1x and 2x speeds (Tortoise & Hare) to detect cycles or find midpoints in O(1) space.',
    whenToUse: [
      'Detecting cycles in linked lists or implicit sequences',
      'Finding the middle node of a linked list in one pass',
      'Happy Number / duplicate number in [1..n]',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'slow = head, fast = head',
      'while fast and fast.next:',
      '  slow = slow.next',
      '  fast = fast.next.next',
      '  if slow == fast: return true',
      'return false',
    ],
    practiceProblems: [
      { title: 'Linked List Cycle', difficulty: 'Easy', leetcode: 141 },
      { title: 'Linked List Cycle II', difficulty: 'Medium', leetcode: 142 },
      { title: 'Middle of the Linked List', difficulty: 'Easy', leetcode: 876 },
    ],
    generateSteps: makeFastSlowSteps,
  },
  {
    id: 'in-place-reversal',
    name: 'In-place List Reversal',
    shortName: 'List Reversal',
    category: 'Linked Lists & Stacks',
    difficulty: 'Beginner',
    summary: 'Rewire linked list next pointers iteratively with prev, curr, and next in O(1) extra memory.',
    whenToUse: [
      'Reversing an entire list or a sublist [left..right]',
      'Reversing nodes in K-group',
      'Palindrome linked list check',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'prev = null, curr = head',
      'while curr != null:',
      '  next = curr.next',
      '  curr.next = prev',
      '  prev = curr',
      '  curr = next',
      'return prev',
    ],
    practiceProblems: [
      { title: 'Reverse Linked List', difficulty: 'Easy', leetcode: 206 },
      { title: 'Reverse Linked List II', difficulty: 'Medium', leetcode: 92 },
      { title: 'Reverse Nodes in k-Group', difficulty: 'Hard', leetcode: 25 },
    ],
    generateSteps: makeListReversalSteps,
  },
  {
    id: 'monotonic-stack',
    name: 'Monotonic Stack',
    shortName: 'Monotonic Stack',
    category: 'Linked Lists & Stacks',
    difficulty: 'Intermediate',
    summary: 'Maintain a strictly increasing or decreasing stack to resolve "next greater/smaller element" queries in amortized O(n).',
    whenToUse: [
      'Next greater or next smaller element',
      'Daily temperatures / stock span',
      'Largest rectangle in histogram',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    pseudocode: [
      'stack = [], res = [-1] * n',
      'for i from 0 to n - 1:',
      '  while stack and nums[i] > nums[stack[-1]]:',
      '    idx = stack.pop()',
      '    res[idx] = nums[i]',
      '  stack.push(i)',
      'return res',
    ],
    practiceProblems: [
      { title: 'Daily Temperatures', difficulty: 'Medium', leetcode: 739 },
      { title: 'Next Greater Element I', difficulty: 'Easy', leetcode: 496 },
      { title: 'Largest Rectangle in Histogram', difficulty: 'Hard', leetcode: 84 },
    ],
    inputConfig: {
      label: 'Array values',
      placeholder: '2,1,5,6,2,3',
      defaultValue: '2,1,5,6,2,3',
      hint: 'Comma-separated integers (3–9 items).',
    },
    generateSteps: makeMonotonicStackSteps,
  },
  {
    id: 'backtracking',
    name: 'Backtracking (Subsets)',
    shortName: 'Backtracking',
    category: 'Linked Lists & Stacks',
    difficulty: 'Intermediate',
    summary: 'Build candidates incrementally along a decision tree and undo (backtrack) each choice after exploring its subtree.',
    whenToUse: [
      'Generating all subsets, permutations, or combinations',
      'Constraint satisfaction (N-Queens, Sudoku, Word Search)',
      'Path finding with pruning',
    ],
    timeComplexity: 'O(n · 2ⁿ)',
    spaceComplexity: 'O(n)',
    pseudocode: [
      'function dfs(i, path):',
      '  if i == n:',
      '    results.append(copy(path)); return',
      '  dfs(i + 1, path)          // skip nums[i]',
      '  path.append(nums[i])      // choose',
      '  dfs(i + 1, path); path.pop() // unchoose',
      'return results',
    ],
    practiceProblems: [
      { title: 'Subsets', difficulty: 'Medium', leetcode: 78 },
      { title: 'Permutations', difficulty: 'Medium', leetcode: 46 },
      { title: 'Combination Sum', difficulty: 'Medium', leetcode: 39 },
    ],
    generateSteps: makeBacktrackingSteps,
  },
];
