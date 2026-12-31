import { generatedRoadmapSchema } from '@roadcode/shared';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RoadmapPreviewEditor } from './RoadmapPreviewEditor';

afterEach(cleanup);

it('lets users remove individual recommendations or all recommendations before saving', () => {
  const draft = generatedRoadmapSchema.parse({ title: 'My roadmap', description: '', category: 'CS', sections: [{ title: 'Phase', topics: [{ title: 'Topic', recommendedResources: [{ title: 'First' }, { title: 'Second' }] }] }] });
  const onChange = vi.fn();
  render(<RoadmapPreviewEditor draft={draft} onChange={onChange} onSave={vi.fn()} onCancel={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Remove resource First' }));
  expect(onChange.mock.calls[0][0].sections[0].topics[0].recommendedResources.map((r: { title: string }) => r.title)).toEqual(['Second']);
  fireEvent.click(screen.getByRole('button', { name: 'Remove all 2 resources' }));
  expect(onChange.mock.calls[1][0].sections[0].topics[0].recommendedResources).toEqual([]);
});
