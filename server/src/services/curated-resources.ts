import type { ResourceType } from '@roadcode/shared';

export interface CuratedPublicResource {
  id: string;
  userId: string;
  roadmapId: null;
  topicId: null;
  title: string;
  url: string;
  description: string;
  type: ResourceType;
  visibility: 'PUBLIC';
  notes: string;
  verified: boolean;
  createdAt: Date;
  updatedAt: Date;
  ownerUsername: string;
  isOwner: false;
  roadmap: null;
  topic: null;
}

const CURATED_CREATED_AT = new Date('2026-12-16T00:00:00.000Z');

export const CURATED_PUBLIC_SHEETS = [
  {
    id: '20000000-0000-4000-8000-000000000101',
    title: 'Striver A2Z DSA Sheet (.xlsx)',
    description:
      'Downloadable Excel (.xlsx) tracker covering Striver A2Z DSA steps from basics & arrays to graphs, DP, and tries with patterns and practice links.',
    category: 'Sheets',
    fileName: 'striver-a2z-dsa-sheet.xlsx',
    fileKey: 'curated/striver-a2z-dsa-sheet.xlsx',
    fileUrl: '/resources/dsa/striver-a2z-dsa-sheet.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sizeBytes: 0,
    downloadCount: 0,
    visibility: 'PUBLIC' as const,
    createdAt: CURATED_CREATED_AT.toISOString(),
    updatedAt: CURATED_CREATED_AT.toISOString(),
    ownerUsername: 'roadcode_curated',
  },
  {
    id: '20000000-0000-4000-8000-000000000102',
    title: 'Striver SDE Sheet (.xlsx)',
    description:
      'Downloadable Excel (.xlsx) 30-day SDE interview preparation sheet with high-frequency problems and LeetCode/GFG links.',
    category: 'Sheets',
    fileName: 'striver-sde-sheet.xlsx',
    fileKey: 'curated/striver-sde-sheet.xlsx',
    fileUrl: '/resources/dsa/striver-sde-sheet.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sizeBytes: 0,
    downloadCount: 0,
    visibility: 'PUBLIC' as const,
    createdAt: CURATED_CREATED_AT.toISOString(),
    updatedAt: CURATED_CREATED_AT.toISOString(),
    ownerUsername: 'roadcode_curated',
  },
  {
    id: '20000000-0000-4000-8000-000000000103',
    title: 'NeetCode 150 Tracker (.xlsx)',
    description:
      'Downloadable Excel (.xlsx) sheet organized across all 18 NeetCode 150 patterns (Arrays, Two Pointers, Sliding Window, Trees, Graphs, DP).',
    category: 'Sheets',
    fileName: 'neetcode-150.xlsx',
    fileKey: 'curated/neetcode-150.xlsx',
    fileUrl: '/resources/dsa/neetcode-150.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sizeBytes: 0,
    downloadCount: 0,
    visibility: 'PUBLIC' as const,
    createdAt: CURATED_CREATED_AT.toISOString(),
    updatedAt: CURATED_CREATED_AT.toISOString(),
    ownerUsername: 'roadcode_curated',
  },
  {
    id: '20000000-0000-4000-8000-000000000104',
    title: 'Blind 75 Essentials (.xlsx)',
    description:
      'Downloadable Excel (.xlsx) checklist of the classic Blind 75 coding interview problems for rapid revision.',
    category: 'Sheets',
    fileName: 'blind-75.xlsx',
    fileKey: 'curated/blind-75.xlsx',
    fileUrl: '/resources/dsa/blind-75.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sizeBytes: 0,
    downloadCount: 0,
    visibility: 'PUBLIC' as const,
    createdAt: CURATED_CREATED_AT.toISOString(),
    updatedAt: CURATED_CREATED_AT.toISOString(),
    ownerUsername: 'roadcode_curated',
  },
  {
    id: '20000000-0000-4000-8000-000000000105',
    title: 'Grind 75 Weekly Schedule (.xlsx)',
    description:
      'Downloadable Excel (.xlsx) week-by-week Grind 75 study schedule with estimated minutes per problem and LeetCode links.',
    category: 'Sheets',
    fileName: 'grind-75.xlsx',
    fileKey: 'curated/grind-75.xlsx',
    fileUrl: '/resources/dsa/grind-75.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sizeBytes: 0,
    downloadCount: 0,
    visibility: 'PUBLIC' as const,
    createdAt: CURATED_CREATED_AT.toISOString(),
    updatedAt: CURATED_CREATED_AT.toISOString(),
    ownerUsername: 'roadcode_curated',
  },
  {
    id: '20000000-0000-4000-8000-000000000106',
    title: 'Love Babbar 450 DSA Sheet (.xlsx)',
    description:
      'Downloadable Excel (.xlsx) placement-focused DSA sheet covering Arrays, Matrix, Strings, Trees, Graphs, Backtracking, and DP.',
    category: 'Sheets',
    fileName: 'love-babbar-450.xlsx',
    fileKey: 'curated/love-babbar-450.xlsx',
    fileUrl: '/resources/dsa/love-babbar-450.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sizeBytes: 0,
    downloadCount: 0,
    visibility: 'PUBLIC' as const,
    createdAt: CURATED_CREATED_AT.toISOString(),
    updatedAt: CURATED_CREATED_AT.toISOString(),
    ownerUsername: 'roadcode_curated',
  },
];

export const CURATED_PUBLIC_RESOURCES: CuratedPublicResource[] = [
  {
    id: '10000000-0000-4000-8000-000000000107',
    userId: '00000000-0000-4000-8000-000000000000',
    roadmapId: null,
    topicId: null,
    title: 'DSA Patterns & Complexity Cheatsheet (.md Docs)',
    url: '/resources/dsa/dsa-patterns-cheatsheet.md',
    description:
      'Downloadable Markdown documentation summarizing 10 core interview patterns, problem triggers, complexities, and input-size targets.',
    type: 'DOCUMENTATION',
    visibility: 'PUBLIC',
    notes: '',
    verified: true,
    createdAt: CURATED_CREATED_AT,
    updatedAt: CURATED_CREATED_AT,
    ownerUsername: 'roadcode_curated',
    isOwner: false,
    roadmap: null,
    topic: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000108',
    userId: '00000000-0000-4000-8000-000000000000',
    roadmapId: null,
    topicId: null,
    title: 'Striver A2Z & NeetCode 150 Study Guide (.md Docs)',
    url: '/resources/dsa/striver-a2z-neetcode-guide.md',
    description:
      'Downloadable 12-week Markdown study guide pairing Striver A2Z, NeetCode 150, and Blind 75 for structured interview prep.',
    type: 'DOCUMENTATION',
    visibility: 'PUBLIC',
    notes: '',
    verified: true,
    createdAt: CURATED_CREATED_AT,
    updatedAt: CURATED_CREATED_AT,
    ownerUsername: 'roadcode_curated',
    isOwner: false,
    roadmap: null,
    topic: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000109',
    userId: '00000000-0000-4000-8000-000000000000',
    roadmapId: null,
    topicId: null,
    title: "Competitive Programmer's Handbook (Official PDF)",
    url: 'https://cses.fi/book/book.pdf',
    description:
      'Free official PDF textbook by Antti Laaksonen covering algorithms, data structures, dynamic programming, graphs, and competitive math.',
    type: 'BOOK',
    visibility: 'PUBLIC',
    notes: '',
    verified: true,
    createdAt: CURATED_CREATED_AT,
    updatedAt: CURATED_CREATED_AT,
    ownerUsername: 'roadcode_curated',
    isOwner: false,
    roadmap: null,
    topic: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000110',
    userId: '00000000-0000-4000-8000-000000000000',
    roadmapId: null,
    topicId: null,
    title: 'CP-Algorithms Documentation',
    url: 'https://cp-algorithms.com/',
    description:
      'Comprehensive algorithmic documentation and C++ implementations for graphs, strings, trees, DP, and number theory.',
    type: 'DOCUMENTATION',
    visibility: 'PUBLIC',
    notes: '',
    verified: true,
    createdAt: CURATED_CREATED_AT,
    updatedAt: CURATED_CREATED_AT,
    ownerUsername: 'roadcode_curated',
    isOwner: false,
    roadmap: null,
    topic: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000111',
    userId: '00000000-0000-4000-8000-000000000000',
    roadmapId: null,
    topicId: null,
    title: 'USACO Guide — Structured DSA Roadmap',
    url: 'https://usaco.guide/',
    description:
      'Free organized DSA & competitive programming curriculum from Bronze fundamentals to Platinum advanced topics.',
    type: 'COURSE',
    visibility: 'PUBLIC',
    notes: '',
    verified: true,
    createdAt: CURATED_CREATED_AT,
    updatedAt: CURATED_CREATED_AT,
    ownerUsername: 'roadcode_curated',
    isOwner: false,
    roadmap: null,
    topic: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000112',
    userId: '00000000-0000-4000-8000-000000000000',
    roadmapId: null,
    topicId: null,
    title: 'CSES Problem Set (400 Algorithmic Problems)',
    url: 'https://cses.fi/problemset/',
    description:
      'High-signal problem set for mastering sorting, searching, dynamic programming, graph algorithms, range queries, and trees.',
    type: 'OTHER',
    visibility: 'PUBLIC',
    notes: '',
    verified: true,
    createdAt: CURATED_CREATED_AT,
    updatedAt: CURATED_CREATED_AT,
    ownerUsername: 'roadcode_curated',
    isOwner: false,
    roadmap: null,
    topic: null,
  },
  {
    id: '10000000-0000-4000-8000-000000000113',
    userId: '00000000-0000-4000-8000-000000000000',
    roadmapId: null,
    topicId: null,
    title: 'VisuAlgo — Algorithm Visualizer',
    url: 'https://visualgo.net/en',
    description:
      'Interactive step-by-step visualization of sorting, linked lists, BSTs, heaps, graphs, and shortest-path algorithms.',
    type: 'OTHER',
    visibility: 'PUBLIC',
    notes: '',
    verified: true,
    createdAt: CURATED_CREATED_AT,
    updatedAt: CURATED_CREATED_AT,
    ownerUsername: 'roadcode_curated',
    isOwner: false,
    roadmap: null,
    topic: null,
  },
];
