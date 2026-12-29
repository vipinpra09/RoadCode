import { DSA_VISUALIZER_TITLE } from '@roadcode/shared';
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
  '/': {
    title: 'RoadCode — CS Roadmaps, Notes, DSA Visualizer & AI Planner',
    description:
      'Structured CS roadmaps, DSA pattern visualizer, PDF notes, Excel sheets, company packs, tech jobs, and AI study planning.',
    canonicalPath: '/',
    robots: 'index, follow',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'RoadCode — CS Roadmaps, Notes, DSA Visualizer & AI Planner',
      description:
        'Structured CS roadmaps, DSA pattern visualizer, PDF notes, Excel sheets, company packs, tech jobs, and AI study planning.',
      url: `${SITE_URL}/`,
    },
  },
  '/explore': {
    title: 'Explore CS, DSA, COA & Tech Roadmaps | RoadCode',
    description:
      'Browse structured roadmaps for DSA, COA, OS, DBMS, AI/ML, and System Design. Preview syllabi and track your progress on RoadCode.',
    canonicalPath: '/explore',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Explore CS, DSA, COA & Tech Roadmaps | RoadCode',
        description:
          'Browse structured roadmaps for DSA, COA, OS, DBMS, AI/ML, and System Design. Preview syllabi and track your progress on RoadCode.',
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
    title: DSA_VISUALIZER_TITLE,
    description:
      'Step through 30 coding interview patterns with live animations, pseudocode, and custom inputs: sliding window, graphs, DP, trees, and more.',
    canonicalPath: '/dsa-visualizer',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: DSA_VISUALIZER_TITLE,
        description:
          'Step through 30 coding interview patterns with live animations, pseudocode, and custom inputs.',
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
    title: 'Study Material — CS PDFs & Excel DSA Sheets | RoadCode',
    description:
      'Browse CS PDF notes and Excel (.xlsx) DSA sheets for DS, COA, OS, CN, DBMS, DAA, and System Design. Sign in free to download.',
    canonicalPath: '/study-material',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Study Material — CS PDFs & Excel DSA Sheets | RoadCode',
        description:
          'Browse CS PDF notes and Excel (.xlsx) DSA sheets for DS, COA, OS, CN, DBMS, DAA, and System Design. Sign in free to download.',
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
    title: 'Study Material — CS PDFs & Excel DSA Sheets | RoadCode',
    description:
      'Browse CS PDF notes and Excel (.xlsx) DSA sheets for DS, COA, OS, CN, DBMS, DAA, and System Design. Sign in free to download.',
    canonicalPath: '/study-material',
    robots: 'index, follow',
  },
  '/company-packs': {
    title: 'Company Packs — Interview Question PDFs | RoadCode',
    description:
      'Browse company-wise interview question PDF packs for Google, Amazon, Microsoft, Meta, Flipkart, and top tech firms. Sign in free to download.',
    canonicalPath: '/company-packs',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Company Packs — Interview Question PDFs | RoadCode',
        description:
          'Browse company-wise interview question PDF packs for Google, Amazon, Microsoft, Meta, Flipkart, and top tech firms. Sign in free to download.',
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
    title: 'Latest Tech Jobs — Software & AI Roles | RoadCode',
    description:
      'Browse recently released software engineering, frontend, backend, AI/ML, DevOps, and remote tech jobs with direct application links.',
    canonicalPath: '/jobs',
    robots: 'index, follow',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Latest Tech Jobs — Software & AI Roles | RoadCode',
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
      'Learn how to create learning roadmaps, import CS curricula, download PDF notes and Excel sheets with a free account, and use Zuno AI on RoadCode.',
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
    title: 'RoadCode Garden 2.0 · 3D Adventure with Zuno',
    description:
      'Explore a living 3D fantasy garden with waterfalls, a bamboo forest, a canopy treehouse, and Zuno the pet panda.',
    canonicalPath: '/garden',
    robots: 'index, follow',
  },
  '/privacy': {
    title: 'Privacy Notice (DPDP) | RoadCode',
    description:
      'RoadCode Privacy Notice and data minimization disclosures under India Digital Personal Data Protection Act, 2023 (DPDPA).',
    canonicalPath: '/privacy',
    robots: 'index, follow',
  },
  '/login': {
    title: 'Login · RoadCode',
    description:
      'Sign in to RoadCode with your password, an email OTP code, Google, or GitHub to track roadmaps and download study resources.',
    canonicalPath: '/login',
    robots: 'noindex, follow',
  },
  '/register': {
    title: 'Register · RoadCode',
    description:
      'Create a free RoadCode account with email verification and a password, Google, or GitHub.',
    canonicalPath: '/register',
    robots: 'noindex, follow',
  },
};

export const NOTE_SUBJECT_SEO: Record<
  string,
  { category: string; title: string; description: string }
> = {
  sheets: {
    category: 'Sheets',
    title: 'Excel DSA Sheets (.xlsx) — Striver & NeetCode | RoadCode',
    description:
      'Excel (.xlsx) DSA tracker sheets: Striver A2Z, Striver SDE, NeetCode 150, Blind 75, Grind 75, and Love Babbar 450. Sign in free to download.',
  },
  ds: {
    category: 'DS',
    title: 'Data Structures (DS) Notes PDF — Study Guide | RoadCode',
    description:
      'Sign in free to download Data Structures (DS) PDF notes covering arrays, linked lists, stacks, queues, trees, BST, graphs, heaps, and hashing.',
  },
  coa: {
    category: 'COA',
    title: 'COA Notes PDF — Computer Organization & Architecture | RoadCode',
    description:
      'Sign in free to download Computer Organization & Architecture (COA) PDF notes on number systems, ALU, ISA, pipelining, cache, virtual memory, and I/O.',
  },
  cn: {
    category: 'CN',
    title: 'Computer Networks (CN) Notes PDF — Study Guide | RoadCode',
    description:
      'Sign in free to download Computer Networks (CN) PDF notes on OSI & TCP/IP models, framing, MAC, IPv4/IPv6 subnetting, routing, TCP congestion control, and HTTP/DNS.',
  },
  os: {
    category: 'OS',
    title: 'Operating Systems (OS) Notes PDF — Study Guide | RoadCode',
    description:
      'Sign in free to download Operating Systems (OS) PDF notes on processes, threads, CPU scheduling, deadlocks, paging, virtual memory, and file systems.',
  },
  daa: {
    category: 'DAA',
    title: 'DAA Notes PDF — Algorithms, DP, Greedy & Graph Theory | RoadCode',
    description:
      'Sign in free to download DAA PDF notes on asymptotic complexity, divide and conquer, greedy algorithms, dynamic programming, backtracking, and NP-completeness.',
  },
  dbms: {
    category: 'DBMS',
    title: 'DBMS Notes PDF — SQL, Normalization & ACID | RoadCode',
    description:
      'Sign in free to download DBMS PDF notes on ER diagrams, relational algebra, SQL queries, normalization (1NF–BCNF), indexing, B+ trees, and ACID.',
  },
  oop: {
    category: 'OOP',
    title: 'OOP Notes PDF — Principles & Design Patterns | RoadCode',
    description:
      'Sign in free to download OOP PDF notes covering classes, objects, encapsulation, inheritance, polymorphism, abstraction, SOLID principles, and design patterns.',
  },
  se: {
    category: 'SE',
    title: 'Software Engineering (SE) Notes PDF | RoadCode',
    description:
      'Sign in free to download Software Engineering (SE) PDF notes on SDLC models, Agile/Scrum, requirements, UML diagrams, testing, and maintenance.',
  },
  toc: {
    category: 'TOC',
    title: 'TOC Notes PDF — Automata, CFG, PDA & Turing Machines | RoadCode',
    description:
      'Sign in free to download Theory of Computation (TOC) PDF notes on DFA, NFA, regular expressions, context-free grammars, pushdown automata, and Turing machines.',
  },
  cd: {
    category: 'CD',
    title: 'Compiler Design (CD) Notes PDF — Parsing | RoadCode',
    description:
      'Sign in free to download Compiler Design (CD) PDF notes on lexical analysis, LL(1) & LR parsing, syntax-directed translation, and optimization.',
  },
  'ai-ml': {
    category: 'AI & ML',
    title: 'AI & Machine Learning Notes PDF | RoadCode',
    description:
      'Sign in free to download AI & Machine Learning PDF notes on supervised/unsupervised learning, regression, neural networks, search algorithms, and evaluation.',
  },
  'web-dev': {
    category: 'Web Dev',
    title: 'Web Development Notes PDF — JS, React & APIs | RoadCode',
    description:
      'Sign in free to download Web Development PDF notes on HTML5, CSS3, JavaScript, TypeScript, React, Node.js, REST APIs, and web security.',
  },
  'system-design': {
    category: 'System Design',
    title: 'System Design Notes PDF — HLD & LLD Guide | RoadCode',
    description:
      'Sign in free to download System Design PDF notes covering load balancing, caching, database sharding, CAP theorem, message queues, and LLD/HLD case studies.',
  },
  'discrete-math': {
    category: 'Discrete Math',
    title: 'Discrete Mathematics Notes PDF | RoadCode',
    description:
      'Sign in free to download Discrete Mathematics PDF notes on propositional logic, sets, relations, graph theory, combinatorics, and recurrences.',
  },
  aptitude: {
    category: 'Aptitude',
    title: 'Aptitude & Logical Reasoning Notes PDF for Placements | RoadCode',
    description:
      'Sign in free to download Quantitative Aptitude and Logical Reasoning PDF notes for campus placements, GATE, and technical interviews.',
  },
  general: {
    category: 'General',
    title: 'General Computer Science Study Notes PDF | RoadCode',
    description:
      'Sign in free to download computer science and technology study notes, cheat sheets, and quick reference PDFs on RoadCode.',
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
    if (slug in NOTE_SUBJECT_SEO) {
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
  '/sso-callback',
  '/onboarding',
  '/verify-clerk',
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
  const withLeadingSlash = meta.canonicalPath.startsWith('/')
    ? meta.canonicalPath
    : `/${meta.canonicalPath}`;
  const normalizedPath =
    withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, '') : withLeadingSlash;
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
  if (meta.status === 404) {
    out = out.replace(/\s*<link\s+rel="canonical"[\s\S]*?\/?>/i, '');
  } else {
    out = out.replace(
      /<link\s+rel="canonical"[\s\S]*?\/?>/i,
      `<link rel="canonical" href="${safeUrlAttr}" />`,
    );
  }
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
