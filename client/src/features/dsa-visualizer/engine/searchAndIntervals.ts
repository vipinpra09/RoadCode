import {
  BucketEntry,
  DsaPatternDefinition,
  IntervalBar,
  NodeTone,
  VisualizerStep,
  parseNumberArray,
  parsePatternInteger,
  splitPatternInput,
} from '../types';

function makeModifiedBinarySearchSteps(rawInput?: string): VisualizerStep[] {
  const [arrayInput, parameter] = splitPatternInput(rawInput);
  const arr = parseNumberArray(arrayInput, [6, 7, 8, 1, 2, 3, 4, 5], 3, 10);
  const target = parsePatternInteger(parameter, 2);
  if (new Set(arr).size !== arr.length) throw new Error('Rotated binary search requires distinct values.');
  const descendingEdges = arr.filter((value, index) => value > arr[(index + 1) % arr.length]);
  if (descendingEdges.length !== 1) throw new Error('Enter a rotation of an ascending array.');
  const steps: VisualizerStep[] = [];
  let id = 0;
  let lo = 0;
  let hi = arr.length - 1;

  steps.push({
    id: id++,
    title: `Search for ${target} in rotated sorted array`,
    action: 'init',
    explanation: `At least one half around mid is always sorted. Determine which half is sorted, then check if target (${target}) lies inside it.`,
    activeLine: 0,
    variables: { target, lo, hi },
    visual: {
      kind: 'array',
      strips: [
        {
          label: 'Rotated sorted array',
          values: arr,
          pointers: [
            { label: 'lo', index: lo, tone: 'blue' },
            { label: 'hi', index: hi, tone: 'amber' },
          ],
          showIndices: true,
        },
      ],
    },
  });

  let found = false;
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const tones: Record<number, NodeTone> = {};
    for (let k = 0; k < arr.length; k++) {
      tones[k] = k < lo || k > hi ? 'discarded' : 'default';
    }
    tones[mid] = arr[mid] === target ? 'found' : 'active';

    if (arr[mid] === target) {
      found = true;
      steps.push({
        id: id++,
        title: `Target ${target} found at index ${mid}`,
        action: 'found',
        explanation: `arr[mid] (${arr[mid]}) matches target (${target}). Return ${mid}.`,
        activeLine: 3,
        variables: { target, lo, mid, hi, result: mid },
        visual: {
          kind: 'array',
          strips: [
            {
              label: `Found at index ${mid}`,
              values: arr,
              tones,
              pointers: [{ label: 'mid', index: mid, tone: 'emerald' }],
              showIndices: true,
            },
          ],
        },
      });
      break;
    }

    const leftSorted = arr[lo] <= arr[mid];
    let explanation: string;
    let activeLine: number;
    if (leftSorted) {
      if (target >= arr[lo] && target < arr[mid]) {
        explanation = `Left half [${lo}..${mid}] (${arr[lo]}..${arr[mid]}) is sorted and contains ${target}. Discard right half → hi = ${mid - 1}.`;
        hi = mid - 1;
        activeLine = 5;
      } else {
        explanation = `Left half [${lo}..${mid}] (${arr[lo]}..${arr[mid]}) is sorted but does NOT contain ${target}. Search right → lo = ${mid + 1}.`;
        lo = mid + 1;
        activeLine = 6;
      }
    } else {
      if (target > arr[mid] && target <= arr[hi]) {
        explanation = `Right half [${mid}..${hi}] (${arr[mid]}..${arr[hi]}) is sorted and contains ${target}. Discard left half → lo = ${mid + 1}.`;
        lo = mid + 1;
        activeLine = 8;
      } else {
        explanation = `Right half [${mid}..${hi}] (${arr[mid]}..${arr[hi]}) is sorted but does NOT contain ${target}. Search left → hi = ${mid - 1}.`;
        hi = mid - 1;
        activeLine = 9;
      }
    }

    steps.push({
      id: id++,
      title: `Check mid = ${mid} (value ${arr[mid]})`,
      action: 'compare',
      explanation,
      activeLine,
      variables: { target, mid, 'arr[mid]': arr[mid], nextLo: lo, nextHi: hi },
      visual: {
        kind: 'array',
        strips: [
          {
            label: `Active search space around mid=${mid}`,
            values: arr,
            tones,
            pointers: [{ label: 'mid', index: mid, tone: 'violet' }],
            showIndices: true,
          },
        ],
      },
    });
  }

  if (!found) {
    steps.push({
      id,
      title: `Target ${target} not in array`,
      action: 'done',
      explanation: `Search window collapsed (lo > hi). Return -1.`,
      activeLine: 10,
      variables: { target, lo, hi, result: -1 },
      visual: {
        kind: 'array',
        strips: [{ label: 'Rotated sorted array', values: arr, showIndices: true }],
      },
    });
  }

  return steps;
}

function makeMergeIntervalsSteps(): VisualizerStep[] {
  const raw: Array<[number, number]> = [
    [8, 10],
    [1, 3],
    [9, 12],
    [2, 6],
    [15, 18],
  ];
  const domainMax = 20;
  const steps: VisualizerStep[] = [];
  let id = 0;

  const toBar = (p: [number, number], idx: number, tone: NodeTone = 'default', tag?: string): IntervalBar => ({
    id: `iv-${idx}-${p[0]}-${p[1]}`,
    start: p[0],
    end: p[1],
    tone,
    tag,
  });

  steps.push({
    id: id++,
    title: 'Unsorted input intervals',
    action: 'init',
    explanation: 'Intervals arrive out of order. First sort them by start time so any overlapping pair is adjacent.',
    activeLine: 0,
    variables: { count: raw.length },
    visual: {
      kind: 'intervals',
      domainMax,
      input: raw.map((p, i) => toBar(p, i)),
      merged: [],
    },
  });

  const sorted = [...raw].sort((a, b) => a[0] - b[0]);
  steps.push({
    id: id++,
    title: 'Sort intervals by start time',
    action: 'update',
    explanation: `Sorted order: ${sorted.map(([s, e]) => `[${s},${e}]`).join(', ')}. Now scan left to right.`,
    activeLine: 1,
    variables: { sorted: sorted.length },
    visual: {
      kind: 'intervals',
      domainMax,
      input: sorted.map((p, i) => toBar(p, i, 'window')),
      merged: [],
    },
  });

  const merged: Array<[number, number]> = [sorted[0].slice() as [number, number]];
  steps.push({
    id: id++,
    title: `Seed merged list with [${merged[0][0]}, ${merged[0][1]}]`,
    action: 'push',
    explanation: `Place the first interval [${merged[0][0]}, ${merged[0][1]}] directly into the output.`,
    activeLine: 2,
    variables: { curr: `[${merged[0][0]},${merged[0][1]}]` },
    visual: {
      kind: 'intervals',
      domainMax,
      input: sorted.map((p, i) => toBar(p, i, i === 0 ? 'found' : 'default')),
      merged: merged.map((p, i) => toBar(p, i, 'found')),
    },
  });

  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i];
    const last = merged[merged.length - 1];
    const overlaps = s <= last[1];
    if (overlaps) {
      const prevEnd = last[1];
      last[1] = Math.max(last[1], e);
      steps.push({
        id: id++,
        title: `Overlap! Merge [${s}, ${e}] into [${last[0]}, ${last[1]}]`,
        action: 'update',
        explanation: `${s} <= ${prevEnd}, so [${s}, ${e}] overlaps the previous merged interval. Extend end to max(${prevEnd}, ${e}) = ${last[1]}.`,
        activeLine: 5,
        variables: { interval: `[${s},${e}]`, prevEnd, newEnd: last[1] },
        visual: {
          kind: 'intervals',
          domainMax,
          input: sorted.map((p, idx) =>
            toBar(p, idx, idx === i ? 'active' : idx < i ? 'discarded' : 'default', idx === i ? 'merging' : undefined),
          ),
          merged: merged.map((p, idx) => toBar(p, idx, idx === merged.length - 1 ? 'window' : 'found')),
        },
      });
    } else {
      merged.push([s, e]);
      steps.push({
        id: id++,
        title: `Disjoint — append [${s}, ${e}]`,
        action: 'push',
        explanation: `${s} > ${last[1]}, so there is a gap. Push [${s}, ${e}] as a new merged interval.`,
        activeLine: 6,
        variables: { interval: `[${s},${e}]`, gapStart: last[1], gapEnd: s },
        visual: {
          kind: 'intervals',
          domainMax,
          input: sorted.map((p, idx) =>
            toBar(p, idx, idx === i ? 'active' : idx < i ? 'discarded' : 'default'),
          ),
          merged: merged.map((p, idx) => toBar(p, idx, idx === merged.length - 1 ? 'found' : 'found')),
        },
      });
    }
  }

  steps.push({
    id,
    title: `Merged into ${merged.length} disjoint intervals`,
    action: 'done',
    explanation: `Final result: ${merged.map(([s, e]) => `[${s}, ${e}]`).join(', ')}.`,
    activeLine: 7,
    variables: { outputCount: merged.length },
    visual: {
      kind: 'intervals',
      domainMax,
      input: sorted.map((p, idx) => toBar(p, idx, 'discarded')),
      merged: merged.map((p, idx) => toBar(p, idx, 'found')),
    },
  });

  return steps;
}

function makeFrequencyCountingSteps(rawInput?: string): VisualizerStep[] {
  const str = (rawInput ?? 'roadcode').trim();
  if (!/^[a-zA-Z0-9]{1,12}$/.test(str)) throw new Error('Enter 1 to 12 letters or digits.');
  const chars = str.split('');
  const counts = new Map<string, number>();
  const steps: VisualizerStep[] = [];
  let id = 0;

  const toEntries = (highlightKey?: string, tone: NodeTone = 'active'): BucketEntry[] =>
    Array.from(counts.entries()).map(([k, v]) => ({
      key: k,
      value: v,
      tone: k === highlightKey ? tone : v === 1 ? 'found' : 'default',
    }));

  steps.push({
    id: id++,
    title: `Count frequencies in "${str}"`,
    action: 'init',
    explanation: 'Pass 1: build a frequency hash map in O(n). Pass 2: scan left to right to find the first character with count = 1.',
    activeLine: 0,
    variables: { text: str, length: chars.length },
    visual: {
      kind: 'array',
      strips: [{ label: 'Input characters', values: chars, showIndices: true }],
      mapEntries: { title: 'Frequency map', entries: [] },
    },
  });

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
    steps.push({
      id: id++,
      title: `Increment freq['${ch}'] → ${counts.get(ch)}`,
      action: 'update',
      explanation: `Seen '${ch}' at index ${i}. Update its count in the hash map to ${counts.get(ch)}.`,
      activeLine: 2,
      variables: { i, ch, count: counts.get(ch) ?? 0 },
      visual: {
        kind: 'array',
        strips: [
          {
            label: 'Pass 1: counting',
            values: chars,
            tones: { [i]: 'active' },
            pointers: [{ label: 'i', index: i, tone: 'blue' }],
            showIndices: true,
          },
        ],
        mapEntries: { title: 'Frequency map', entries: toEntries(ch, 'active') },
      },
    });
  }

  let foundIdx = -1;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const c = counts.get(ch) ?? 0;
    if (c === 1) {
      foundIdx = i;
      steps.push({
        id: id++,
        title: `First unique character: '${ch}' at index ${i}`,
        action: 'found',
        explanation: `freq['${ch}'] is 1! Return index ${i}.`,
        activeLine: 5,
        variables: { i, ch, freq: 1, result: i },
        visual: {
          kind: 'array',
          strips: [
            {
              label: `Found '${ch}' at index ${i}`,
              values: chars,
              tones: { [i]: 'found' },
              pointers: [{ label: 'ans', index: i, tone: 'emerald' }],
              showIndices: true,
            },
          ],
          mapEntries: { title: 'Frequency map', entries: toEntries(ch, 'found') },
        },
      });
      break;
    }
    steps.push({
      id: id++,
      title: `Check '${ch}' — count is ${c} (skip)`,
      action: 'compare',
      explanation: `freq['${ch}'] = ${c} > 1, so it repeats. Keep scanning.`,
      activeLine: 4,
      variables: { i, ch, freq: c },
      visual: {
        kind: 'array',
        strips: [
          {
            label: 'Pass 2: scanning for count == 1',
            values: chars,
            tones: { [i]: 'discarded' },
            pointers: [{ label: 'i', index: i, tone: 'amber' }],
            showIndices: true,
          },
        ],
        mapEntries: { title: 'Frequency map', entries: toEntries(ch, 'discarded') },
      },
    });
  }

  if (foundIdx === -1) {
    steps.push({
      id,
      title: 'No unique character found',
      action: 'done',
      explanation: 'Every character repeats at least once. Return -1.',
      activeLine: 6,
      variables: { result: -1 },
      visual: {
        kind: 'array',
        strips: [{ label: 'Input characters', values: chars, showIndices: true }],
        mapEntries: { title: 'Frequency map', entries: toEntries() },
      },
    });
  }

  return steps;
}

function makeBitManipulationSteps(rawInput?: string): VisualizerStep[] {
  const nums = parseNumberArray(rawInput, [4, 1, 2, 1, 2], 1, 9);
  if (nums.some((value) => value < 0 || value > 255)) throw new Error('Enter whole numbers from 0 to 255.');
  const counts = new Map<number, number>();
  for (const value of nums) counts.set(value, (counts.get(value) ?? 0) + 1);
  const frequencies = [...counts.values()];
  if (frequencies.filter((count) => count === 1).length !== 1 || frequencies.some((count) => count > 2)) {
    throw new Error('Enter one unpaired value and exactly two occurrences of every other value.');
  }
  const bitWidth = 8;
  const steps: VisualizerStep[] = [];
  let id = 0;
  let xor = 0;

  steps.push({
    id: id++,
    title: 'Find single number using XOR',
    action: 'init',
    explanation: 'Because a ^ a = 0 and a ^ 0 = a, XOR-ing every element cancels all duplicate pairs in O(1) space.',
    activeLine: 0,
    variables: { xor: 0, binary: (0).toString(2).padStart(bitWidth, '0') },
    visual: {
      kind: 'bits',
      bitWidth,
      rows: [{ label: 'xor (acc)', value: 0, tone: 'active' }],
    },
  });

  for (let i = 0; i < nums.length; i++) {
    const val = nums[i];
    const prev = xor;
    xor = xor ^ val;
    const flipped: number[] = [];
    for (let b = 0; b < bitWidth; b++) {
      if (((prev >> b) & 1) !== ((xor >> b) & 1)) flipped.push(b);
    }

    steps.push({
      id: id++,
      title: `xor = ${prev} ^ ${val} = ${xor}`,
      action: 'update',
      explanation: `Combine previous accumulator (${prev}) with nums[${i}] (${val}). Highlighted bits flipped because both operands differed at those positions.`,
      activeLine: 2,
      variables: { i, 'nums[i]': val, prevXor: prev, xor },
      visual: {
        kind: 'bits',
        bitWidth,
        rows: [
          { label: 'prev xor', value: prev, tone: 'default' },
          { label: `nums[${i}]`, value: val, tone: 'window' },
          { label: 'new xor', value: xor, highlightBits: flipped, tone: 'active' },
        ],
      },
    });
  }

  steps.push({
    id,
    title: `Unique element is ${xor}`,
    action: 'done',
    explanation: `All paired bits cancelled out to 0, leaving ${xor} (${xor.toString(2).padStart(bitWidth, '0')}) as the result.`,
    activeLine: 3,
    variables: { result: xor, binary: xor.toString(2).padStart(bitWidth, '0') },
    visual: {
      kind: 'bits',
      bitWidth,
      rows: [{ label: 'result', value: xor, tone: 'found' }],
    },
  });

  return steps;
}

export const SEARCH_AND_INTERVALS_PATTERNS: DsaPatternDefinition[] = [
  {
    id: 'modified-binary-search',
    name: 'Modified Binary Search',
    shortName: 'Binary Search',
    category: 'Search & Intervals',
    difficulty: 'Intermediate',
    summary: 'Adapt halving to rotated arrays, peak elements, or monotonic answer spaces to achieve O(log n) lookup.',
    whenToUse: [
      'Sorted or rotated sorted arrays',
      'First/last occurrence or boundary searches',
      'Binary search on the answer (minimize max / maximize min)',
    ],
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'lo = 0, hi = n - 1',
      'while lo <= hi:',
      '  mid = (lo + hi) // 2',
      '  if arr[mid] == target: return mid',
      '  if arr[lo] <= arr[mid]:  // left sorted',
      '    if arr[lo] <= target < arr[mid]: hi = mid - 1',
      '    else: lo = mid + 1',
      '  else:                    // right sorted',
      '    if arr[mid] < target <= arr[hi]: lo = mid + 1',
      '    else: hi = mid - 1',
      'return -1',
    ],
    practiceProblems: [
      { title: 'Search in Rotated Sorted Array', difficulty: 'Medium', leetcode: 33 },
      { title: 'Find Minimum in Rotated Sorted Array', difficulty: 'Medium', leetcode: 153 },
      { title: 'Koko Eating Bananas', difficulty: 'Medium', leetcode: 875 },
    ],
    inputConfig: {
      label: 'Rotated Array | Target',
      placeholder: '6,7,8,1,2,3,4,5 | 2',
      defaultValue: '6,7,8,1,2,3,4,5 | 2',
      hint: 'Rotated sorted numbers, then | target value.',
    },
    generateSteps: makeModifiedBinarySearchSteps,
  },
  {
    id: 'overlapping-intervals',
    name: 'Overlapping Intervals',
    shortName: 'Merge Intervals',
    category: 'Search & Intervals',
    difficulty: 'Intermediate',
    summary: 'Sort intervals by start time, then sweep once to merge overlaps, detect conflicts, or schedule rooms.',
    whenToUse: [
      'Merging or inserting time ranges',
      'Meeting room conflict detection',
      'Finding minimum arrows / resources to cover ranges',
    ],
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
    pseudocode: [
      'intervals.sort(by start)',
      'merged = [intervals[0]]',
      'for [start, end] in intervals[1:]:',
      '  last = merged[-1]',
      '  if start <= last.end:',
      '    last.end = max(last.end, end)',
      '  else: merged.append([start, end])',
      'return merged',
    ],
    practiceProblems: [
      { title: 'Merge Intervals', difficulty: 'Medium', leetcode: 56 },
      { title: 'Insert Interval', difficulty: 'Medium', leetcode: 57 },
      { title: 'Non-overlapping Intervals', difficulty: 'Medium', leetcode: 435 },
    ],
    generateSteps: makeMergeIntervalsSteps,
  },
  {
    id: 'frequency-counting',
    name: 'Frequency Counting',
    shortName: 'Frequency Map',
    category: 'Search & Intervals',
    difficulty: 'Beginner',
    summary: 'Trade O(n) hash map space to turn nested O(n²) comparisons into fast O(1) lookups.',
    whenToUse: [
      'Anagram checks and character grouping',
      'First unique element or duplicate detection',
      'Majority element and histogram problems',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(k)',
    pseudocode: [
      'freq = {}',
      'for ch in text:',
      '  freq[ch] = freq.get(ch, 0) + 1',
      'for i, ch in enumerate(text):',
      '  if freq[ch] == 1:',
      '    return i',
      'return -1',
    ],
    practiceProblems: [
      { title: 'First Unique Character in a String', difficulty: 'Easy', leetcode: 387 },
      { title: 'Group Anagrams', difficulty: 'Medium', leetcode: 49 },
      { title: 'Valid Anagram', difficulty: 'Easy', leetcode: 242 },
    ],
    inputConfig: {
      label: 'Text string',
      placeholder: 'roadcode',
      defaultValue: 'roadcode',
      hint: 'Enter up to 12 alphanumeric characters.',
    },
    generateSteps: makeFrequencyCountingSteps,
  },
  {
    id: 'bit-manipulation',
    name: 'Bit Manipulation',
    shortName: 'Bitwise XOR',
    category: 'Search & Intervals',
    difficulty: 'Intermediate',
    summary: 'Exploit binary identities like a ^ a = 0 and bitmasks to solve parity, subset, and single-element problems with O(1) space.',
    whenToUse: [
      'Every element appears twice except one (XOR)',
      'Power-of-two checks or counting set bits',
      'Compact subset state representation (bitmask DP)',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    pseudocode: [
      'xor = 0',
      'for num in nums:',
      '  xor = xor ^ num',
      'return xor',
    ],
    practiceProblems: [
      { title: 'Single Number', difficulty: 'Easy', leetcode: 136 },
      { title: 'Number of 1 Bits', difficulty: 'Easy', leetcode: 191 },
      { title: 'Counting Bits', difficulty: 'Easy', leetcode: 338 },
    ],
    inputConfig: {
      label: 'Integers (0–255)',
      placeholder: '4,1,2,1,2',
      defaultValue: '4,1,2,1,2',
      hint: 'Pairs cancel out under XOR to reveal the unique integer.',
    },
    generateSteps: makeBitManipulationSteps,
  },
];
