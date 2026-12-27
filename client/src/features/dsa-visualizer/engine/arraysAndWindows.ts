import {
  DsaPatternDefinition,
  NodeTone,
  VisualizerStep,
  parseNumberArray,
  parsePatternInteger,
  splitPatternInput,
} from '../types';

function makePrefixSumSteps(rawInput?: string): VisualizerStep[] {
  const [arrayInput, parameter] = splitPatternInput(rawInput);
  const arr = parseNumberArray(arrayInput, [3, 1, 4, 1, 5, 9, 2], 3, 10);
  const range = parameter === undefined ? ['2', '5'] : parameter.split(',');
  if (range.length !== 2 || range.some((value) => !/^\s*\d+\s*$/.test(value))) {
    throw new Error('Enter two whole-number indices separated by a comma.');
  }
  const [L, R] = range.map(Number);
  if (L > R || R >= arr.length) {
    throw new Error(`Use an ordered range between 0 and ${arr.length - 1}.`);
  }

  const prefix: (number | string)[] = new Array(arr.length + 1).fill('');
  prefix[0] = 0;
  const steps: VisualizerStep[] = [];
  let id = 0;

  steps.push({
    id: id++,
    title: 'Initialize prefix array',
    action: 'init',
    explanation: `Create prefix array of size n + 1 (${arr.length + 1}) with prefix[0] = 0 so any range sum [L..R] can be answered in O(1).`,
    activeLine: 0,
    variables: { n: arr.length, L, R, 'prefix[0]': 0 },
    visual: {
      kind: 'array',
      strips: [
        { label: 'Input array (nums)', values: arr, showIndices: true },
        { label: 'Prefix sums (prefix)', values: [...prefix], tones: { 0: 'found' }, showIndices: true },
      ],
    },
  });

  for (let i = 0; i < arr.length; i++) {
    const prev = prefix[i] as number;
    const nextVal = prev + arr[i];
    prefix[i + 1] = nextVal;
    steps.push({
      id: id++,
      title: `Compute prefix[${i + 1}]`,
      action: 'update',
      explanation: `prefix[${i + 1}] = prefix[${i}] (${prev}) + nums[${i}] (${arr[i]}) = ${nextVal}.`,
      activeLine: 2,
      variables: { i, 'nums[i]': arr[i], 'prefix[i]': prev, 'prefix[i+1]': nextVal },
      visual: {
        kind: 'array',
        strips: [
          {
            label: 'Input array (nums)',
            values: arr,
            tones: { [i]: 'active' },
            pointers: [{ label: 'i', index: i, tone: 'blue' }],
            showIndices: true,
          },
          {
            label: 'Prefix sums (prefix)',
            values: [...prefix],
            tones: { [i]: 'window', [i + 1]: 'found' },
            showIndices: true,
          },
        ],
      },
    });
  }

  const ans = (prefix[R + 1] as number) - (prefix[L] as number);
  const rangeTones: Record<number, NodeTone> = {};
  for (let k = L; k <= R; k++) rangeTones[k] = 'found';

  steps.push({
    id,
    title: `Answer range query [${L}, ${R}] in O(1)`,
    action: 'found',
    explanation: `sum(${L}..${R}) = prefix[${R + 1}] (${prefix[R + 1]}) − prefix[${L}] (${prefix[L]}) = ${ans}.`,
    activeLine: 4,
    variables: { L, R, 'prefix[R+1]': prefix[R + 1], 'prefix[L]': prefix[L], answer: ans },
    visual: {
      kind: 'array',
      strips: [
        {
          label: `Input array — range [${L}..${R}] highlighted`,
          values: arr,
          tones: rangeTones,
          windowRange: [L, R],
          showIndices: true,
        },
        {
          label: 'Prefix sums (subtract two cells)',
          values: [...prefix],
          tones: { [L]: 'discarded', [R + 1]: 'found' },
          pointers: [
            { label: 'L', index: L, tone: 'rose' },
            { label: 'R+1', index: R + 1, tone: 'emerald' },
          ],
          showIndices: true,
        },
      ],
    },
  });

  return steps;
}

function makeTwoPointersSteps(rawInput?: string): VisualizerStep[] {
  const [arrayInput, parameter] = splitPatternInput(rawInput);
  const arr = parseNumberArray(arrayInput, [1, 3, 4, 6, 8, 11, 14], 3, 10);
  if (arr.some((value, index) => index > 0 && value < arr[index - 1])) {
    throw new Error('Two Pointers requires a sorted array in ascending order.');
  }
  const target = parsePatternInteger(parameter, 14);

  const steps: VisualizerStep[] = [];
  let id = 0;
  let left = 0;
  let right = arr.length - 1;

  steps.push({
    id: id++,
    title: 'Place pointers at both ends',
    action: 'init',
    explanation: `Array is sorted. Place L at index 0 (${arr[0]}) and R at index ${right} (${arr[right]}). Target sum = ${target}.`,
    activeLine: 0,
    variables: { target, left, right },
    visual: {
      kind: 'array',
      strips: [
        {
          label: 'Sorted array',
          values: arr,
          tones: { [left]: 'active', [right]: 'active' },
          pointers: [
            { label: 'L', index: left, tone: 'blue' },
            { label: 'R', index: right, tone: 'amber' },
          ],
          showIndices: true,
        },
      ],
    },
  });

  let found = false;
  while (left < right) {
    const sum = arr[left] + arr[right];
    if (sum === target) {
      found = true;
      steps.push({
        id: id++,
        title: `Match found! ${arr[left]} + ${arr[right]} = ${target}`,
        action: 'found',
        explanation: `sum (${sum}) equals target (${target}). Return indices [${left}, ${right}].`,
        activeLine: 3,
        variables: { target, left, right, sum, result: `[${left}, ${right}]` },
        visual: {
          kind: 'array',
          strips: [
            {
              label: 'Sorted array — pair found',
              values: arr,
              tones: { [left]: 'found', [right]: 'found' },
              pointers: [
                { label: 'L', index: left, tone: 'emerald' },
                { label: 'R', index: right, tone: 'emerald' },
              ],
              showIndices: true,
            },
          ],
        },
      });
      break;
    }

    const tones: Record<number, NodeTone> = { [left]: 'active', [right]: 'active' };
    for (let k = 0; k < left; k++) tones[k] = 'discarded';
    for (let k = right + 1; k < arr.length; k++) tones[k] = 'discarded';

    if (sum < target) {
      steps.push({
        id: id++,
        title: `Sum ${sum} < ${target} → move L right`,
        action: 'compare',
        explanation: `${arr[left]} + ${arr[right]} = ${sum} is too small. Since the array is sorted, increment L to increase the sum.`,
        activeLine: 4,
        variables: { target, left, right, sum },
        visual: {
          kind: 'array',
          strips: [
            {
              label: 'Sorted array',
              values: arr,
              tones,
              pointers: [
                { label: 'L', index: left, tone: 'blue' },
                { label: 'R', index: right, tone: 'amber' },
              ],
              showIndices: true,
            },
          ],
        },
      });
      left++;
    } else {
      steps.push({
        id: id++,
        title: `Sum ${sum} > ${target} → move R left`,
        action: 'compare',
        explanation: `${arr[left]} + ${arr[right]} = ${sum} is too large. Since the array is sorted, decrement R to decrease the sum.`,
        activeLine: 5,
        variables: { target, left, right, sum },
        visual: {
          kind: 'array',
          strips: [
            {
              label: 'Sorted array',
              values: arr,
              tones,
              pointers: [
                { label: 'L', index: left, tone: 'blue' },
                { label: 'R', index: right, tone: 'amber' },
              ],
              showIndices: true,
            },
          ],
        },
      });
      right--;
    }
  }

  if (!found) {
    steps.push({
      id,
      title: 'Pointers crossed — no pair found',
      action: 'done',
      explanation: `L (${left}) met R (${right}) without reaching target ${target}. Return [-1, -1].`,
      activeLine: 6,
      variables: { target, left, right, result: '[-1, -1]' },
      visual: {
        kind: 'array',
        strips: [{ label: 'Sorted array', values: arr, showIndices: true }],
      },
    });
  }

  return steps;
}

function makeSlidingWindowSteps(rawInput?: string): VisualizerStep[] {
  const [arrayInput, parameter] = splitPatternInput(rawInput);
  const arr = parseNumberArray(arrayInput, [2, 1, 5, 1, 3, 2, 6, 4], 3, 10);
  const k = parsePatternInteger(parameter, 3);
  if (k < 1 || k > arr.length) throw new Error(`Window size must be between 1 and ${arr.length}.`);

  const steps: VisualizerStep[] = [];
  let id = 0;
  let windowSum = 0;
  let bestSum = -Infinity;
  let bestStart = 0;

  steps.push({
    id: id++,
    title: `Find max sum subarray of size k = ${k}`,
    action: 'init',
    explanation: `Maintain a window of width ${k}. As it slides right by 1, add the incoming element and subtract the outgoing element in O(1).`,
    activeLine: 0,
    variables: { k, windowSum: 0, bestSum: '-∞' },
    visual: {
      kind: 'array',
      strips: [{ label: 'Input array', values: arr, showIndices: true }],
    },
  });

  for (let i = 0; i < arr.length; i++) {
    windowSum += arr[i];
    const start = Math.max(0, i - k + 1);
    const outIdx = i - k;

    if (i >= k) {
      windowSum -= arr[outIdx];
    }

    const tones: Record<number, NodeTone> = {};
    for (let j = start; j <= i; j++) tones[j] = 'window';
    tones[i] = 'active';
    if (outIdx >= 0) tones[outIdx] = 'discarded';

    const isFull = i >= k - 1;
    let isNewBest = false;
    if (isFull && windowSum > bestSum) {
      bestSum = windowSum;
      bestStart = start;
      isNewBest = true;
    }

    steps.push({
      id: id++,
      title: isFull
        ? isNewBest
          ? `New best sum ${bestSum} at [${start}..${i}]`
          : `Slide window to [${start}..${i}] (sum = ${windowSum})`
        : `Expand initial window to index ${i}`,
      action: isNewBest ? 'found' : 'update',
      explanation: isFull
        ? i === k - 1
          ? `Window reached size ${k} with sum ${windowSum}. Best sum is now ${bestSum}.`
          : `Added nums[${i}] (${arr[i]}), removed nums[${outIdx}] (${arr[outIdx]}). Window sum = ${windowSum}. ${
              isNewBest ? `Beats previous best! bestSum = ${bestSum}.` : `Still <= bestSum (${bestSum}).`
            }`
        : `Added nums[${i}] (${arr[i]}). Running sum = ${windowSum} (need ${k - 1 - i} more element${k - 1 - i === 1 ? '' : 's'}).`,
      activeLine: isFull ? (isNewBest ? 5 : 4) : 2,
      variables: {
        i,
        start,
        windowSum,
        bestSum: bestSum === -Infinity ? '-∞' : bestSum,
      },
      visual: {
        kind: 'array',
        strips: [
          {
            label: `Window [${start}..${i}]`,
            values: arr,
            tones,
            windowRange: [start, i],
            pointers: [{ label: 'end', index: i, tone: 'blue' }],
            showIndices: true,
          },
        ],
      },
    });
  }

  const finalTones: Record<number, NodeTone> = {};
  for (let j = bestStart; j < bestStart + k; j++) finalTones[j] = 'found';

  steps.push({
    id,
    title: `Done! Max sum = ${bestSum}`,
    action: 'done',
    explanation: `The maximum sum subarray of size ${k} is [${bestStart}..${bestStart + k - 1}] with total sum ${bestSum}.`,
    activeLine: 6,
    variables: { bestSum, bestWindow: `[${bestStart}..${bestStart + k - 1}]` },
    visual: {
      kind: 'array',
      strips: [
        {
          label: `Best window [${bestStart}..${bestStart + k - 1}] = ${bestSum}`,
          values: arr,
          tones: finalTones,
          windowRange: [bestStart, bestStart + k - 1],
          showIndices: true,
        },
      ],
    },
  });

  return steps;
}

function makeCyclicSortSteps(rawInput?: string): VisualizerStep[] {
  const input = parseNumberArray(rawInput, [3, 1, 5, 4, 2], 3, 8);
  const isPerm = input.every((v) => v >= 1 && v <= input.length) && new Set(input).size === input.length;
  if (!isPerm) throw new Error('Enter each number from 1 to the array length exactly once.');
  const arr = input;

  const steps: VisualizerStep[] = [];
  let id = 0;
  let i = 0;

  steps.push({
    id: id++,
    title: 'Cyclic sort values 1..n in-place',
    action: 'init',
    explanation: 'Every value v belongs at index v - 1. While nums[i] is not at its correct index, swap it directly into place.',
    activeLine: 0,
    variables: { i: 0, n: arr.length },
    visual: {
      kind: 'array',
      strips: [{ label: 'Values (1..n)', values: [...arr], showIndices: true }],
    },
  });

  let guard = 0;
  while (i < arr.length && guard++ < 40) {
    const correctIdx = arr[i] - 1;
    if (arr[i] !== arr[correctIdx]) {
      const tones: Record<number, NodeTone> = { [i]: 'active', [correctIdx]: 'window' };
      steps.push({
        id: id++,
        title: `Swap nums[${i}] (${arr[i]}) with nums[${correctIdx}] (${arr[correctIdx]})`,
        action: 'swap',
        explanation: `${arr[i]} belongs at index ${correctIdx}, not ${i}. Swap them so ${arr[i]} lands in its home slot.`,
        activeLine: 3,
        variables: { i, 'nums[i]': arr[i], correctIdx, 'nums[correctIdx]': arr[correctIdx] },
        visual: {
          kind: 'array',
          strips: [
            {
              label: 'Swapping into home index',
              values: [...arr],
              tones,
              swapArc: [i, correctIdx],
              pointers: [
                { label: 'i', index: i, tone: 'blue' },
                { label: 'target', index: correctIdx, tone: 'amber' },
              ],
              showIndices: true,
            },
          ],
        },
      });
      [arr[i], arr[correctIdx]] = [arr[correctIdx], arr[i]];
    } else {
      const tones: Record<number, NodeTone> = {};
      for (let k = 0; k <= i; k++) if (arr[k] === k + 1) tones[k] = 'found';
      steps.push({
        id: id++,
        title: `Index ${i} already holds ${arr[i]} → advance i`,
        action: 'visit',
        explanation: `nums[${i}] = ${arr[i]} is at index ${i} (${arr[i]} - 1). Move to the next index.`,
        activeLine: 4,
        variables: { i, 'nums[i]': arr[i] },
        visual: {
          kind: 'array',
          strips: [
            {
              label: 'Home positions locked',
              values: [...arr],
              tones,
              pointers: [{ label: 'i', index: i, tone: 'emerald' }],
              showIndices: true,
            },
          ],
        },
      });
      i++;
    }
  }

  const allDone: Record<number, NodeTone> = {};
  arr.forEach((_, idx) => (allDone[idx] = 'found'));
  steps.push({
    id,
    title: 'Array sorted in O(n) time, O(1) space',
    action: 'done',
    explanation: 'Every element now sits at index value - 1. Any mismatch in a 0..n variant would reveal the missing or duplicate number.',
    activeLine: 5,
    variables: { result: `[${arr.join(', ')}]` },
    visual: {
      kind: 'array',
      strips: [{ label: 'Sorted array', values: [...arr], tones: allDone, showIndices: true }],
    },
  });

  return steps;
}

export const ARRAYS_AND_WINDOWS_PATTERNS: DsaPatternDefinition[] = [
  {
    id: 'prefix-sum',
    name: 'Prefix Sum',
    shortName: 'Prefix Sum',
    category: 'Arrays & Windows',
    difficulty: 'Beginner',
    summary: 'Precompute cumulative sums so any contiguous range sum query [L..R] runs in O(1) time.',
    whenToUse: [
      'Multiple range sum queries on a static array',
      'Subarray sum equals K (combined with a HashMap)',
      'Pivot index or equilibrium point problems',
    ],
    timeComplexity: 'O(n) build, O(1) query',
    spaceComplexity: 'O(n)',
    pseudocode: [
      'prefix = [0] * (n + 1)',
      'for i from 0 to n - 1:',
      '  prefix[i + 1] = prefix[i] + nums[i]',
      'query(L, R):',
      '  return prefix[R + 1] - prefix[L]',
    ],
    practiceProblems: [
      { title: 'Range Sum Query - Immutable', difficulty: 'Easy', leetcode: 303 },
      { title: 'Subarray Sum Equals K', difficulty: 'Medium', leetcode: 560 },
      { title: 'Contiguous Array', difficulty: 'Medium', leetcode: 525 },
    ],
    inputConfig: {
      label: 'Array | L,R',
      placeholder: '3,1,4,1,5,9,2 | 2,5',
      defaultValue: '3,1,4,1,5,9,2 | 2,5',
      hint: 'Comma-separated numbers, then optional | L,R range indices.',
    },
    generateSteps: makePrefixSumSteps,
  },
  {
    id: 'two-pointers',
    name: 'Two Pointers',
    shortName: 'Two Pointers',
    category: 'Arrays & Windows',
    difficulty: 'Beginner',
    summary: 'Converge two indices from opposite ends of a sorted sequence to eliminate impossible pairs in linear time.',
    whenToUse: [
      'Sorted array pair/triplet target sums',
      'Container with most water / trapping rain water',
      'In-place partitioning, deduplication, or palindrome checks',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'left = 0, right = n - 1',
      'while left < right:',
      '  sum = nums[left] + nums[right]',
      '  if sum == target: return [left, right]',
      '  else if sum < target: left += 1',
      '  else: right -= 1',
      'return [-1, -1]',
    ],
    practiceProblems: [
      { title: 'Two Sum II - Sorted', difficulty: 'Medium', leetcode: 167 },
      { title: '3Sum', difficulty: 'Medium', leetcode: 15 },
      { title: 'Container With Most Water', difficulty: 'Medium', leetcode: 11 },
    ],
    inputConfig: {
      label: 'Sorted Array | Target',
      placeholder: '1,3,4,6,8,11,14 | 14',
      defaultValue: '1,3,4,6,8,11,14 | 14',
      hint: 'Input is auto-sorted. Use | to set a custom target sum.',
    },
    generateSteps: makeTwoPointersSteps,
  },
  {
    id: 'sliding-window',
    name: 'Sliding Window',
    shortName: 'Sliding Window',
    category: 'Arrays & Windows',
    difficulty: 'Beginner',
    summary: 'Reuse overlapping work across contiguous subarrays or substrings by incrementally adding the right item and dropping the left.',
    whenToUse: [
      'Max/min sum or average of a contiguous subarray of size K',
      'Longest/shortest substring matching a constraint',
      'Anagrams or permutations inside a string',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'windowSum = 0, bestSum = -∞',
      'for i from 0 to n - 1:',
      '  windowSum += nums[i]',
      '  if i >= k: windowSum -= nums[i - k]',
      '  if i >= k - 1:',
      '    bestSum = max(bestSum, windowSum)',
      'return bestSum',
    ],
    practiceProblems: [
      { title: 'Maximum Average Subarray I', difficulty: 'Easy', leetcode: 643 },
      { title: 'Longest Substring Without Repeating', difficulty: 'Medium', leetcode: 3 },
      { title: 'Minimum Window Substring', difficulty: 'Hard', leetcode: 76 },
    ],
    inputConfig: {
      label: 'Array | Window k',
      placeholder: '2,1,5,1,3,2,6,4 | 3',
      defaultValue: '2,1,5,1,3,2,6,4 | 3',
      hint: 'Comma-separated numbers, then | k window size.',
    },
    generateSteps: makeSlidingWindowSteps,
  },
  {
    id: 'cyclic-sort',
    name: 'Cyclic Sort',
    shortName: 'Cyclic Sort',
    category: 'Arrays & Windows',
    difficulty: 'Intermediate',
    summary: 'Sort an array containing numbers in a known range [1..n] by swapping each value directly into its home index.',
    whenToUse: [
      'Numbers strictly in range [1..n] or [0..n]',
      'Find missing number, duplicate, or first missing positive',
      'O(n) time and O(1) extra space required',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'i = 0',
      'while i < n:',
      '  target = nums[i] - 1',
      '  if nums[i] != nums[target]: swap(nums[i], nums[target])',
      '  else: i += 1',
      'return nums',
    ],
    practiceProblems: [
      { title: 'Missing Number', difficulty: 'Easy', leetcode: 268 },
      { title: 'Find All Duplicates in an Array', difficulty: 'Medium', leetcode: 442 },
      { title: 'First Missing Positive', difficulty: 'Hard', leetcode: 41 },
    ],
    inputConfig: {
      label: 'Permutation (1..n)',
      placeholder: '3,1,5,4,2',
      defaultValue: '3,1,5,4,2',
      hint: 'Provide a permutation of integers from 1 to n (3–8 items).',
    },
    generateSteps: makeCyclicSortSteps,
  },
];
