import { z } from 'zod';

export const NOTE_CATEGORIES = [
  'Sheets',
  'COA',
  'CN',
  'OS',
  'DS',
  'DAA',
  'DBMS',
  'OOP',
  'SE',
  'TOC',
  'CD',
  'AI & ML',
  'Web Dev',
  'System Design',
  'Discrete Math',
  'Aptitude',
  'General',
] as const;

export type NoteCategory = (typeof NOTE_CATEGORIES)[number];

export const NOTE_CATEGORY_LABELS: Record<string, string> = {
  Sheets: 'Excel Study Sheets (.xlsx)',
  COA: 'Computer Organization & Architecture',
  CN: 'Computer Networks',
  OS: 'Operating Systems',
  DS: 'Data Structures',
  DAA: 'Design & Analysis of Algorithms',
  DBMS: 'Database Management Systems',
  OOP: 'Object-Oriented Programming',
  SE: 'Software Engineering',
  TOC: 'Theory of Computation',
  CD: 'Compiler Design',
  'AI & ML': 'AI & Machine Learning',
  'Web Dev': 'Web Development',
  'System Design': 'System Design',
  'Discrete Math': 'Discrete Mathematics',
  Aptitude: 'Aptitude & Reasoning',
  General: 'General Notes',
};

export function inferNoteCategoryFromName(name: string): NoteCategory {
  const s = name.toLowerCase();
  if (/\.xlsx$|sheet|tracker|blind[\s_-]*75|neetcode|grind[\s_-]*75|striver/.test(s)) return 'Sheets';
  if (/\bcoa\b|computer[\s_-]*organization|computer[\s_-]*architecture/.test(s)) return 'COA';
  if (/\bcn\b|computer[\s_-]*network|networking|\btcp\b|\bosi\b/.test(s)) return 'CN';
  if (/\bos\b|operating[\s_-]*system/.test(s)) return 'OS';
  if (/\bdsa\b|data[\s_-]*structure|\bds\b/.test(s)) return 'DS';
  if (/\bdaa\b|algorithm/.test(s)) return 'DAA';
  if (/\bdbms\b|\bsql\b|database/.test(s)) return 'DBMS';
  if (/\boops?\b|object[\s_-]*oriented/.test(s)) return 'OOP';
  if (/\bse\b|software[\s_-]*eng/.test(s)) return 'SE';
  if (/\btoc\b|automata|theory[\s_-]*of[\s_-]*computation/.test(s)) return 'TOC';
  if (/\bcd\b|compiler/.test(s)) return 'CD';
  if (/\bai\b|\bml\b|machine[\s_-]*learning|deep[\s_-]*learning/.test(s)) return 'AI & ML';
  if (/web[\s_-]*dev|html|css|javascript|react|node/.test(s)) return 'Web Dev';
  if (/system[\s_-]*design|lld|hld/.test(s)) return 'System Design';
  if (/discrete[\s_-]*math|graph[\s_-]*theory/.test(s)) return 'Discrete Math';
  if (/aptitude|reasoning/.test(s)) return 'Aptitude';
  return 'General';
}

export const updateNoteSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200).optional(),
  description: z.string().trim().max(10000).optional(),
  category: z.string().trim().min(1, 'Category is required').max(60).optional(),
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
