export type PatternCategory =
  | 'Arrays & Windows'
  | 'Search & Intervals'
  | 'Linked Lists & Stacks'
  | 'Heaps & Merging'
  | 'Trees & Grids'
  | 'Advanced Graphs & DP';

export type NodeTone = 'default' | 'active' | 'window' | 'found' | 'discarded' | 'secondary';

export interface PointerBadge {
  label: string;
  index: number;
  tone?: 'blue' | 'amber' | 'emerald' | 'rose' | 'violet';
}

export interface ArrayStripVisual {
  label?: string;
  values: (number | string)[];
  tones?: Record<number, NodeTone>;
  pointers?: PointerBadge[];
  windowRange?: [number, number];
  swapArc?: [number, number];
  showIndices?: boolean;
}

export interface BucketEntry {
  key: string;
  value: string | number;
  tone?: NodeTone;
}

export interface ListNodeData {
  id: number;
  val: number | string;
  tone?: NodeTone;
  pointers?: string[];
  /** Edge target id (null for tail) */
  next: number | null;
  /** Whether this edge is a backward/cycle link */
  isCycle?: boolean;
  /** Whether this edge was flipped (for reversal) */
  isReversed?: boolean;
}

export interface TreeGraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
  tone?: NodeTone;
  sublabel?: string;
  isEnd?: boolean;
}

export interface TreeGraphEdge {
  from: string;
  to: string;
  weight?: number | string;
  label?: string;
  directed?: boolean;
  tone?: NodeTone;
}

export interface IntervalBar {
  id: string;
  start: number;
  end: number;
  tone?: NodeTone;
  tag?: string;
}

export interface MatrixCellVisual {
  value: string | number;
  tone?: NodeTone;
  tag?: string;
}

export interface BitRowVisual {
  label: string;
  value: number;
  highlightBits?: number[];
  tone?: NodeTone;
}

export interface ArrayVisualData {
  kind: 'array';
  strips: ArrayStripVisual[];
  stack?: { title: string; items: (string | number)[]; tones?: NodeTone[] };
  mapEntries?: { title: string; entries: BucketEntry[] };
  listOutput?: { title: string; items: (string | number)[] };
}

export interface LinkedListVisualData {
  kind: 'linked-list';
  nodes: ListNodeData[];
  cycleTargetId?: number;
  note?: string;
}

export interface IntervalVisualData {
  kind: 'intervals';
  domainMax: number;
  input: IntervalBar[];
  merged: IntervalBar[];
}

export interface BitVisualData {
  kind: 'bits';
  rows: BitRowVisual[];
  bitWidth: number;
}

export interface TreeGraphVisualData {
  kind: 'graph';
  width: number;
  height: number;
  nodes: TreeGraphNode[];
  edges: TreeGraphEdge[];
  auxLabel?: string;
  auxItems?: string[];
  auxKind?: 'queue' | 'stack' | 'list';
  secondaryLabel?: string;
  secondaryItems?: string[];
  distanceTable?: Array<{ node: string; dist: string; tone?: NodeTone }>;
  arrayStrip?: ArrayStripVisual;
}

export interface TwoHeapsVisualData {
  kind: 'two-heaps';
  stream: number[];
  streamIndex: number;
  maxHeap: { label: string; nodes: TreeGraphNode[]; edges: TreeGraphEdge[]; values: number[] };
  minHeap: { label: string; nodes: TreeGraphNode[]; edges: TreeGraphEdge[]; values: number[] };
  median: string;
}

export interface MatrixVisualData {
  kind: 'matrix';
  rows: number;
  cols: number;
  cells: MatrixCellVisual[][];
  rowHeaders?: string[];
  colHeaders?: string[];
  cornerHeader?: string;
  summaryBadges?: Array<{ label: string; value: string; tone?: NodeTone }>;
}

export type StepVisualData =
  | ArrayVisualData
  | LinkedListVisualData
  | IntervalVisualData
  | BitVisualData
  | TreeGraphVisualData
  | TwoHeapsVisualData
  | MatrixVisualData;

export interface VisualizerStep {
  id: number;
  title: string;
  action: 'init' | 'compare' | 'update' | 'push' | 'pop' | 'swap' | 'visit' | 'found' | 'done';
  explanation: string;
  activeLine: number;
  variables: Record<string, string | number>;
  visual: StepVisualData;
}

export interface PatternInputConfig {
  label: string;
  placeholder: string;
  defaultValue: string;
  hint: string;
}

export interface PracticeProblem {
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  leetcode?: number;
}

export interface DsaPatternDefinition {
  id: string;
  name: string;
  shortName: string;
  category: PatternCategory;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  summary: string;
  whenToUse: string[];
  timeComplexity: string;
  spaceComplexity: string;
  pseudocode: string[];
  practiceProblems: PracticeProblem[];
  inputConfig?: PatternInputConfig;
  modes?: Array<{ id: string; label: string }>;
  generateSteps: (rawInput?: string, mode?: string) => VisualizerStep[];
}

export const PATTERN_CATEGORIES: PatternCategory[] = [
  'Arrays & Windows',
  'Search & Intervals',
  'Linked Lists & Stacks',
  'Heaps & Merging',
  'Trees & Grids',
  'Advanced Graphs & DP',
];

export function parseNumberArray(raw: string | undefined, fallback: number[], minLen = 2, maxLen = 12): number[] {
  if (raw === undefined) return [...fallback];
  const trimmed = raw.trim();
  if (!/^[+-]?\d+(?:(?:\s*,\s*|\s+)[+-]?\d+)*$/.test(trimmed)) {
    throw new Error('Enter whole numbers separated by commas or spaces.');
  }
  const numbers = trimmed.split(/\s*,\s*|\s+/).map(Number);
  if (numbers.length < minLen || numbers.length > maxLen) {
    throw new Error(`Enter between ${minLen} and ${maxLen} values.`);
  }
  if (numbers.some((value) => value < -99 || value > 999)) {
    throw new Error('Array values must be between -99 and 999.');
  }
  return numbers;
}

export function splitPatternInput(raw: string | undefined): [string | undefined, string | undefined] {
  if (raw === undefined) return [undefined, undefined];
  const parts = raw.split('|');
  if (parts.length !== 2 || parts.some((part) => !part.trim())) {
    throw new Error('Separate the array and parameter with a | character.');
  }
  return [parts[0], parts[1]];
}

export function parsePatternInteger(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!/^[+-]?\d+$/.test(raw.trim()) || !Number.isSafeInteger(value)) {
    throw new Error('Enter a whole number after the | character.');
  }
  return value;
}

export function layoutCompleteBinaryTree(
  values: (number | string)[],
  width = 360,
  height = 220,
  tones: Record<number, NodeTone> = {},
  idPrefix = 'n',
): { nodes: TreeGraphNode[]; edges: TreeGraphEdge[] } {
  const nodes: TreeGraphNode[] = [];
  const edges: TreeGraphEdge[] = [];
  if (values.length === 0) return { nodes, edges };

  const levels = Math.floor(Math.log2(values.length)) + 1;
  const topPad = 36;
  const bottomPad = 32;
  const levelStep = levels > 1 ? (height - topPad - bottomPad) / (levels - 1) : 0;

  for (let i = 0; i < values.length; i++) {
    const level = Math.floor(Math.log2(i + 1));
    const indexInLevel = i - (Math.pow(2, level) - 1);
    const slots = Math.pow(2, level);
    const x = ((indexInLevel + 0.5) / slots) * (width - 40) + 20;
    const y = topPad + level * levelStep;
    nodes.push({
      id: `${idPrefix}-${i}`,
      label: String(values[i]),
      x,
      y,
      tone: tones[i] ?? 'default',
    });
    if (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      edges.push({ from: `${idPrefix}-${parent}`, to: `${idPrefix}-${i}` });
    }
  }
  return { nodes, edges };
}
