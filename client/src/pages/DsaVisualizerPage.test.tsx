import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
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
});
