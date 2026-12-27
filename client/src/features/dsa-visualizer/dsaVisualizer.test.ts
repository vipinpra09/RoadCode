import { describe, expect, it } from 'vitest';
import {
  ALL_DSA_PATTERNS,
  DSA_PATTERN_GROUPS,
  getDsaPattern,
} from './engine/registry';

describe('DSA Pattern Visualizer engine', () => {
  it('registers all 30 unique DSA patterns across 6 groups', () => {
    expect(ALL_DSA_PATTERNS).toHaveLength(30);
    expect(DSA_PATTERN_GROUPS).toHaveLength(6);

    const ids = new Set(ALL_DSA_PATTERNS.map((p) => p.id));
    expect(ids.size).toBe(30);

    for (const group of DSA_PATTERN_GROUPS) {
      expect(group.patterns).toHaveLength(5);
    }
  });

  it('generates valid step-by-step traces for every pattern', () => {
    for (const pattern of ALL_DSA_PATTERNS) {
      const steps = pattern.generateSteps(pattern.inputConfig?.defaultValue, pattern.modes?.[0]?.id);
      expect(steps.length, `${pattern.id} should produce at least 2 steps`).toBeGreaterThanOrEqual(2);

      for (const step of steps) {
        expect(step.title.trim().length).toBeGreaterThan(0);
        expect(step.explanation.trim().length).toBeGreaterThan(0);
        expect(step.activeLine).toBeGreaterThanOrEqual(0);
        expect(step.activeLine).toBeLessThan(pattern.pseudocode.length);
        expect(step.visual).toBeDefined();
      }
    }
  });

  it('supports all traversal modes for Binary Tree Traversal', () => {
    const tree = getDsaPattern('tree-traversal');
    const modes = ['bfs', 'preorder', 'inorder', 'postorder'] as const;
    const expectedOrders: Record<(typeof modes)[number], string> = {
      bfs: '1,2,3,4,5,6,7',
      preorder: '1,2,4,5,3,6,7',
      inorder: '4,2,5,1,6,3,7',
      postorder: '4,5,2,6,7,3,1',
    };

    for (const m of modes) {
      const steps = tree.generateSteps(undefined, m);
      const last = steps[steps.length - 1];
      expect(last.variables.result).toBe(expectedOrders[m]);
    }
  });

  it('computes accurate results with custom inputs', () => {
    const prefix = getDsaPattern('prefix-sum');
    const prefixSteps = prefix.generateSteps('2,4,6,8 | 1,3');
    expect(prefixSteps[prefixSteps.length - 1].variables.answer).toBe(18);

    const twoPtr = getDsaPattern('two-pointers');
    const twoPtrSteps = twoPtr.generateSteps('1,2,5,9,12 | 14');
    expect(twoPtrSteps[twoPtrSteps.length - 1].variables.result).toBe('[1, 4]');

    const win = getDsaPattern('sliding-window');
    const winSteps = win.generateSteps('1,10,2,3,4 | 2');
    expect(winSteps[winSteps.length - 1].variables.bestSum).toBe(12);

    const xor = getDsaPattern('bit-manipulation');
    const xorSteps = xor.generateSteps('9,3,7,3,9');
    expect(xorSteps[xorSteps.length - 1].variables.result).toBe(7);

    const bsearch = getDsaPattern('modified-binary-search');
    const bsearchSteps = bsearch.generateSteps('6,7,8,1,2,3,4,5 | 2');
    expect(bsearchSteps[bsearchSteps.length - 1].variables.result).toBe(4);
  });

  it.each([
    ['prefix-sum', '1,2,3 | 0.5,2'],
    ['sliding-window', '1,2,3 | 1.5'],
    ['top-k-elements', '1,2,3 | 1.5'],
    ['modified-binary-search', '3,3,1,3 | 1'],
    ['two-pointers', '3,2,1 | 6'],
    ['cyclic-sort', '1,1,3'],
    ['bit-manipulation', '1,256,1'],
    ['dutch-national-flag', '0,-1,2'],
  ])('rejects invalid input for %s', (pattern, input) => {
    expect(getDsaPattern(pattern).id).toBe(pattern);
    expect(() => getDsaPattern(pattern).generateSteps(input)).toThrow();
  });

  it('falls back to the first pattern when id is unknown', () => {
    for (const key of ['non-existent', 'constructor', '__proto__', 'toString']) {
      expect(getDsaPattern(key).id).toBe(ALL_DSA_PATTERNS[0].id);
    }
  });
});
