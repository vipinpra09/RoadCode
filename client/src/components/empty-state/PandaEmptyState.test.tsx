// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PandaEmptyState, type PandaEmptyStateType } from './index';

describe('PandaEmptyState', () => {
  afterEach(() => {
    cleanup();
  });

  const types: Array<{
    type: PandaEmptyStateType;
    title: string;
    expectedMood: string;
  }> = [
    { type: 'roadmaps', title: 'Your learning journey starts here.', expectedMood: 'sleep' },
    { type: 'tasks', title: 'Nothing on the checklist yet.', expectedMood: 'sleep' },
    { type: 'achievements', title: 'Your trophy shelf is empty.', expectedMood: 'sleep' },
    { type: 'activity', title: 'Your learning story begins today.', expectedMood: 'sleep' },
    { type: 'search', title: 'Hmm... where did everything go?', expectedMood: 'thinking' },
    { type: 'bookmarks', title: 'Nothing saved for later.', expectedMood: 'sleep' },
    { type: 'notifications', title: 'All quiet here!', expectedMood: 'sleep' },
    { type: 'generic', title: 'Nothing here just yet.', expectedMood: 'sleep' },
  ];

  it.each(types)(
    'renders "$type" empty state with default copy and "$expectedMood" mood',
    ({ type, title, expectedMood }) => {
      const { container } = render(<PandaEmptyState type={type} />);
      expect(screen.getByText(title)).toBeTruthy();
      expect(container.querySelector('[data-panda-type]')?.getAttribute('data-panda-type')).toBe(
        type,
      );
      expect(container.querySelector('[data-panda-mood]')?.getAttribute('data-panda-mood')).toBe(
        expectedMood,
      );
      expect(screen.getByRole('img')).toBeTruthy();
    },
  );

  it('wakes up on hover and returns to sleep on mouse leave', () => {
    const { container } = render(<PandaEmptyState type="roadmaps" />);
    const root = container.querySelector('[data-empty-state-type="roadmaps"]')!;
    const getMood = () =>
      container.querySelector('[data-panda-mood]')?.getAttribute('data-panda-mood');

    expect(getMood()).toBe('sleep');
    fireEvent.mouseEnter(root);
    expect(getMood()).toBe('wake');
    fireEvent.mouseLeave(root);
    expect(getMood()).toBe('sleep');
  });

  it('stays in thinking mood on hover for search empty state', () => {
    const { container } = render(<PandaEmptyState type="search" />);
    const root = container.querySelector('[data-empty-state-type="search"]')!;
    fireEvent.mouseEnter(root);
    expect(container.querySelector('[data-panda-mood]')?.getAttribute('data-panda-mood')).toBe(
      'thinking',
    );
  });

  it('switches to happy mood when celebrate prop is true', () => {
    const { container } = render(<PandaEmptyState type="tasks" celebrate />);
    expect(container.querySelector('[data-panda-mood]')?.getAttribute('data-panda-mood')).toBe(
      'happy',
    );
  });

  it('renders custom title, description, and invokes onAction on CTA click', () => {
    const onAction = vi.fn();
    render(
      <PandaEmptyState
        type="roadmaps"
        title="Custom Empty Title"
        description="Custom empty description."
        actionLabel="Explore Roadmaps"
        onAction={onAction}
      />,
    );

    expect(screen.getByText('Custom Empty Title')).toBeTruthy();
    expect(screen.getByText('Custom empty description.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Explore Roadmaps' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('renders custom action node when provided', () => {
    render(
      <PandaEmptyState
        type="bookmarks"
        action={<button type="button">Custom CTA</button>}
      />,
    );
    expect(screen.getByRole('button', { name: 'Custom CTA' })).toBeTruthy();
  });
});
