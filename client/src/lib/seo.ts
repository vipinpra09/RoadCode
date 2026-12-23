import { NOTE_CATEGORIES, NOTE_CATEGORY_LABELS } from '@roadcode/shared';

export const SITE_URL = 'https://roadcode.xyz';

export interface NoteSubjectSeo {
  slug: string;
  category: string;
  label: string;
  h1: string;
  title: string;
  description: string;
  topicsSummary: string;
}

const SUBJECT_SEO_BY_SLUG: Record<string, NoteSubjectSeo> = {
  sheets: {
    slug: 'sheets',
    category: 'Sheets',
    label: 'Excel Study Sheets (.xlsx)',
    h1: 'Excel Study Sheets (.xlsx) — Striver, NeetCode & Blind 75',
    title: 'Excel Study Sheets (.xlsx) — DSA Trackers | RoadCode',
    description:
      'Download free Excel (.xlsx) DSA tracker sheets including Striver A2Z, Striver SDE, NeetCode 150, Blind 75, Grind 75, and Love Babbar 450 on RoadCode.',
    topicsSummary:
      'Includes Striver A2Z DSA Sheet, Striver SDE Sheet, NeetCode 150, Blind 75, Grind 75, and Love Babbar 450 in .xlsx format.',
  },
  ds: {
    slug: 'ds',
    category: 'DS',
    label: 'Data Structures',
    h1: 'Data Structures (DS) Notes PDF & Study Guide',
    title: 'Data Structures (DS) Notes PDF — Free Study Notes | RoadCode',
    description:
      'Download free Data Structures (DS) PDF notes covering arrays, linked lists, stacks, queues, trees, BST, graphs, heaps, and hashing.',
    topicsSummary:
      'Covers arrays, linked lists, stacks, queues, recursion, binary trees, AVL & BST, heaps, graphs (BFS/DFS), and hashing.',
  },
  coa: {
    slug: 'coa',
    category: 'COA',
    label: 'Computer Organization & Architecture',
    h1: 'Computer Organization & Architecture (COA) Notes PDF',
    title: 'COA Notes PDF — Computer Organization & Architecture | RoadCode',
    description:
      'Free Computer Organization & Architecture (COA) PDF notes covering number systems, ALU, ISA, pipelining, cache memory, virtual memory, and I/O.',
    topicsSummary:
      'Covers digital logic, instruction set architecture (ISA), addressing modes, CPU pipelining & hazards, cache mapping, virtual memory, and I/O organization.',
  },
  cn: {
    slug: 'cn',
    category: 'CN',
    label: 'Computer Networks',
    h1: 'Computer Networks (CN) Notes PDF',
    title: 'Computer Networks (CN) Notes PDF — OSI, TCP/IP & Routing | RoadCode',
    description:
      'Download free Computer Networks (CN) PDF notes on OSI & TCP/IP models, framing, MAC, IPv4/IPv6 subnetting, routing, TCP congestion control, and HTTP/DNS.',
    topicsSummary:
      'Covers OSI & TCP/IP layers, data link framing & error detection, IP addressing & subnetting, routing algorithms, TCP/UDP, and application protocols.',
  },
  os: {
    slug: 'os',
    category: 'OS',
    label: 'Operating Systems',
    h1: 'Operating Systems (OS) Notes PDF',
    title: 'Operating Systems (OS) Notes PDF — Scheduling, Deadlocks & Memory | RoadCode',
    description:
      'Free Operating Systems (OS) PDF notes covering processes, threads, CPU scheduling, synchronization, deadlocks, paging, virtual memory, and file systems.',
    topicsSummary:
      'Covers process states, CPU scheduling algorithms, semaphores & mutexes, deadlock avoidance, paging, segmentation, page replacement, and disk scheduling.',
  },
  daa: {
    slug: 'daa',
    category: 'DAA',
    label: 'Design & Analysis of Algorithms',
    h1: 'Design & Analysis of Algorithms (DAA) Notes PDF',
    title: 'DAA Notes PDF — Algorithms, DP, Greedy & Graph Theory | RoadCode',
    description:
      'Download free DAA PDF notes on asymptotic complexity, divide and conquer, greedy algorithms, dynamic programming, backtracking, and NP-completeness.',
    topicsSummary:
      'Covers Big-O notation, recurrence relations, divide & conquer, greedy methods, dynamic programming, shortest paths, MST, and NP-completeness.',
  },
  dbms: {
    slug: 'dbms',
    category: 'DBMS',
    label: 'Database Management Systems',
    h1: 'Database Management Systems (DBMS) Notes PDF',
    title: 'DBMS Notes PDF — ER Model, SQL, Normalization & Transactions | RoadCode',
    description:
      'Free DBMS PDF notes covering ER diagrams, relational algebra, SQL queries, normalization (1NF–BCNF), indexing, B+ trees, transactions, and ACID.',
    topicsSummary:
      'Covers ER modeling, relational algebra, SQL, functional dependencies, normalization, B/B+ tree indexing, concurrency control, and ACID recovery.',
  },
  oop: {
    slug: 'oop',
    category: 'OOP',
    label: 'Object-Oriented Programming',
    h1: 'Object-Oriented Programming (OOP) Notes PDF',
    title: 'OOP Notes PDF — Encapsulation, Inheritance & Polymorphism | RoadCode',
    description:
      'Download free OOP PDF notes covering classes, objects, encapsulation, inheritance, polymorphism, abstraction, SOLID principles, and design patterns.',
    topicsSummary:
      'Covers classes & objects, abstraction, encapsulation, inheritance, runtime polymorphism, interfaces, SOLID principles, and core design patterns.',
  },
  se: {
    slug: 'se',
    category: 'SE',
    label: 'Software Engineering',
    h1: 'Software Engineering (SE) Notes PDF',
    title: 'Software Engineering (SE) Notes PDF — SDLC, Agile & Testing | RoadCode',
    description:
      'Free Software Engineering (SE) PDF notes covering SDLC models, Agile/Scrum, requirements engineering, UML diagrams, software testing, and maintenance.',
    topicsSummary:
      'Covers Waterfall & Agile SDLC, SRS, UML modeling, architectural patterns, unit/integration testing, and software quality metrics.',
  },
  toc: {
    slug: 'toc',
    category: 'TOC',
    label: 'Theory of Computation',
    h1: 'Theory of Computation (TOC) Notes PDF',
    title: 'TOC Notes PDF — Automata, CFG, PDA & Turing Machines | RoadCode',
    description:
      'Download free Theory of Computation (TOC) PDF notes on DFA, NFA, regular expressions, context-free grammars, pushdown automata, and Turing machines.',
    topicsSummary:
      'Covers finite automata (DFA/NFA), regular languages, pumping lemma, context-free grammars, pushdown automata, Turing machines, and decidability.',
  },
  cd: {
    slug: 'cd',
    category: 'CD',
    label: 'Compiler Design',
    h1: 'Compiler Design (CD) Notes PDF',
    title: 'Compiler Design (CD) Notes PDF — Lexing, Parsing & Code Gen | RoadCode',
    description:
      'Free Compiler Design (CD) PDF notes covering lexical analysis, LL(1) & LR parsing, syntax-directed translation, intermediate code, and optimization.',
    topicsSummary:
      'Covers compiler phases, lexical analysis, top-down & bottom-up parsing, symbol tables, three-address code, and code optimization.',
  },
  'ai-ml': {
    slug: 'ai-ml',
    category: 'AI & ML',
    label: 'AI & Machine Learning',
    h1: 'AI & Machine Learning Notes PDF',
    title: 'AI & Machine Learning Notes PDF — ML, Deep Learning & Search | RoadCode',
    description:
      'Download free AI & Machine Learning PDF notes on supervised/unsupervised learning, regression, neural networks, search algorithms, and evaluation.',
    topicsSummary:
      'Covers search heuristics, regression, classification, decision trees, clustering, neural networks, gradient descent, and model evaluation.',
  },
  'web-dev': {
    slug: 'web-dev',
    category: 'Web Dev',
    label: 'Web Development',
    h1: 'Web Development Notes PDF',
    title: 'Web Development Notes PDF — HTML, CSS, JS, React & APIs | RoadCode',
    description:
      'Free Web Development PDF notes covering HTML5, CSS3, modern JavaScript, TypeScript, React, Node.js, REST APIs, and web security fundamentals.',
    topicsSummary:
      'Covers semantic HTML, responsive CSS, JavaScript/TypeScript, React components, REST/HTTP, authentication, and full-stack architecture.',
  },
  'system-design': {
    slug: 'system-design',
    category: 'System Design',
    label: 'System Design',
    h1: 'System Design Notes PDF (HLD & LLD)',
    title: 'System Design Notes PDF — Scalability, Caching & Microservices | RoadCode',
    description:
      'Download free System Design PDF notes covering load balancing, caching, database sharding, CAP theorem, message queues, and LLD/HLD case studies.',
    topicsSummary:
      'Covers horizontal scaling, load balancers, CDNs, Redis caching, consistent hashing, database replication/sharding, and distributed queues.',
  },
  'discrete-math': {
    slug: 'discrete-math',
    category: 'Discrete Math',
    label: 'Discrete Mathematics',
    h1: 'Discrete Mathematics Notes PDF',
    title: 'Discrete Mathematics Notes PDF — Logic, Graphs & Combinatorics | RoadCode',
    description:
      'Free Discrete Mathematics PDF notes covering propositional logic, sets, relations, functions, graph theory, combinatorics, and recurrence relations.',
    topicsSummary:
      'Covers propositional & predicate logic, set theory, posets & lattices, combinatorics, graph theory, and algebraic structures.',
  },
  aptitude: {
    slug: 'aptitude',
    category: 'Aptitude',
    label: 'Aptitude & Reasoning',
    h1: 'Aptitude & Reasoning Notes PDF',
    title: 'Aptitude & Logical Reasoning Notes PDF for Placements | RoadCode',
    description:
      'Download free Quantitative Aptitude and Logical Reasoning PDF notes for campus placements, GATE, and technical interviews.',
    topicsSummary:
      'Covers percentages, permutations & combinations, probability, time & work, data interpretation, and logical reasoning.',
  },
  general: {
    slug: 'general',
    category: 'General',
    label: 'General Notes',
    h1: 'General CS & Study Notes PDF',
    title: 'General Computer Science Study Notes PDF | RoadCode',
    description:
      'Download free computer science and technology study notes, cheat sheets, and quick reference PDFs on RoadCode.',
    topicsSummary:
      'Covers cross-disciplinary computer science cheat sheets, interview prep guides, and technical reference PDFs.',
  },
};

export const NOTE_SUBJECT_LIST: NoteSubjectSeo[] = NOTE_CATEGORIES.map((cat) => {
  const slug = categoryToSlug(cat);
  return (
    SUBJECT_SEO_BY_SLUG[slug] ?? {
      slug,
      category: cat,
      label: NOTE_CATEGORY_LABELS[cat] || cat,
      h1: `${NOTE_CATEGORY_LABELS[cat] || cat} (${cat}) Notes PDF`,
      title: `${NOTE_CATEGORY_LABELS[cat] || cat} (${cat}) Notes PDF | RoadCode`,
      description: `Download free ${NOTE_CATEGORY_LABELS[cat] || cat} (${cat}) PDF study notes on RoadCode.`,
      topicsSummary: '',
    }
  );
});

export function categoryToSlug(category: string): string {
  return category
    .trim()
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function slugToCategory(slug?: string): string | null {
  if (!slug) return null;
  const normalized = slug.trim().toLowerCase();
  const direct = SUBJECT_SEO_BY_SLUG[normalized];
  if (direct) return direct.category;
  const matched = NOTE_CATEGORIES.find((cat) => categoryToSlug(cat) === normalized);
  return matched ?? null;
}

export function getNoteSubjectSeo(categoryOrSlug?: string | null): NoteSubjectSeo | null {
  if (!categoryOrSlug || categoryOrSlug.toUpperCase() === 'ALL') return null;
  const slug = categoryToSlug(categoryOrSlug);
  return (
    SUBJECT_SEO_BY_SLUG[slug] ?? {
      slug,
      category: categoryOrSlug,
      label: NOTE_CATEGORY_LABELS[categoryOrSlug] || categoryOrSlug,
      h1: `${NOTE_CATEGORY_LABELS[categoryOrSlug] || categoryOrSlug} Notes PDF`,
      title: `${NOTE_CATEGORY_LABELS[categoryOrSlug] || categoryOrSlug} Notes PDF | RoadCode`,
      description: `Download free ${NOTE_CATEGORY_LABELS[categoryOrSlug] || categoryOrSlug} PDF study notes on RoadCode.`,
      topicsSummary: '',
    }
  );
}
