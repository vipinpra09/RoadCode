import { DsaPatternDefinition, PATTERN_CATEGORIES, PatternCategory } from '../types';
import { ARRAYS_AND_WINDOWS_PATTERNS } from './arraysAndWindows';
import { BONUS_PATTERNS } from './bonusPatterns';
import { GRAPHS_AND_DP_PATTERNS } from './graphsAndDp';
import { HEAPS_AND_MERGING_PATTERNS } from './heapsAndMerging';
import { LINKED_LISTS_AND_STACKS_PATTERNS } from './linkedListsAndStacks';
import { SEARCH_AND_INTERVALS_PATTERNS } from './searchAndIntervals';
import { TREES_AND_GRIDS_PATTERNS } from './treesAndGrids';

export const ALL_DSA_PATTERNS: DsaPatternDefinition[] = [
  ...ARRAYS_AND_WINDOWS_PATTERNS,
  ...SEARCH_AND_INTERVALS_PATTERNS,
  ...LINKED_LISTS_AND_STACKS_PATTERNS,
  ...HEAPS_AND_MERGING_PATTERNS,
  ...TREES_AND_GRIDS_PATTERNS,
  ...GRAPHS_AND_DP_PATTERNS,
  ...BONUS_PATTERNS,
];

export const DSA_PATTERNS_BY_ID: Record<string, DsaPatternDefinition> = Object.fromEntries(
  ALL_DSA_PATTERNS.map((p) => [p.id, p]),
);

export const DSA_PATTERN_GROUPS: Array<{
  category: PatternCategory;
  patterns: DsaPatternDefinition[];
}> = PATTERN_CATEGORIES.map((category) => ({
  category,
  patterns: ALL_DSA_PATTERNS.filter((p) => p.category === category),
}));

export function getDsaPattern(id?: string | null): DsaPatternDefinition {
  if (id && Object.hasOwn(DSA_PATTERNS_BY_ID, id)) return DSA_PATTERNS_BY_ID[id];
  return ALL_DSA_PATTERNS[0];
}
