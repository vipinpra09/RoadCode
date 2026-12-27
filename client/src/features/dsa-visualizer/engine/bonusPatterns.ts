import {
  DsaPatternDefinition,
  MatrixCellVisual,
  NodeTone,
  TreeGraphEdge,
  TreeGraphNode,
  VisualizerStep,
  parseNumberArray,
} from '../types';

function makeDutchNationalFlagSteps(rawInput?: string): VisualizerStep[] {
  const arr = parseNumberArray(rawInput, [2, 0, 2, 1, 1, 0, 2, 1], 1, 10);
  if (arr.some((value) => value < 0 || value > 2)) throw new Error('Enter only 0, 1, or 2.');
  const steps: VisualizerStep[] = [];
  let id = 0;
  let low = 0;
  let mid = 0;
  let high = arr.length - 1;

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], swapArc?: [number, number]) => {
    const tones: Record<number, NodeTone> = {};
    for (let i = 0; i < arr.length; i++) {
      if (i < low) tones[i] = 'found';
      else if (i > high) tones[i] = 'secondary';
      else if (i === mid) tones[i] = 'active';
      else if (i < mid) tones[i] = 'window';
    }
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { low, mid, high, 'nums[mid]': mid <= high ? arr[mid] : '—' },
      visual: {
        kind: 'array',
        strips: [
          {
            label: '0s left (green) · 1s middle (amber) · 2s right (violet)',
            values: [...arr],
            tones,
            swapArc,
            pointers: [
              ...(low < arr.length ? [{ label: 'lo', index: low, tone: 'emerald' as const }] : []),
              ...(mid <= high ? [{ label: 'mid', index: mid, tone: 'blue' as const }] : []),
              ...(high >= 0 ? [{ label: 'hi', index: high, tone: 'violet' as const }] : []),
            ],
            showIndices: true,
          },
        ],
      },
    });
  };

  snap('Initialize 3-way partition pointers', 'Sort 0s, 1s, and 2s in a single O(n) pass using low, mid, and high boundaries.', 0, 'init');

  while (mid <= high) {
    if (arr[mid] === 0) {
      snap(`nums[mid] is 0 → swap(${low}, ${mid})`, `Swap 0 into the left region and advance both low and mid.`, 3, 'swap', low !== mid ? [low, mid] : undefined);
      [arr[low], arr[mid]] = [arr[mid], arr[low]];
      low++;
      mid++;
    } else if (arr[mid] === 1) {
      snap(`nums[mid] is 1 → advance mid`, `1 already belongs in the middle region. Leave it and increment mid.`, 4, 'visit');
      mid++;
    } else {
      snap(`nums[mid] is 2 → swap(${mid}, ${high})`, `Swap 2 into the right region and shrink high. Keep mid unchanged to inspect the incoming value.`, 5, 'swap', mid !== high ? [mid, high] : undefined);
      [arr[mid], arr[high]] = [arr[high], arr[mid]];
      high--;
    }
  }

  snap('3-way partition complete!', `Sorted result: [${arr.join(', ')}] in O(n) time and O(1) space.`, 6, 'done');
  return steps;
}

function makeKadaneSteps(rawInput?: string): VisualizerStep[] {
  const arr = parseNumberArray(rawInput, [-2, 1, -3, 4, -1, 2, 1, -5, 4], 3, 10);
  const steps: VisualizerStep[] = [];
  let id = 0;
  let currSum = arr[0];
  let bestSum = arr[0];
  let currStart = 0;
  let bestStart = 0;
  let bestEnd = 0;

  steps.push({
    id: id++,
    title: 'Initialize currSum and bestSum with nums[0]',
    action: 'init',
    explanation: `At each index decide: extend the current subarray (currSum + nums[i]) or restart fresh at nums[i].`,
    activeLine: 0,
    variables: { i: 0, currSum, bestSum },
    visual: {
      kind: 'array',
      strips: [
        {
          label: 'Input array',
          values: arr,
          tones: { 0: 'active' },
          pointers: [{ label: 'i', index: 0, tone: 'blue' }],
          showIndices: true,
        },
      ],
    },
  });

  for (let i = 1; i < arr.length; i++) {
    const restarted = arr[i] > currSum + arr[i];
    if (restarted) {
      currSum = arr[i];
      currStart = i;
    } else {
      currSum += arr[i];
    }

    const newBest = currSum > bestSum;
    if (newBest) {
      bestSum = currSum;
      bestStart = currStart;
      bestEnd = i;
    }

    const tones: Record<number, NodeTone> = {};
    for (let k = currStart; k <= i; k++) tones[k] = 'window';
    tones[i] = newBest ? 'found' : 'active';

    steps.push({
      id: id++,
      title: restarted
        ? `Restart at index ${i} (${arr[i]})`
        : `Extend subarray to index ${i} (currSum = ${currSum})`,
      action: newBest ? 'found' : 'update',
      explanation: restarted
        ? `Starting fresh at ${arr[i]} beats extending the negative running sum. ${newBest ? `New best = ${bestSum}!` : ''}`
        : `Extended running sum to ${currSum}. ${newBest ? `New best subarray [${bestStart}..${bestEnd}] = ${bestSum}!` : `Best stays ${bestSum}.`}`,
      activeLine: restarted ? 2 : 3,
      variables: { i, currSum, bestSum, bestRange: `[${bestStart}..${bestEnd}]` },
      visual: {
        kind: 'array',
        strips: [
          {
            label: `Active subarray [${currStart}..${i}]`,
            values: arr,
            tones,
            windowRange: [currStart, i],
            pointers: [{ label: 'i', index: i, tone: newBest ? 'emerald' : 'blue' }],
            showIndices: true,
          },
        ],
      },
    });
  }

  const finalTones: Record<number, NodeTone> = {};
  for (let k = bestStart; k <= bestEnd; k++) finalTones[k] = 'found';
  steps.push({
    id,
    title: `Maximum subarray sum is ${bestSum}`,
    action: 'done',
    explanation: `Subarray [${bestStart}..${bestEnd}] gives the maximum sum ${bestSum} in O(n) time.`,
    activeLine: 5,
    variables: { bestSum, bestRange: `[${bestStart}..${bestEnd}]` },
    visual: {
      kind: 'array',
      strips: [
        {
          label: `Optimal subarray [${bestStart}..${bestEnd}] = ${bestSum}`,
          values: arr,
          tones: finalTones,
          windowRange: [bestStart, bestEnd],
          showIndices: true,
        },
      ],
    },
  });

  return steps;
}

function makeBalancedParensSteps(rawInput?: string): VisualizerStep[] {
  const str = (rawInput ?? '{[()]}').trim();
  if (!/^[()[\]{}]{1,12}$/.test(str)) throw new Error('Enter 1 to 12 brackets using only (), [], and {}.');
  const chars = str.split('');
  const match: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const stack: string[] = [];
  const steps: VisualizerStep[] = [];
  let id = 0;

  steps.push({
    id: id++,
    title: `Validate brackets "${str}"`,
    action: 'init',
    explanation: 'Push opening brackets onto a stack. When a closing bracket appears, it must match the top of the stack.',
    activeLine: 0,
    variables: { input: str, stackSize: 0 },
    visual: {
      kind: 'array',
      strips: [{ label: 'Bracket sequence', values: chars, showIndices: true }],
      stack: { title: 'Open bracket stack', items: [] },
    },
  });

  let valid = true;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      stack.push(ch);
      steps.push({
        id: id++,
        title: `Push opening '${ch}'`,
        action: 'push',
        explanation: `'${ch}' is an opening bracket. Push it onto the stack to await its matching closer.`,
        activeLine: 2,
        variables: { i, char: ch, stackSize: stack.length },
        visual: {
          kind: 'array',
          strips: [
            {
              label: 'Bracket sequence',
              values: chars,
              tones: { [i]: 'window' },
              pointers: [{ label: 'i', index: i, tone: 'amber' }],
              showIndices: true,
            },
          ],
          stack: { title: 'Open bracket stack', items: [...stack] },
        },
      });
    } else {
      const top = stack[stack.length - 1];
      if (!top || top !== match[ch]) {
        valid = false;
        steps.push({
          id: id++,
          title: `Mismatch at index ${i}: '${ch}'`,
          action: 'pop',
          explanation: `Expected '${match[ch]}' on top of stack, found ${top ? `'${top}'` : 'empty'}. Sequence is invalid!`,
          activeLine: 4,
          variables: { i, char: ch, top: top ?? 'empty', valid: 'false' },
          visual: {
            kind: 'array',
            strips: [
              {
                label: 'Bracket sequence — mismatch',
                values: chars,
                tones: { [i]: 'discarded' },
                pointers: [{ label: 'err', index: i, tone: 'rose' }],
                showIndices: true,
              },
            ],
            stack: { title: 'Open bracket stack', items: [...stack] },
          },
        });
        break;
      }
      stack.pop();
      steps.push({
        id: id++,
        title: `Matched '${top}${ch}' → pop stack`,
        action: 'found',
        explanation: `Top '${top}' matches closing '${ch}'. Pop '${top}' from the stack.`,
        activeLine: 5,
        variables: { i, char: ch, popped: top, stackSize: stack.length },
        visual: {
          kind: 'array',
          strips: [
            {
              label: 'Bracket sequence',
              values: chars,
              tones: { [i]: 'found' },
              pointers: [{ label: 'i', index: i, tone: 'emerald' }],
              showIndices: true,
            },
          ],
          stack: { title: 'Open bracket stack', items: [...stack] },
        },
      });
    }
  }

  const finalValid = valid && stack.length === 0;
  steps.push({
    id,
    title: finalValid ? 'Valid balanced brackets!' : 'Invalid — unmatched brackets remain',
    action: 'done',
    explanation: finalValid
      ? 'Every opening bracket was properly matched in LIFO order and the stack is empty.'
      : `Stack is ${stack.length ? 'not empty' : 'invalid'} at the end → return false.`,
    activeLine: 6,
    variables: { valid: String(finalValid), remaining: stack.length },
    visual: {
      kind: 'array',
      strips: [
        {
          label: finalValid ? 'Balanced ✓' : 'Not balanced ✗',
          values: chars,
          tones: Object.fromEntries(chars.map((_, idx) => [idx, finalValid ? 'found' : 'discarded'])),
          showIndices: true,
        },
      ],
      stack: { title: 'Open bracket stack', items: [...stack] },
    },
  });

  return steps;
}

function makeMergeSortSteps(): VisualizerStep[] {
  const steps: VisualizerStep[] = [];
  let id = 0;

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], strips: Array<{ label: string; values: number[]; tones?: Record<number, NodeTone> }>) => {
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { stage: title.split(' ')[0] },
      visual: {
        kind: 'array',
        strips: strips.map((s) => ({ ...s, showIndices: false })),
      },
    });
  };

  snap('Start with unsorted array [38, 27, 43, 3, 9, 82]', 'Divide & Conquer splits the array in half recursively until subarrays have size 1, then merges them in sorted order.', 0, 'init', [
    { label: 'Input', values: [38, 27, 43, 3, 9, 82] },
  ]);

  snap('Divide into two halves', 'Split at mid = 3 into left half [38, 27, 43] and right half [3, 9, 82].', 2, 'visit', [
    { label: 'Left half', values: [38, 27, 43], tones: { 0: 'window', 1: 'window', 2: 'window' } },
    { label: 'Right half', values: [3, 9, 82], tones: { 0: 'active', 1: 'active', 2: 'active' } },
  ]);

  snap('Merge left half → [27, 38, 43]', 'Recursively sort [38] and [27, 43] → [27, 38, 43].', 4, 'update', [
    { label: 'Sorted left', values: [27, 38, 43], tones: { 0: 'found', 1: 'found', 2: 'found' } },
    { label: 'Right half', values: [3, 9, 82], tones: { 0: 'active', 1: 'active', 2: 'active' } },
  ]);

  snap('Merge right half → [3, 9, 82]', 'Right half is already sorted after its recursive base cases return.', 4, 'update', [
    { label: 'Sorted left', values: [27, 38, 43], tones: { 0: 'found', 1: 'found', 2: 'found' } },
    { label: 'Sorted right', values: [3, 9, 82], tones: { 0: 'found', 1: 'found', 2: 'found' } },
  ]);

  snap('Merge sorted halves (step 1: pick 3, 9)', 'Compare front elements of both halves and always take the smaller value.', 5, 'compare', [
    { label: 'Left', values: [27, 38, 43], tones: { 0: 'active' } },
    { label: 'Right', values: [3, 9, 82], tones: { 0: 'found', 1: 'found' } },
    { label: 'Output so far', values: [3, 9], tones: { 0: 'found', 1: 'found' } },
  ]);

  snap('Merge complete!', 'Finished array: [3, 9, 27, 38, 43, 82]. Guaranteed O(n log n) time in best, average, and worst cases.', 6, 'done', [
    {
      label: 'Sorted output',
      values: [3, 9, 27, 38, 43, 82],
      tones: { 0: 'found', 1: 'found', 2: 'found', 3: 'found', 4: 'found', 5: 'found' },
    },
  ]);

  return steps;
}

function makeBstLcaSteps(): VisualizerStep[] {
  const nodes: Array<{ id: string; val: number; x: number; y: number; left?: string; right?: string }> = [
    { id: '20', val: 20, x: 260, y: 36, left: '10', right: '30' },
    { id: '10', val: 10, x: 145, y: 112, left: '5', right: '15' },
    { id: '30', val: 30, x: 375, y: 112, left: '25', right: '35' },
    { id: '5', val: 5, x: 85, y: 192 },
    { id: '15', val: 15, x: 205, y: 192 },
    { id: '25', val: 25, x: 315, y: 192 },
    { id: '35', val: 35, x: 435, y: 192 },
  ];
  const edges: TreeGraphEdge[] = [
    { from: '20', to: '10' },
    { from: '20', to: '30' },
    { from: '10', to: '5' },
    { from: '10', to: '15' },
    { from: '30', to: '25' },
    { from: '30', to: '35' },
  ];

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const p = 5;
  const q = 15;
  const steps: VisualizerStep[] = [];
  let id = 0;

  const render = (currId: string, visited: string[], foundId?: string): TreeGraphNode[] =>
    nodes.map((n) => ({
      id: n.id,
      label: String(n.val),
      x: n.x,
      y: n.y,
      tone:
        n.id === foundId
          ? 'found'
          : n.id === currId
            ? 'active'
            : n.val === p || n.val === q
              ? 'window'
              : visited.includes(n.id)
                ? 'secondary'
                : 'default',
    }));

  steps.push({
    id: id++,
    title: `Find LCA of ${p} and ${q} in BST`,
    action: 'init',
    explanation: 'Use the BST ordering property: if both targets are smaller than curr, go left; if both are larger, go right; otherwise curr is the split point (LCA).',
    activeLine: 0,
    variables: { p, q, curr: 20 },
    visual: {
      kind: 'graph',
      width: 520,
      height: 230,
      nodes: render('20', []),
      edges,
      auxLabel: 'Targets',
      auxItems: [String(p), String(q)],
      auxKind: 'list',
    },
  });

  let curr = byId.get('20')!;
  const visited: string[] = [];
  while (curr) {
    visited.push(curr.id);
    if (p < curr.val && q < curr.val) {
      steps.push({
        id: id++,
        title: `Both ${p} & ${q} < ${curr.val} → go left`,
        action: 'compare',
        explanation: `Both targets lie in the left subtree of ${curr.val}. Move to node ${curr.left}.`,
        activeLine: 2,
        variables: { curr: curr.val, p, q, direction: 'left' },
        visual: {
          kind: 'graph',
          width: 520,
          height: 230,
          nodes: render(curr.id, visited),
          edges,
          auxLabel: 'Targets',
          auxItems: [String(p), String(q)],
          auxKind: 'list',
        },
      });
      curr = byId.get(curr.left!)!;
    } else if (p > curr.val && q > curr.val) {
      curr = byId.get(curr.right!)!;
    } else {
      steps.push({
        id,
        title: `Split point found! LCA(${p}, ${q}) = ${curr.val}`,
        action: 'found',
        explanation: `${p} <= ${curr.val} <= ${q}, so paths to ${p} and ${q} diverge at node ${curr.val}. Done in O(h) time!`,
        activeLine: 4,
        variables: { lca: curr.val, p, q },
        visual: {
          kind: 'graph',
          width: 520,
          height: 230,
          nodes: render(curr.id, visited, curr.id),
          edges,
          auxLabel: 'LCA Result',
          auxItems: [String(curr.val)],
          auxKind: 'list',
        },
      });
      break;
    }
  }

  return steps;
}

function makeLcsSteps(): VisualizerStep[] {
  const s1 = 'ABCDE';
  const s2 = 'ACE';
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  const steps: VisualizerStep[] = [];
  let id = 0;

  const snap = (title: string, explanation: string, activeLine: number, action: VisualizerStep['action'], active?: [number, number], dep?: [number, number]) => {
    const cells: MatrixCellVisual[][] = dp.map((row, i) =>
      row.map((val, j) => {
        let tone: NodeTone = i === 0 || j === 0 ? 'discarded' : val > 0 ? 'found' : 'default';
        if (dep && dep[0] === i && dep[1] === j) tone = 'window';
        if (active && active[0] === i && active[1] === j) tone = 'active';
        return { value: val, tone };
      }),
    );
    steps.push({
      id: id++,
      title,
      action,
      explanation,
      activeLine,
      variables: { s1, s2, lcs: dp[m][n] },
      visual: {
        kind: 'matrix',
        rows: m + 1,
        cols: n + 1,
        cells,
        cornerHeader: 's1 \\ s2',
        rowHeaders: ['""', ...s1.split('')],
        colHeaders: ['""', ...s2.split('')],
        summaryBadges: [{ label: 'LCS length', value: String(dp[m][n]), tone: 'found' }],
      },
    });
  };

  snap(`Build 2D DP table for "${s1}" & "${s2}"`, 'When chars match, take diagonal + 1. Otherwise take max(top, left).', 0, 'init');

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
        snap(`Match '${s1[i - 1]}' → dp[${i}][${j}] = ${dp[i][j]}`, `s1[${i - 1}] == s2[${j - 1}] ('${s1[i - 1]}'). Extend diagonal dp[${i - 1}][${j - 1}] + 1.`, 3, 'found', [i, j], [i - 1, j - 1]);
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
        snap(`Mismatch '${s1[i - 1]}' vs '${s2[j - 1]}' → ${dp[i][j]}`, `Copy max(dp[${i - 1}][${j}] = ${dp[i - 1][j]}, dp[${i}][${j - 1}] = ${dp[i][j - 1]}).`, 4, 'compare', [i, j], dp[i - 1][j] >= dp[i][j - 1] ? [i - 1, j] : [i, j - 1]);
      }
    }
  }

  snap(`LCS("${s1}", "${s2}") = ${dp[m][n]} ("ACE")`, 'Bottom-right cell holds the final longest common subsequence length.', 5, 'done', [m, n]);
  return steps;
}

export const BONUS_PATTERNS: DsaPatternDefinition[] = [
  {
    id: 'dutch-national-flag',
    name: 'Dutch National Flag',
    shortName: '3-Way Partition',
    category: 'Arrays & Windows',
    difficulty: 'Intermediate',
    summary: 'Partition an array of 0s, 1s, and 2s in a single pass using three boundaries (low, mid, high).',
    whenToUse: [
      'Sort Colors (0, 1, 2) in one pass',
      'Three-way quicksort partitioning with duplicates',
      'Grouping elements into low / mid / high buckets in-place',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'low = 0, mid = 0, high = n - 1',
      'while mid <= high:',
      '  if nums[mid] == 0:',
      '    swap(nums[low], nums[mid]); low++; mid++',
      '  elif nums[mid] == 1: mid++',
      '  else: swap(nums[mid], nums[high]); high--',
      'return nums',
    ],
    practiceProblems: [
      { title: 'Sort Colors', difficulty: 'Medium', leetcode: 75 },
      { title: 'Wiggle Sort II', difficulty: 'Medium', leetcode: 324 },
    ],
    inputConfig: {
      label: 'Values (0,1,2)',
      placeholder: '2,0,2,1,1,0,2,1',
      defaultValue: '2,0,2,1,1,0,2,1',
      hint: 'Enter 0s, 1s, and 2s separated by commas.',
    },
    generateSteps: makeDutchNationalFlagSteps,
  },
  {
    id: 'kadanes-algorithm',
    name: "Kadane's Algorithm",
    shortName: "Kadane's Max Sum",
    category: 'Search & Intervals',
    difficulty: 'Beginner',
    summary: 'Track the best subarray ending at each index to find the maximum contiguous sum in one linear pass.',
    whenToUse: [
      'Maximum subarray sum (with negative numbers)',
      'Best time to buy and sell stock (difference array)',
      'Maximum circular subarray sum',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'currSum = bestSum = nums[0]',
      'for i from 1 to n - 1:',
      '  currSum = max(nums[i], currSum + nums[i])',
      '  bestSum = max(bestSum, currSum)',
      'return bestSum',
      '',
    ],
    practiceProblems: [
      { title: 'Maximum Subarray', difficulty: 'Medium', leetcode: 53 },
      { title: 'Maximum Product Subarray', difficulty: 'Medium', leetcode: 152 },
    ],
    inputConfig: {
      label: 'Array values',
      placeholder: '-2,1,-3,4,-1,2,1,-5,4',
      defaultValue: '-2,1,-3,4,-1,2,1,-5,4',
      hint: 'Supports negative integers.',
    },
    generateSteps: makeKadaneSteps,
  },
  {
    id: 'balanced-parentheses',
    name: 'Balanced Parentheses (Stack)',
    shortName: 'Valid Brackets',
    category: 'Linked Lists & Stacks',
    difficulty: 'Beginner',
    summary: 'Match nested delimiters in LIFO order using a stack to validate expressions in O(n) time.',
    whenToUse: [
      'Valid parentheses / bracket matching',
      'Simplify Unix file paths',
      'Evaluating postfix or nested expressions',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    pseudocode: [
      'stack = []',
      'for ch in s:',
      '  if ch in "([{": stack.push(ch)',
      '  else:',
      '    if not stack or stack.top != match[ch]: return false',
      '    stack.pop()',
      'return stack is empty',
    ],
    practiceProblems: [
      { title: 'Valid Parentheses', difficulty: 'Easy', leetcode: 20 },
      { title: 'Min Stack', difficulty: 'Medium', leetcode: 155 },
    ],
    inputConfig: {
      label: 'Brackets',
      placeholder: '{[()]}',
      defaultValue: '{[()]}',
      hint: 'Use (), [], {} characters (up to 12).',
    },
    generateSteps: makeBalancedParensSteps,
  },
  {
    id: 'merge-sort',
    name: 'Merge Sort (Divide & Conquer)',
    shortName: 'Merge Sort',
    category: 'Heaps & Merging',
    difficulty: 'Intermediate',
    summary: 'Recursively divide an array in half, sort each subproblem, and merge sorted halves in guaranteed O(n log n).',
    whenToUse: [
      'Guaranteed O(n log n) stable sorting',
      'Sorting linked lists efficiently',
      'Counting inversions in an array',
    ],
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
    pseudocode: [
      'function mergeSort(arr):',
      '  if len(arr) <= 1: return arr',
      '  left, right = split(arr)',
      '  left = mergeSort(left); right = mergeSort(right)',
      '  return merge(left, right)',
      'merge compares front elements in O(n)',
      'return sorted',
    ],
    practiceProblems: [
      { title: 'Sort an Array', difficulty: 'Medium', leetcode: 912 },
      { title: 'Sort List', difficulty: 'Medium', leetcode: 148 },
    ],
    generateSteps: makeMergeSortSteps,
  },
  {
    id: 'lowest-common-ancestor',
    name: 'Lowest Common Ancestor (BST)',
    shortName: 'BST LCA',
    category: 'Trees & Grids',
    difficulty: 'Intermediate',
    summary: 'Exploit the BST invariant to walk directly from the root to the split point between two target nodes in O(h).',
    whenToUse: [
      'Finding shared ancestors in trees or BSTs',
      'Shortest path between two tree nodes',
      'Validating subtree membership efficiently',
    ],
    timeComplexity: 'O(h)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'curr = root',
      'while curr:',
      '  if p < curr and q < curr: curr = curr.left',
      '  elif p > curr and q > curr: curr = curr.right',
      '  else: return curr',
    ],
    practiceProblems: [
      { title: 'LCA of a Binary Search Tree', difficulty: 'Medium', leetcode: 235 },
      { title: 'LCA of a Binary Tree', difficulty: 'Medium', leetcode: 236 },
    ],
    generateSteps: makeBstLcaSteps,
  },
  {
    id: 'longest-common-subsequence',
    name: 'Longest Common Subsequence (DP)',
    shortName: 'LCS 2D DP',
    category: 'Advanced Graphs & DP',
    difficulty: 'Advanced',
    summary: 'Compare two strings prefix-by-prefix in a 2D DP table to find the longest shared subsequence.',
    whenToUse: [
      'String similarity, diff tools, and edit distance',
      'Longest palindromic subsequence',
      'Shortest common supersequence',
    ],
    timeComplexity: 'O(m × n)',
    spaceComplexity: 'O(m × n)',
    pseudocode: [
      'dp = zeros(m + 1, n + 1)',
      'for i in 1..m, j in 1..n:',
      '  if s1[i-1] == s2[j-1]:',
      '    dp[i][j] = dp[i-1][j-1] + 1',
      '  else: dp[i][j] = max(dp[i-1][j], dp[i][j-1])',
      'return dp[m][n]',
    ],
    practiceProblems: [
      { title: 'Longest Common Subsequence', difficulty: 'Medium', leetcode: 1143 },
      { title: 'Edit Distance', difficulty: 'Medium', leetcode: 72 },
    ],
    generateSteps: makeLcsSteps,
  },
];
