import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VisualGraphBuilder, makeStarterGraph } from './VisualGraphBuilder';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('keeps dragging the node to the canvas boundary from the middle of the node', () => {
  const graph = makeStarterGraph();
  const onChange = vi.fn();
  render(<VisualGraphBuilder {...graph} onChange={onChange} onSave={() => {}} />);
  const title = screen.getByText('Phase 1: Foundations');
  const node = title.parentElement!;
  const canvas = node.parentElement as HTMLDivElement;
  expect(canvas).toBeTruthy();
  vi.stubGlobal('PointerEvent', MouseEvent);
  fireEvent.pointerDown(node, { clientX: 220, clientY: 160 });
  fireEvent.pointerMove(canvas, { clientX: 1450, clientY: 160 });
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({
    nodes: expect.arrayContaining([expect.objectContaining({ id: 'n-phase-1', x: 1152 })]),
  }));
});
