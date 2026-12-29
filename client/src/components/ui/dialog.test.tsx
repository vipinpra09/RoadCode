import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { Dialog } from './dialog';

afterEach(cleanup);

it('closes only the topmost dialog on Escape', () => {
  const closedOuter = vi.fn();
  const closedInner = vi.fn();
  function Nested() {
    const [outer, setOuter] = useState(true);
    const [inner, setInner] = useState(true);
    return <>
      <Dialog open={outer} onClose={() => { closedOuter(); setOuter(false); }} title="Outer">Outer content</Dialog>
      <Dialog open={inner} onClose={() => { closedInner(); setInner(false); }} title="Inner">Inner content</Dialog>
    </>;
  }
  render(<Nested />);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(closedInner).toHaveBeenCalledTimes(1);
  expect(closedOuter).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: 'Outer' })).toBeTruthy();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(closedOuter).toHaveBeenCalledTimes(1);
});
