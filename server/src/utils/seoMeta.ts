export interface PageSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  robots?: string;
  status?: number;
  ogImage?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

const SITE_URL = 'https://roadcode.xyz';

const STATIC_ROUTE_SEO: Record<string, PageSeoMeta> = {
  '/explore': {
    title: 'Explore CS, DSA, COA & Tech Roadmaps | RoadCode',
    description:
      'Browse free structured roadmaps for Data Structures & Algorithms (DSA), Computer Organization & Architecture (COA), OS, DBMS, AI/ML, and System Design on RoadCode.',
    canonicalPath: '/explore',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Explore CS, DSA, COA & Tech Roadmaps | RoadCode',
        description:
          'Browse free structured roadmaps for Data Structures & Algorithms (DSA), Computer Organization & Architecture (COA), OS, DBMS, AI/ML, and System Design on RoadCode.',
        url: `${SITE_URL}/explore`,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Explore Roadmaps', item: `${SITE_URL}/explore` },
        ],
      },
    ],
  },
  '/dsa-visualizer': {
    title: 'DSA Pattern Visualizer — 30 Interactive Algorithm Animations | RoadCode',
    description:
      'Visualize all 30 core DSA coding interview patterns step-by-step with synchronized pseudocode and live state: Two Pointers, Sliding Window, Dutch National Flag, Kadane’s, Binary Search, Monotonic Stack, Merge Sort, Trees, Graphs, Dijkstra, Trie, Union-Find, 0/1 Knapsack, and LCS DP.',
    canonicalPath: '/dsa-visualizer',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: 'DSA Pattern Visualizer — 30 Interactive Algorithm Animations',
        description:
          'Interactive step-by-step visualizer covering 30 core Data Structures & Algorithms interview patterns.',
        url: `${SITE_URL}/dsa-visualizer`,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'DSA Pattern Visualizer', item: `${SITE_URL}/dsa-visualizer` },
        ],
      },
    ],
  },
  '/study-material': {
    title: 'Study Material — Free CS, DS, COA, Tech PDFs & Excel Sheets | RoadCode',
    description:
      'Download free computer science and technology PDF study material and Excel (.xlsx) DSA sheets for Data Structures (DS), COA, OS, CN, DBMS, DAA, and System Design on RoadCode.',
    canonicalPath: '/study-material',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Study Material — Free CS, DS, COA, Tech PDFs & Excel Sheets | RoadCode',
        description:
          'Download free computer science and technology PDF study material and Excel (.xlsx) DSA sheets for Data Structures (DS), COA, OS, CN, DBMS, DAA, and System Design on RoadCode.',
        url: `${SITE_URL}/study-material`,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Study Material', item: `${SITE_URL}/study-material` },
        ],
      },
    ],
  },
  '/notes': {
    title: 'Study Material — Free CS, DS, COA, Tech PDFs & Excel Sheets | RoadCode',
    description:
      'Download free computer science and technology PDF study material and Excel (.xlsx) DSA sheets for Data Structures (DS), COA, OS, CN, DBMS, DAA, and System Design on RoadCode.',
    canonicalPath: '/study-material',
    robots: 'index, follow',
  },
  '/company-packs': {
    title: 'Company Packs — Free Company-Wise Interview Questions PDF | RoadCode',
    description:
      'Download free company-wise interview question PDF packs for Google, Amazon, Microsoft, Meta, Flipkart, and the top 50 tech companies on RoadCode.',
    canonicalPath: '/company-packs',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Company Packs — Free Company-Wise Interview Questions PDF | RoadCode',
        description:
          'Download free company-wise interview question PDF packs for Google, Amazon, Microsoft, Meta, Flipkart, and the top 50 tech companies on RoadCode.',
        url: `${SITE_URL}/company-packs`,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Company Packs', item: `${SITE_URL}/company-packs` },
        ],
      },
    ],
  },
  '/jobs': {
    title: 'Latest Tech Jobs — Recently Released Engineering & Developer Roles | RoadCode',
    description:
      'Browse recently released software engineering, frontend, backend, AI/ML, DevOps, and remote tech jobs with direct application links.',
    canonicalPath: '/jobs',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Latest Tech Jobs — Recently Released Engineering & Developer Roles | RoadCode',
        description:
          'Browse recently released software engineering, frontend, backend, AI/ML, DevOps, and remote tech jobs with direct application links.',
        url: `${SITE_URL}/jobs`,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Latest Tech Jobs', item: `${SITE_URL}/jobs` },
        ],
      },
    ],
  },
  '/docs': {
    title: 'Documentation — RoadCode Guides & Help',
    description:
      'Learn how to create learning roadmaps, import DSA/CS curricula, download free DS & COA PDF notes, and use Zuno AI on RoadCode.',
    canonicalPath: '/docs',
    robots: 'index, follow',
  },
  '/bamboo-run': {
    title: 'Bamboo Run · RoadCode Study Break Game',
    description:
      'Take a quick study break with Bamboo Run — RoadCode’s built-in 3D endless runner game.',
    canonicalPath: '/bamboo-run',
    robots: 'index, follow',
  },
  '/garden': {
    title: 'Roadcode Garden 2.0 · 3D Adventure with Zuno',
    description:
      'Explore a living 3D fantasy garden with waterfalls, a bamboo forest, a canopy treehouse, and Zuno the pet panda.',
    canonicalPath: '/garden',
    robots: 'index, follow',
  },
  '/privacy': {
    title: 'Privacy Notice (DPDP) - RoadCode',
    description:
      'RoadCode Privacy Notice and data minimization disclosures under India Digital Personal Data Protection Act, 2023 (DPDPA).',
    canonicalPath: '/privacy',
    robots: 'index, follow',
  },
  '/login': {
    title: 'Login · RoadCode',
    description: 'Sign in to your RoadCode workspace using your username and password.',
    canonicalPath: '/login',
    robots: 'noindex, follow',
  },
  '/register': {
    title: 'Register · RoadCode',
    description:
      'Create a free RoadCode account using just a username and password—no email or phone required.',
    canonicalPath: '/register',
    robots: 'noindex, follow',
  },
};

export const NOTE_SUBJECT_SEO: Record<
  string,
  { category: string; title: string; description: string }
> = {
  ds: {
    category: 'DS',
    title: 'Data Structures (DS) Notes PDF — Free Study Notes | RoadCode',
    description:
      'Download free Data Structures (DS) PDF notes covering arrays, linked lists, stacks, queues, trees, BST, graphs, heaps, and hashing.',
  },
  coa: {
    category: 'COA',
    title: 'COA Notes PDF — Computer Organization & Architecture | RoadCode',
    description:
      'Free Computer Organization & Architecture (COA) PDF notes covering number systems, ALU, ISA, pipelining, cache memory, virtual memory, and I/O.',
  },
  cn: {
    category: 'CN',
    title: 'Computer Networks (CN) Notes PDF — OSI, TCP/IP & Routing | RoadCode',
    description:
      'Download free Computer Networks (CN) PDF notes on OSI & TCP/IP models, framing, MAC, IPv4/IPv6 subnetting, routing, TCP congestion control, and HTTP/DNS.',
  },
  os: {
    category: 'OS',
    title: 'Operating Systems (OS) Notes PDF — Scheduling, Deadlocks & Memory | RoadCode',
    description:
      'Free Operating Systems (OS) PDF notes covering processes, threads, CPU scheduling, synchronization, deadlocks, paging, virtual memory, and file systems.',
  },
  daa: {
    category: 'DAA',
    title: 'DAA Notes PDF — Algorithms, DP, Greedy & Graph Theory | RoadCode',
    description:
      'Download free DAA PDF notes on asymptotic complexity, divide and conquer, greedy algorithms, dynamic programming, backtracking, and NP-completeness.',
  },
  dbms: {
    category: 'DBMS',
    title: 'DBMS Notes PDF — ER Model, SQL, Normalization & Transactions | RoadCode',
    description:
      'Free DBMS PDF notes covering ER diagrams, relational algebra, SQL queries, normalization (1NF–BCNF), indexing, B+ trees, transactions, and ACID.',
  },
  oop: {
    category: 'OOP',
    title: 'OOP Notes PDF — Encapsulation, Inheritance & Polymorphism | RoadCode',
    description:
      'Download free OOP PDF notes covering classes, objects, encapsulation, inheritance, polymorphism, abstraction, SOLID principles, and design patterns.',
  },
  se: {
    category: 'SE',
    title: 'Software Engineering (SE) Notes PDF — SDLC, Agile & Testing | RoadCode',
    description:
      'Free Software Engineering (SE) PDF notes covering SDLC models, Agile/Scrum, requirements engineering, UML diagrams, software testing, and maintenance.',
  },
  toc: {
    category: 'TOC',
    title: 'TOC Notes PDF — Automata, CFG, PDA & Turing Machines | RoadCode',
    description:
      'Download free Theory of Computation (TOC) PDF notes on DFA, NFA, regular expressions, context-free grammars, pushdown automata, and Turing machines.',
  },
  cd: {
    category: 'CD',
    title: 'Compiler Design (CD) Notes PDF — Lexing, Parsing & Code Gen | RoadCode',
    description:
      'Free Compiler Design (CD) PDF notes covering lexical analysis, LL(1) & LR parsing, syntax-directed translation, intermediate code, and optimization.',
  },
  'ai-ml': {
    category: 'AI & ML',
    title: 'AI & Machine Learning Notes PDF — ML, Deep Learning & Search | RoadCode',
    description:
      'Download free AI & Machine Learning PDF notes on supervised/unsupervised learning, regression, neural networks, search algorithms, and evaluation.',
  },
  'web-dev': {
    category: 'Web Dev',
    title: 'Web Development Notes PDF — HTML, CSS, JS, React & APIs | RoadCode',
    description:
      'Free Web Development PDF notes covering HTML5, CSS3, modern JavaScript, TypeScript, React, Node.js, REST APIs, and web security fundamentals.',
  },
  'system-design': {
    category: 'System Design',
    title: 'System Design Notes PDF — Scalability, Caching & Microservices | RoadCode',
    description:
      'Download free System Design PDF notes covering load balancing, caching, database sharding, CAP theorem, message queues, and LLD/HLD case studies.',
  },
  'discrete-math': {
    category: 'Discrete Math',
    title: 'Discrete Mathematics Notes PDF — Logic, Graphs & Combinatorics | RoadCode',
    description:
      'Free Discrete Mathematics PDF notes covering propositional logic, sets, relations, functions, graph theory, combinatorics, and recurrence relations.',
  },
  aptitude: {
    category: 'Aptitude',
    title: 'Aptitude & Logical Reasoning Notes PDF for Placements | RoadCode',
    description:
      'Download free Quantitative Aptitude and Logical Reasoning PDF notes for campus placements, GATE, and technical interviews.',
  },
  general: {
    category: 'General',
    title: 'General Computer Science Study Notes PDF | RoadCode',
    description:
      'Download free computer science and technology study notes, cheat sheets, and quick reference PDFs on RoadCode.',
  },
};

export function getStaticRouteSeo(pathname: string): PageSeoMeta | null {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return STATIC_ROUTE_SEO[normalized] ?? null;
}

export function getLegacyRedirectTarget(pathname: string): string | null {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (normalized === '/notes') {
    return '/study-material';
  }
  if (normalized.startsWith('/notes/')) {
    const rawSlug = normalized.slice('/notes/'.length);
    let slug: string;
    try {
      slug = decodeURIComponent(rawSlug).toLowerCase();
    } catch {
      return null;
    }
    if (slug === 'sheets' || slug in NOTE_SUBJECT_SEO) {
      return `/study-material/${encodeURIComponent(slug)}`;
    }
    return null;
  }
  return null;
}

export function isEdgeSeoRoute(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (normalized in STATIC_ROUTE_SEO) return true;
  if (normalized.startsWith('/study-material/')) return true;
  if (normalized.startsWith('/notes/')) return true;
  if (normalized.startsWith('/company-packs/')) return true;
  if (normalized.startsWith('/roadmaps/public/')) return true;
  return false;
}

const PRIVATE_SPA_EXACT_ROUTES = new Set([
  '/dashboard',
  '/roadmaps',
  '/roadmaps/import',
  '/roadmaps/builder',
  '/ai',
  '/planner',
  '/analytics',
  '/leaderboard',
  '/resources',
  '/plans',
  '/settings',
  '/admin',
]);

export function isKnownSpaRoute(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (normalized === '/') return true;
  if (isEdgeSeoRoute(normalized)) return true;
  if (PRIVATE_SPA_EXACT_ROUTES.has(normalized)) return true;
  if (normalized.startsWith('/admin/')) return true;
  if (/^\/share\/[^/]+$/.test(normalized)) return true;
  if (/^\/roadmaps\/[^/]+(\/(builder|edit))?$/.test(normalized)) return true;
  return false;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function injectSeoMetaIntoHtml(html: string, meta: PageSeoMeta): string {
  const baseUrl = SITE_URL;
  const normalizedPath = meta.canonicalPath.startsWith('/')
    ? meta.canonicalPath
    : `/${meta.canonicalPath}`;
  const fullUrl = `${baseUrl}${normalizedPath === '/' ? '/' : normalizedPath}`;
  const safeTitle = escapeHtmlText(meta.title);
  const safeTitleAttr = escapeHtmlAttr(meta.title);
  const safeDescAttr = escapeHtmlAttr(meta.description);
  const safeUrlAttr = escapeHtmlAttr(fullUrl);
  const safeRobotsAttr = escapeHtmlAttr(meta.robots ?? 'index, follow');

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"[\s\S]*?\/?>/i,
    `<meta name="description" content="${safeDescAttr}" />`,
  );
  out = out.replace(
    /<meta\s+name="robots"[\s\S]*?\/?>/i,
    `<meta name="robots" content="${safeRobotsAttr}" />`,
  );
  out = out.replace(
    /<link\s+rel="canonical"[\s\S]*?\/?>/i,
    `<link rel="canonical" href="${safeUrlAttr}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:url"[\s\S]*?\/?>/i,
    `<meta property="og:url" content="${safeUrlAttr}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:title"[\s\S]*?\/?>/i,
    `<meta property="og:title" content="${safeTitleAttr}" />`,
  );
  out = out.replace(
    /<meta\s+property="og:description"[\s\S]*?\/?>/i,
    `<meta property="og:description" content="${safeDescAttr}" />`,
  );
  out = out.replace(
    /<meta\s+name="twitter:title"[\s\S]*?\/?>/i,
    `<meta name="twitter:title" content="${safeTitleAttr}" />`,
  );
  out = out.replace(
    /<meta\s+name="twitter:description"[\s\S]*?\/?>/i,
    `<meta name="twitter:description" content="${safeDescAttr}" />`,
  );

  if (meta.ogImage) {
    const safeImageAttr = escapeHtmlAttr(meta.ogImage);
    out = out.replace(
      /<meta\s+property="og:image"[\s\S]*?\/?>/i,
      `<meta property="og:image" content="${safeImageAttr}" />`,
    );
    out = out.replace(
      /<meta\s+name="twitter:image"[\s\S]*?\/?>/i,
      `<meta name="twitter:image" content="${safeImageAttr}" />`,
    );
  }

  const jsonLdPayload =
    meta.jsonLd ??
    (safeRobotsAttr.startsWith('noindex')
      ? null
      : {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: meta.title,
          description: meta.description,
          url: fullUrl,
        });

  if (jsonLdPayload) {
    const serialized = JSON.stringify(jsonLdPayload).replace(/<\/script/gi, '<\\/script');
    out = out.replace(
      /<\/head>/i,
      `  <script type="application/ld+json" data-seo-jsonld="true">${serialized}</script>\n  </head>`,
    );
  }

  if (!safeRobotsAttr.startsWith('noindex')) {
    out = out.replace(
      /<div id="root"><\/div>/i,
      `<div id="root"><noscript><main><h1>${safeTitle}</h1><p>${escapeHtmlText(meta.description)}</p></main></noscript></div>`,
    );
  }

  return out;
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
