import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '../lib/api';
import { VisualRoadmapBuilderPage } from './VisualRoadmapBuilderPage';

vi.mock('../hooks/useToast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../lib/api', () => ({ apiRequest: vi.fn() }));

const graph = {
  nodes: [{ id: 'original', kind: 'PHASE', title: 'Original', x: 70, y: 70 }],
  edges: [],
};
const roadmap = {
  id: 'one', title: 'Original roadmap', description: '', category: 'CS',
  difficulty: 'BEGINNER', visibility: 'PRIVATE', sections: [], graphData: graph,
};

vi.mock('../components/roadmaps/VisualGraphBuilder', () => ({
  makeStarterGraph: () => ({ nodes: [{ id: 'starter', title: 'Starter' }], edges: [] }),
  VisualGraphBuilder: ({ nodes, onChange, onSave }: {
    nodes: Array<{ id: string; title: string }>;
    onChange: (value: { nodes: Array<{ id: string; title: string }>; edges: never[] }) => void;
    onSave: () => void;
  }) => (
    <div>
      <output data-testid="graph">{nodes.map((node) => node.title).join(',')}</output>
      <button onClick={() => onChange({ nodes: [{ id: 'edited', title: 'Unsaved edit' }], edges: [] })}>Edit graph</button>
      <button onClick={onSave}>Save graph</button>
    </div>
  ),
}));

function renderPage(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/roadmaps/one/graph']}>
        <Routes><Route path="/roadmaps/:id/graph" element={<VisualRoadmapBuilderPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('preserves unsaved graph edits when the roadmap refetches', async () => {
  vi.mocked(apiRequest).mockResolvedValue(roadmap);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderPage(client);
  await waitFor(() => expect(screen.getByTestId('graph').textContent).toBe('Original'));
  fireEvent.click(screen.getByRole('button', { name: 'Edit graph' }));
  await act(async () => {
    client.setQueryData(['roadmap', 'one'], { ...roadmap, title: 'Refetched roadmap', graphData: { ...graph, nodes: [{ ...graph.nodes[0], title: 'Refetched node' }] } });
  });
  await waitFor(() => expect(screen.getByText('Visual Graph Builder — Refetched roadmap')).toBeTruthy());
  expect(screen.getByTestId('graph').textContent).toBe('Unsaved edit');
});

it('does not offer a starter graph for saving when the existing roadmap fails to load', async () => {
  vi.mocked(apiRequest).mockRejectedValue(new Error('Could not load'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderPage(client);
  expect(await screen.findByText(/could not load roadmap graph/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save graph' })).toBeNull();
});
