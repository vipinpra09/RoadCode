import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { GRAPHS_AND_DP_PATTERNS } from '../features/dsa-visualizer/engine/graphsAndDp';
import { DsaVisualizerPage } from './DsaVisualizerPage';

describe('DsaVisualizerPage pattern switching', () => {
  it('switches cleanly from Fast & Slow Pointers to other patterns without snapping back', () => {
    render(
      <MemoryRouter initialEntries={['/dsa-visualizer?pattern=fast-slow-pointers']}>
        <DsaVisualizerPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Fast & Slow Pointers' })).toBeTruthy();

    // Switch to Sliding Window
    fireEvent.click(screen.getByRole('button', { name: /Sliding Window/i }));
    expect(screen.getByRole('heading', { name: 'Sliding Window' })).toBeTruthy();

    // Switch to Dijkstra
    fireEvent.click(screen.getByRole('button', { name: /Dijkstra/i }));
    expect(screen.getByRole('heading', { name: 'Shortest Path (Dijkstra)' })).toBeTruthy();

    // Switch to 0/1 Knapsack DP
    fireEvent.click(screen.getByRole('button', { name: /0\/1 Knapsack DP/i }));
    expect(
      screen.getByRole('heading', { name: 'Dynamic Programming (0/1 Knapsack)' }),
    ).toBeTruthy();
  });

  it('dynamically reconstructs Dijkstra shortest paths of cost 13 and excludes cost-14 path', () => {
    const dijkstra = GRAPHS_AND_DP_PATTERNS.find((p) => p.id === 'shortest-path-dijkstra');
    expect(dijkstra).toBeDefined();
    const steps = dijkstra!.generateSteps();
    const finalStep = steps[steps.length - 1];

    expect(finalStep.explanation).toContain('Shortest distance from A to F is 13');
    expect(finalStep.explanation).toContain('A → C → E → F');
    expect(finalStep.explanation).toContain('A → C → B → D → E → F');
    expect(finalStep.explanation).not.toContain('A → C → B → D → F');
  });
});
