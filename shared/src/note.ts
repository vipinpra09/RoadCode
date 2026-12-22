import { z } from 'zod';

export const updateNoteSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200).optional(),
  description: z.string().trim().max(10000).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).optional(),
});

export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;

export interface NoteItem {
  id: string;
  title: string;
  description: string;
  category: string;
  fileName: string;
  fileKey: string;
  fileUrl: string;
  mimeType: string;
  sizeBytes: number;
  downloadCount: number;
  visibility: 'PUBLIC' | 'PRIVATE';
  createdAt: string;
  updatedAt: string;
  ownerUsername?: string;
}
