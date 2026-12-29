import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RoadmapAttachmentViewerPanel } from './RoadmapAttachmentViewerPanel';

vi.mock('../../hooks/useAuth', () => {
  const user = { id: 'user' };
  return { useAuth: () => ({ user }) };
});
vi.mock('./xlsxPreview', () => ({
  columnIndexToLetters: () => 'A',
  parseXlsxWorkbook: vi.fn().mockResolvedValue([{ name: 'Sheet', colCount: 1, rows: [[{ value: 'Visible row' }]], truncated: false }]),
}));

const first = { id: 'first', fileName: 'first.xlsx', fileType: 'xlsx', sizeBytes: 100 } as const;
const second = { id: 'second', fileName: 'second.xlsx', fileType: 'xlsx', sizeBytes: 100 } as const;
const onSelect = vi.fn();
const onClose = vi.fn();

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('omits credentials for protocol-relative external spreadsheet URLs', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
  vi.stubGlobal('fetch', fetch);
  const getDownloadUrl = () => '//example.com/file.xlsx';
  render(<RoadmapAttachmentViewerPanel attachment={first as never} attachments={[first] as never} getDownloadUrl={getDownloadUrl} onSelect={onSelect} onClose={onClose} />);
  await waitFor(() => expect(fetch).toHaveBeenCalledWith('//example.com/file.xlsx', { credentials: 'omit' }));
});

it('clears the previous spreadsheet filter when switching attachments', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) }));
  const getDownloadUrl = () => '/file.xlsx';
  const props = { attachments: [first, second] as never, getDownloadUrl, onSelect, onClose };
  const { rerender } = render(<RoadmapAttachmentViewerPanel {...props} attachment={first as never} />);
  const input = await screen.findByPlaceholderText('Filter problems or topics...') as HTMLInputElement;
  fireEvent.change(input, { target: { value: 'no match' } });
  rerender(<RoadmapAttachmentViewerPanel {...props} attachment={second as never} />);
  await waitFor(() => expect((screen.getByPlaceholderText('Filter problems or topics...') as HTMLInputElement).value).toBe(''));
  expect(await screen.findByText('Visible row')).toBeTruthy();
});
