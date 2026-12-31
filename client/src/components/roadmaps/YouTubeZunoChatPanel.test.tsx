import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { YouTubeZunoChatPanel } from './YouTubeZunoChatPanel';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('ignores an in-flight response after starting a new chat', async () => {
  let resolve!: (value: { conversationId: string; assistantMessage: { content: string } }) => void;
  vi.spyOn(api, 'apiRequest').mockImplementation(() => new Promise((done) => { resolve = done as typeof resolve; }));
  render(<YouTubeZunoChatPanel roadmapId="roadmap" roadmapTitle="Roadmap" activeVideoTitle="Video" />);
  fireEvent.click(screen.getByText(/Explain the key concepts/));
  fireEvent.click(screen.getByRole('button', { name: 'Clear Zuno AI chat' }));
  resolve({ conversationId: 'old', assistantMessage: { content: 'Old response' } });
  await waitFor(() => expect(screen.queryByText('Old response')).toBeNull());
  expect(screen.getByText(/not verified summaries/)).toBeTruthy();
});
