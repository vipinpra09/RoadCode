import type { Difficulty, Priority, ResourceType } from '@prisma/client';

export interface SeedResource {
  title: string;
  type: ResourceType;
  url: string;
  description: string;
}

export interface SeedTopic {
  title: string;
  description: string;
  difficulty: Difficulty;
  priority: Priority;
  estimatedMinutes: number;
  prerequisites: string[];
  learningObjectives: string[];
  subtopics: string[];
  resources?: SeedResource[];
}

export interface SeedSection {
  phaseLabel: string;
  title: string;
  description: string;
  topics: SeedTopic[];
}

export interface SeedRoadmap {
  title: string;
  description: string;
  category: string;
  difficulty: Difficulty;
  targetDurationDays: number;
  dailyStudyMinutes: number;
  sections: SeedSection[];
}

export const CS_PUBLIC_ROADMAPS: SeedRoadmap[] = [
  {
    title: 'Computer Science Foundations (OSSU & Teach Yourself CS)',
    description:
      'Complete self-taught Computer Science foundation inspired by OSSU and Teach Yourself CS: programming paradigms, discrete math, systems, algorithms, and databases.',
    category: 'Core CS',
    difficulty: 'BEGINNER',
    targetDurationDays: 180,
    dailyStudyMinutes: 90,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Computational Thinking & Core Programming',
        description: 'Build strong mental models for recursion, abstraction, and testing.',
        topics: [
          {
            title: 'Structured Programming & Recursion (SICP)',
            description: 'Master procedures, higher-order functions, recursion, and data abstraction.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Basic programming syntax'],
            learningObjectives: [
              'Decompose problems using recursion and higher-order abstractions',
              'Trace iterative vs recursive processes and space complexity',
            ],
            subtopics: ['Substitution model', 'Higher-order procedures', 'Lexical closures', 'Data abstraction'],
            resources: [
              {
                title: 'ZUNO Computer Science',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Self-taught Computer Science curriculum map.',
              },
              {
                title: 'OSSU Computer Science Curriculum',
                type: 'GITHUB',
                url: 'https://github.com/ossu/computer-science',
                description: 'Open Source Society University undergraduate CS path.',
              },
            ],
          },
          {
            title: 'CS Developer Tools & Unix Shell',
            description: 'Command line fluency, shell scripting, Git version control, and debugging workflows.',
            difficulty: 'BEGINNER',
            priority: 'HIGH',
            estimatedMinutes: 120,
            prerequisites: [],
            learningObjectives: [
              'Navigate filesystems and chain Unix pipes fluently',
              'Manage branches, rebases, and diffs in Git',
            ],
            subtopics: ['Bash scripting', 'Pipes & redirection', 'Git branching & merging', 'SSH & editors'],
          },
          {
            title: 'Object-Oriented & Functional Design',
            description: 'Compare static vs dynamic typing, immutability, and modular interfaces.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Structured Programming & Recursion (SICP)'],
            learningObjectives: [
              'Design decoupled modules with clear contracts',
              'Apply pattern matching and algebraic data types',
            ],
            subtopics: ['Interfaces & polymorphism', 'Immutability', 'Algebraic data types', 'Unit testing'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Mathematical & Algorithmic Core',
        description: 'Essential discrete math, asymptotic analysis, and foundational algorithms.',
        topics: [
          {
            title: 'Discrete Math & Asymptotic Complexity',
            description: 'Logic, proofs by induction, sets, graphs, and Big-O notation.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['High school algebra'],
            learningObjectives: [
              'Write mathematical induction proofs',
              'Analyze time and space complexity using Big-O',
            ],
            subtopics: ['Propositional logic', 'Mathematical induction', 'Combinatorics', 'Big-O / Theta / Omega'],
          },
          {
            title: 'Core Data Structures & Graph Algorithms',
            description: 'Arrays, hash tables, trees, heaps, BFS/DFS, and shortest paths.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 300,
            prerequisites: ['Discrete Math & Asymptotic Complexity'],
            learningObjectives: [
              'Implement core structures from scratch',
              'Select optimal structures for latency and memory tradeoffs',
            ],
            subtopics: ['Hash maps', 'Binary search trees', 'Heaps & priority queues', 'BFS, DFS & Dijkstra'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 3',
        title: 'Systems, Networks & Databases Overview',
        description: 'Understand how software runs on hardware, OS kernels, networks, and storage engines.',
        topics: [
          {
            title: 'Computer Systems & Operating Systems Basics',
            description: 'Memory representation, CPU execution, processes, threads, and virtual memory.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 240,
            prerequisites: ['CS Developer Tools & Unix Shell'],
            learningObjectives: [
              'Explain stack vs heap allocation and pointer semantics',
              'Understand process scheduling and virtual memory paging',
            ],
            subtopics: ['Binary & pointers', 'Processes vs threads', 'Virtual memory', 'System calls'],
            resources: [
              {
                title: 'Teach Yourself Computer Science',
                type: 'ARTICLE',
                url: 'https://teachyourselfcs.com/',
                description: 'Definitive guide to the 9 core CS subjects.',
              },
            ],
          },
          {
            title: 'Networking & Relational Databases',
            description: 'How packets travel across TCP/IP and how SQL databases persist transactions.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 240,
            prerequisites: ['Computer Systems & Operating Systems Basics'],
            learningObjectives: [
              'Trace an HTTP request through DNS, TCP, and TLS',
              'Write normalized schemas and indexed SQL queries',
            ],
            subtopics: ['TCP/IP & DNS', 'HTTP & TLS', 'Relational schema design', 'ACID & B-Tree indexes'],
          },
        ],
      },
    ],
  },

  {
    title: 'Data Structures & Algorithms Mastery',
    description:
      'Step-by-step roadmap to master algorithmic problem solving, core data structures, dynamic programming, and technical interview patterns.',
    category: 'Algorithms & Theory',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 90,
    dailyStudyMinutes: 90,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Linear Structures & Core Techniques',
        description: 'Build speed and accuracy on arrays, strings, linked lists, stacks, and queues.',
        topics: [
          {
            title: 'Asymptotic Analysis & Recursion',
            description: 'Time/space tradeoffs, recurrence relations, and Master Theorem.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 120,
            prerequisites: [],
            learningObjectives: ['Analyze nested loops and recursive call trees accurately'],
            subtopics: ['Big-O notation', 'Amortized analysis', 'Recursion trees', 'Tail recursion'],
            resources: [
              {
                title: 'ZUNO Data Structures & Algorithms',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Visual DSA learning roadmap.',
              },
            ],
          },
          {
            title: 'Two Pointers, Sliding Window & Hashing',
            description: 'Solve array, substring, and frequency-counting problems in linear time.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['Asymptotic Analysis & Recursion'],
            learningObjectives: ['Convert O(n^2) brute force scans into O(n) sliding windows'],
            subtopics: ['Fixed & variable sliding window', 'Fast & slow pointers', 'Prefix sums', 'Hash map collisions'],
          },
          {
            title: 'Stacks, Monotonic Queues & Linked Lists',
            description: 'Master pointer manipulation, LRU caches, and monotonic stack patterns.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Two Pointers, Sliding Window & Hashing'],
            learningObjectives: ['Design an O(1) LRU Cache using doubly linked list + hash map'],
            subtopics: ['Linked list reversal', 'Cycle detection', 'Monotonic stack', 'Deque sliding maximum'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Trees, Heaps & Graphs',
        description: 'Hierarchical and relational problem solving across trees, tries, and weighted graphs.',
        topics: [
          {
            title: 'Binary Trees, BSTs & Tries',
            description: 'DFS traversals, BFS level-order, lowest common ancestor, and prefix trees.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Stacks, Monotonic Queues & Linked Lists'],
            learningObjectives: ['Solve tree recursion problems bottom-up and top-down'],
            subtopics: ['Pre/In/Post-order traversal', 'BST validation', 'Balanced trees', 'Trie autocomplete'],
          },
          {
            title: 'Heaps, Priority Queues & Two Heaps',
            description: 'Top-K elements, merge K sorted lists, and streaming medians.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 150,
            prerequisites: ['Binary Trees, BSTs & Tries'],
            learningObjectives: ['Analyze heapify O(n) vs repeated push O(n log n)'],
            subtopics: ['Binary heap array layout', 'Top-K pattern', 'Two-heaps median', 'Interval scheduling'],
          },
          {
            title: 'Graph Traversal, Topological Sort & Shortest Paths',
            description: 'Adjacency representations, Union-Find, Kahn algorithm, Dijkstra, and Bellman-Ford.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 300,
            prerequisites: ['Heaps, Priority Queues & Two Heaps'],
            learningObjectives: [
              'Detect cycles in directed and undirected graphs',
              'Compute shortest paths with Dijkstra and MSTs with Kruskal',
            ],
            subtopics: ['BFS/DFS on grids', 'Disjoint Set Union (DSU)', 'Topological sort', 'Dijkstra & A*'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 3',
        title: 'Backtracking, Greedy & Dynamic Programming',
        description: 'Tackle optimization and combinatorial search problems systematically.',
        topics: [
          {
            title: 'Backtracking & Branch-and-Bound',
            description: 'Permutations, subsets, N-Queens, and pruning invalid search branches.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Asymptotic Analysis & Recursion'],
            learningObjectives: ['Model decision trees and prune search states cleanly'],
            subtopics: ['Subsets & combinations', 'Constraint satisfaction', 'Word search', 'State restoration'],
          },
          {
            title: '1D & 2D Dynamic Programming',
            description: 'Memoization, bottom-up tabulation, knapsack, LCS, and state compression.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 360,
            prerequisites: ['Backtracking & Branch-and-Bound'],
            learningObjectives: [
              'Identify optimal substructure and overlapping subproblems',
              'Convert top-down memoization to space-optimized tabulation',
            ],
            subtopics: ['Fibonacci & House Robber', '0/1 & Unbounded Knapsack', 'LCS & Edit Distance', 'DP on intervals/trees'],
          },
        ],
      },
    ],
  },

  {
    title: 'Discrete Mathematics & Probability for CS',
    description:
      'Build mathematical maturity for algorithms, cryptography, databases, and machine learning: logic, proofs, graph theory, combinatorics, and linear algebra.',
    category: 'Algorithms & Theory',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 75,
    dailyStudyMinutes: 60,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Logic, Proofs & Set Theory',
        description: 'Learn formal reasoning used in algorithm verification and database theory.',
        topics: [
          {
            title: 'Propositional & Predicate Logic',
            description: 'Truth tables, quantifiers, De Morgan laws, and logical equivalence.',
            difficulty: 'BEGINNER',
            priority: 'HIGH',
            estimatedMinutes: 120,
            prerequisites: [],
            learningObjectives: ['Translate English specifications into formal predicate logic'],
            subtopics: ['Boolean algebra', 'Universal & existential quantifiers', 'Contrapositive proofs'],
            resources: [
              {
                title: 'MIT Mathematics for Computer Science',
                type: 'COURSE',
                url: 'https://ocw.mit.edu/courses/6-042j-mathematics-for-computer-science-fall-2010/',
                description: 'MIT 6.042J lecture notes and videos.',
              },
            ],
          },
          {
            title: 'Mathematical Induction & Strong Induction',
            description: 'Prove correctness of recursive algorithms and invariants.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: ['Propositional & Predicate Logic'],
            learningObjectives: ['Prove loop invariants and recursive bounds using induction'],
            subtopics: ['Weak induction', 'Strong induction', 'Structural induction on trees'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Number Theory, Graphs & Combinatorics',
        description: 'Essential math behind hashing, RSA cryptography, and network routing.',
        topics: [
          {
            title: 'Modular Arithmetic & Number Theory',
            description: 'GCD, Euclidean algorithm, Fermat little theorem, and public-key crypto math.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Mathematical Induction & Strong Induction'],
            learningObjectives: ['Compute modular inverses and explain RSA key generation'],
            subtopics: ['Divisibility & primes', 'Extended Euclidean algorithm', 'Modular exponentiation'],
          },
          {
            title: 'Counting, Combinatorics & Discrete Probability',
            description: 'Permutations, Bayes theorem, expectation, variance, and randomized algorithms.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['Propositional & Predicate Logic'],
            learningObjectives: ['Apply linearity of expectation to analyze randomized algorithms'],
            subtopics: ['Pigeonhole principle', 'Binomial theorem', 'Conditional probability', 'Expected value'],
          },
        ],
      },
    ],
  },

  {
    title: 'Computer Architecture & Digital Logic',
    description:
      'From NAND gates to pipelined CPUs: master Boolean logic, assembly language, caches, and how hardware executes software.',
    category: 'Computer Architecture',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 80,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Digital Logic & Machine Foundations',
        description: 'Construct logic gates, arithmetic units, and memory from first principles.',
        topics: [
          {
            title: 'Boolean Gates, Adders & ALU Design',
            description: 'Build NOT, AND, OR, XOR, multiplexers, and a 16-bit ALU from NAND gates.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: [],
            learningObjectives: ['Design combinational circuits in HDL and verify truth tables'],
            subtopics: ['NAND universality', 'Two’s complement', 'Half & full adders', 'ALU flags'],
            resources: [
              {
                title: 'Nand2Tetris Official Curriculum',
                type: 'COURSE',
                url: 'https://www.nand2tetris.org/',
                description: 'Build a modern computer from first principles.',
              },
            ],
          },
          {
            title: 'Sequential Logic, Registers & RAM',
            description: 'Clocked flip-flops, program counters, and addressable memory hierarchies.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 160,
            prerequisites: ['Boolean Gates, Adders & ALU Design'],
            learningObjectives: ['Explain synchronous state transitions and register files'],
            subtopics: ['D flip-flops', 'Program counter', 'SRAM vs DRAM'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'ISA, Pipelining & Memory Hierarchy',
        description: 'Understand RISC-V/x86 assembly, instruction pipelining, and CPU cache performance.',
        topics: [
          {
            title: 'Instruction Set Architecture & Assembly',
            description: 'Registers, calling conventions, stack frames, and machine-code encoding.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Sequential Logic, Registers & RAM'],
            learningObjectives: ['Read disassembled C functions and trace stack frames'],
            subtopics: ['RISC-V / x86-64 registers', 'Calling conventions', 'Branches & jumps'],
          },
          {
            title: 'CPU Pipelining, Hazards & CPU Caches',
            description: 'Instruction-level parallelism, branch prediction, and L1/L2/L3 cache locality.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Instruction Set Architecture & Assembly'],
            learningObjectives: ['Write cache-friendly data layouts avoiding false sharing'],
            subtopics: ['5-stage pipeline', 'Data & control hazards', 'Spatial & temporal locality', 'Cache associativity'],
          },
        ],
      },
    ],
  },

  {
    title: 'Operating Systems & Linux Internals',
    description:
      'Deep dive into OS virtualization, concurrency, persistence, and Linux kernel mechanics inspired by OSTEP and xv6.',
    category: 'Systems Engineering',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 90,
    dailyStudyMinutes: 90,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'CPU Virtualization & Process Management',
        description: 'Processes, system calls, context switching, and scheduling policies.',
        topics: [
          {
            title: 'Processes, Fork/Exec & System Calls',
            description: 'User mode vs kernel mode, trap tables, and process control blocks.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['C or Systems Programming basics'],
            learningObjectives: ['Trace fork(), exec(), wait(), and pipe() at the syscall boundary'],
            subtopics: ['Limited direct execution', 'Context switch', 'Signals & zombies'],
            resources: [
              {
                title: 'Operating Systems: Three Easy Pieces (OSTEP)',
                type: 'BOOK',
                url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
                description: 'Free canonical textbook on OS internals.',
              },
            ],
          },
          {
            title: 'CPU Scheduling & Multi-Level Feedback Queues',
            description: 'Turnaround vs response time, CFS, and real-time scheduling tradeoffs.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 150,
            prerequisites: ['Processes, Fork/Exec & System Calls'],
            learningObjectives: ['Compare SJF, Round Robin, MLFQ, and Linux CFS'],
            subtopics: ['Starvation avoidance', 'Priority boost', 'Linux CFS vruntime'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Virtual Memory & Concurrency',
        description: 'Address translation, page tables, threads, mutexes, and deadlock avoidance.',
        topics: [
          {
            title: 'Paging, TLBs & Page Replacement',
            description: 'Multi-level page tables, TLB hits/misses, copy-on-write, and mmap.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Processes, Fork/Exec & System Calls'],
            learningObjectives: ['Calculate multi-level page table translations and TLB impact'],
            subtopics: ['Address spaces', 'TLB', 'Demand paging', 'Copy-on-write fork'],
          },
          {
            title: 'Threads, Locks, Condition Variables & Semaphores',
            description: 'Race conditions, atomic CAS, spinlocks, producer-consumer, and deadlocks.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Processes, Fork/Exec & System Calls'],
            learningObjectives: ['Write deadlock-free concurrent code using locks and condition variables'],
            subtopics: ['Compare-and-Swap', 'Mutexes & futexes', 'Reader-writer locks', 'Coffman deadlock conditions'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 3',
        title: 'Persistence, File Systems & Linux I/O',
        description: 'Disk scheduling, inodes, journaling, epoll, and container isolation primitives.',
        topics: [
          {
            title: 'Inodes, Directories & Crash Consistency',
            description: 'ext4 layout, page cache, fsync, and write-ahead journaling.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Paging, TLBs & Page Replacement'],
            learningObjectives: ['Explain how journaling prevents metadata corruption on power loss'],
            subtopics: ['Superblock & inodes', 'VFS layer', 'fsync & write barriers', 'Namespaces & cgroups'],
          },
        ],
      },
    ],
  },

  {
    title: 'Computer Networks & Internet Protocols',
    description:
      'Top-down mastery of how the Internet works: HTTP/3, TLS 1.3, TCP congestion control, DNS, BGP routing, and packet diagnostics.',
    category: 'Networking',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 60,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Application & Transport Layers',
        description: 'Understand web protocols and reliable byte-stream delivery.',
        topics: [
          {
            title: 'DNS, HTTP/1.1, HTTP/2 & HTTP/3 (QUIC)',
            description: 'Resolution hierarchy, multiplexing, head-of-line blocking, and WebSockets.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: [],
            learningObjectives: ['Diagnose DNS and HTTP latency using curl and browser DevTools'],
            subtopics: ['Recursive DNS', 'HTTP caching headers', 'Stream multiplexing', 'QUIC over UDP'],
          },
          {
            title: 'TCP Handshake, Flow Control & Congestion Control',
            description: 'SYN/ACK, sliding windows, CUBIC/BBR, and UDP vs TCP tradeoffs.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['DNS, HTTP/1.1, HTTP/2 & HTTP/3 (QUIC)'],
            learningObjectives: ['Explain TCP slow start, congestion avoidance, and packet loss recovery'],
            subtopics: ['3-way handshake', 'Retransmission & RTT', 'AIMD & BBR', 'Socket buffers'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Network Layer, Routing & Security',
        description: 'IP addressing, NAT, BGP, TLS encryption, and packet inspection.',
        topics: [
          {
            title: 'IPv4/IPv6, CIDR, NAT & BGP Routing',
            description: 'Subnets, ARP, autonomous systems, and how packets cross the internet backbone.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['TCP Handshake, Flow Control & Congestion Control'],
            learningObjectives: ['Compute CIDR subnet masks and explain NAT traversal'],
            subtopics: ['CIDR subnetting', 'NAT & STUN', 'OSPF vs BGP', 'Traceroute & ICMP'],
          },
          {
            title: 'TLS 1.3, Certificates & Wireshark Labs',
            description: 'Key exchange, PKI trust chains, and inspecting live packet captures.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['TCP Handshake, Flow Control & Congestion Control'],
            learningObjectives: ['Trace a TLS 1.3 1-RTT handshake in Wireshark'],
            subtopics: ['ECDHE key exchange', 'X.509 certificates', 'mTLS', 'Wireshark filters'],
          },
        ],
      },
    ],
  },

  {
    title: 'Database Systems & PostgreSQL Engineering',
    description:
      'Go beyond basic CRUD: relational theory, window functions, B-Tree/GIN internals, query planner EXPLAIN, MVCC transactions, and replication.',
    category: 'Databases',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 70,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Relational Modeling & Advanced SQL',
        description: 'Schema design, normalization, CTEs, and analytical window queries.',
        topics: [
          {
            title: 'Normalization, Constraints & Data Modeling',
            description: '1NF-3NF, foreign keys, composite keys, and polymorphic tradeoffs.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 120,
            prerequisites: [],
            learningObjectives: ['Model relational schemas preventing update anomalies'],
            subtopics: ['Normal forms', 'Check & unique constraints', 'Cascade behaviors', 'UUID vs BIGSERIAL'],
            resources: [
              {
                title: 'PostgreSQL Official Documentation',
                type: 'DOCUMENTATION',
                url: 'https://www.postgresql.org/docs/',
                description: 'Authoritative PostgreSQL reference manual.',
              },
            ],
          },
          {
            title: 'CTEs, Joins & Window Functions',
            description: 'ROW_NUMBER, RANK, LAG/LEAD, recursive CTEs, and JSONB queries.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Normalization, Constraints & Data Modeling'],
            learningObjectives: ['Write analytical reports without N+1 application loops'],
            subtopics: ['PARTITION BY', 'Recursive CTEs', 'LATERAL joins', 'JSONB indexing'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Storage Engines, Indexing & Transactions',
        description: 'How databases store pages on disk, optimize queries, and isolate concurrent writes.',
        topics: [
          {
            title: 'B-Tree, GIN, GiST & EXPLAIN ANALYZE',
            description: 'Index selectivity, covering indexes, sequential vs index scans, and join strategies.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['CTEs, Joins & Window Functions'],
            learningObjectives: ['Diagnose slow queries using EXPLAIN (ANALYZE, BUFFERS)'],
            subtopics: ['B-Tree page splits', 'Composite index column order', 'Hash vs Merge vs Nested Loop join'],
          },
          {
            title: 'ACID, WAL, Isolation Levels & MVCC',
            description: 'Write-ahead logging, dirty/phantom reads, MVCC snapshots, and VACUUM.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['B-Tree, GIN, GiST & EXPLAIN ANALYZE'],
            learningObjectives: ['Choose between Read Committed, Repeatable Read, and Serializable safely'],
            subtopics: ['Write-Ahead Log', 'MVCC tuple visibility', 'Deadlocks', 'Autovacuum tuning'],
          },
        ],
      },
    ],
  },

  {
    title: 'Compilers, Interpreters & Programming Languages',
    description:
      'Learn how languages work under the hood: lexing, recursive descent parsing, type checking, bytecode VMs, and LLVM/IR optimization.',
    category: 'Compilers & PL',
    difficulty: 'ADVANCED',
    targetDurationDays: 90,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Scanning, Parsing & Tree-Walk Interpreters',
        description: 'Turn raw source text into ASTs and evaluate expressions.',
        topics: [
          {
            title: 'Lexical Analysis & Regular Grammars',
            description: 'Tokenization, maximal munch, string/number literals, and error reporting.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 150,
            prerequisites: ['Data Structures & Algorithms'],
            learningObjectives: ['Implement a zero-dependency lexer with accurate line/column spans'],
            subtopics: ['Finite state scanners', 'Token streams', 'Unicode handling'],
            resources: [
              {
                title: 'Crafting Interpreters',
                type: 'BOOK',
                url: 'https://craftinginterpreters.com/',
                description: 'Bob Nystrom’s complete free book on building interpreters and VMs.',
              },
            ],
          },
          {
            title: 'Recursive Descent & Pratt Parsing',
            description: 'Operator precedence, grammar ambiguity, AST representation, and visitor pattern.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['Lexical Analysis & Regular Grammars'],
            learningObjectives: ['Parse expressions, statements, and closures into typed AST nodes'],
            subtopics: ['Context-free grammars', 'Operator precedence', 'Pratt parsing', 'Error synchronization'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Semantic Analysis, Bytecode VMs & Optimization',
        description: 'Static type checking, garbage collection, and bytecode execution.',
        topics: [
          {
            title: 'Symbol Tables, Closures & Type Inference',
            description: 'Lexical scoping, upvalues, Hindley-Milner type inference, and static checks.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Recursive Descent & Pratt Parsing'],
            learningObjectives: ['Resolve lexical environments and catch type mismatches statically'],
            subtopics: ['Scope resolution', 'Lexical closures', 'Type environments', 'Unification'],
          },
          {
            title: 'Stack-Based Bytecode VM & Garbage Collection',
            description: 'Compile ASTs to bytecode instructions, inline caches, and mark-sweep GC.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 270,
            prerequisites: ['Symbol Tables, Closures & Type Inference'],
            learningObjectives: ['Implement a bytecode dispatch loop and mark-and-sweep collector'],
            subtopics: ['OpCodes & constant pools', 'Call frames', 'Mark-sweep & generational GC', 'SSA IR'],
          },
        ],
      },
    ],
  },

  {
    title: 'Theory of Computation & Complexity',
    description:
      'Formal foundations of Computer Science: finite automata, regular expressions, context-free languages, Turing machines, decidability, and NP-completeness.',
    category: 'Algorithms & Theory',
    difficulty: 'ADVANCED',
    targetDurationDays: 75,
    dailyStudyMinutes: 60,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Automata & Formal Languages',
        description: 'Characterize computation via state machines and grammars.',
        topics: [
          {
            title: 'DFA, NFA & Regular Expressions',
            description: 'Subset construction, equivalence of DFA/NFA/Regex, and pumping lemma.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Discrete Mathematics'],
            learningObjectives: ['Convert NFAs to DFAs and prove non-regularity'],
            subtopics: ['Deterministic automata', 'Epsilon transitions', 'Myhill-Nerode theorem'],
          },
          {
            title: 'Context-Free Grammars & Pushdown Automata',
            description: 'Derivations, Chomsky normal form, and parsing limits.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['DFA, NFA & Regular Expressions'],
            learningObjectives: ['Design unambiguous CFGs and convert grammars to CNF'],
            subtopics: ['Parse trees', 'Pushdown automata', 'CYK algorithm'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Computability & Complexity Classes',
        description: 'Explore the limits of what computers can solve efficiently.',
        topics: [
          {
            title: 'Turing Machines, Halting Problem & Reductions',
            description: 'Church-Turing thesis, diagonalization, and undecidable problems.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['Context-Free Grammars & Pushdown Automata'],
            learningObjectives: ['Prove undecidability using reductions from the Halting Problem'],
            subtopics: ['Universal Turing Machine', 'Rice’s theorem', 'Mapping reducibility'],
          },
          {
            title: 'P, NP, NP-Completeness & Approximation',
            description: 'Cook-Levin theorem, SAT reductions, and handling intractable problems in practice.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Turing Machines, Halting Problem & Reductions'],
            learningObjectives: ['Reduce classic graph problems from 3-SAT'],
            subtopics: ['Polynomial verification', '3-SAT & Clique', 'Approximation algorithms'],
          },
        ],
      },
    ],
  },

  {
    title: 'Distributed Systems Engineering',
    description:
      'Reason about failures, clocks, replication, consensus (Raft/Paxos), and data-intensive architectures inspired by DDIA and MIT 6.824.',
    category: 'Distributed Systems',
    difficulty: 'ADVANCED',
    targetDurationDays: 90,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Failure Models, Time & Consistency',
        description: 'Why distributed computation fundamentally differs from single-node code.',
        topics: [
          {
            title: 'Partial Failures, Logical Clocks & Ordering',
            description: 'Network partitions, clock skew, Lamport timestamps, and vector clocks.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['Computer Networks', 'Operating Systems'],
            learningObjectives: ['Order distributed events using happens-before relationships'],
            subtopics: ['NTP drift', 'Lamport clocks', 'Vector clocks', 'Idempotency keys'],
            resources: [
              {
                title: 'MIT 6.5840 (6.824) Distributed Systems',
                type: 'COURSE',
                url: 'https://pdos.csail.mit.edu/6.824/',
                description: 'MIT graduate distributed systems syllabus and papers.',
              },
            ],
          },
          {
            title: 'Replication, CAP Theorem & Consistency Models',
            description: 'Single-leader, multi-leader, leaderless (Dynamo), and linearizability vs eventual consistency.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['Partial Failures, Logical Clocks & Ordering'],
            learningObjectives: ['Analyze quorum R + W > N tradeoffs and split-brain scenarios'],
            subtopics: ['Leader replication lag', 'Read-your-writes', 'Quorums & hinted handoff', 'Linearizability'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Consensus & Distributed Transactions',
        description: 'Build fault-tolerant replicated state machines.',
        topics: [
          {
            title: 'Raft Consensus Algorithm',
            description: 'Leader election, log replication, safety invariants, and split votes.',
            difficulty: 'EXPERT',
            priority: 'CRITICAL',
            estimatedMinutes: 300,
            prerequisites: ['Replication, CAP Theorem & Consistency Models'],
            learningObjectives: ['Explain Raft term numbers, CommitIndex, and safety proofs'],
            subtopics: ['Leader election', 'AppendEntries RPC', 'Log compaction snapshots'],
          },
          {
            title: 'Distributed Transactions & Outbox Pattern',
            description: '2PC, Saga orchestration/choreography, and reliable event publishing.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 210,
            prerequisites: ['Raft Consensus Algorithm'],
            learningObjectives: ['Replace fragile 2PC with idempotent Sagas and transactional outboxes'],
            subtopics: ['Two-Phase Commit', 'Sagas & compensation', 'Transactional outbox', 'Spanner TrueTime'],
          },
        ],
      },
    ],
  },

  {
    title: 'System Design & High-Scale Architecture',
    description:
      'Design resilient, low-latency software systems: load balancing, caching, sharding, message queues, and real-world architecture blueprints.',
    category: 'System Design',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 60,
    dailyStudyMinutes: 60,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Core Scalability Building Blocks',
        description: 'Traffic routing, caching layers, and asynchronous decoupling.',
        topics: [
          {
            title: 'DNS, CDNs, Reverse Proxies & Load Balancing',
            description: 'L4 vs L7 load balancing, consistent hashing, and edge caching.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: ['Computer Networks basics'],
            learningObjectives: ['Design horizontal scaling tiers with zero-downtime health checks'],
            subtopics: ['Consistent hashing', 'Sticky sessions', 'CDN cache invalidation', 'Anycast'],
            resources: [
              {
                title: 'ZUNO System Design',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'System design building blocks and architecture guide.',
              },
            ],
          },
          {
            title: 'Caching Strategies & Redis Patterns',
            description: 'Cache-aside, write-through, TTL jitter, thundering herd, and eviction policies.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: ['DNS, CDNs, Reverse Proxies & Load Balancing'],
            learningObjectives: ['Prevent cache stampedes and stale read anomalies'],
            subtopics: ['LRU/LFU eviction', 'Distributed locks', 'Bloom filters', 'Read-through vs write-behind'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Data Partitioning & Case Studies',
        description: 'Apply tradeoffs to real-world high-throughput systems.',
        topics: [
          {
            title: 'Sharding, Rate Limiting & Message Queues',
            description: 'Partition keys, hot-spot mitigation, token bucket limiters, and backpressure.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['Caching Strategies & Redis Patterns'],
            learningObjectives: ['Choose partition keys and implement distributed rate limiters'],
            subtopics: ['Range vs hash sharding', 'Token bucket & sliding log', 'Dead-letter queues'],
          },
          {
            title: 'Architecture Blueprints: URL Shortener, Feed & Chat',
            description: 'Capacity estimation, fan-out on write vs read, and WebSocket scaling.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 240,
            prerequisites: ['Sharding, Rate Limiting & Message Queues'],
            learningObjectives: ['Estimate QPS/storage and justify component tradeoffs end-to-end'],
            subtopics: ['Back-of-envelope math', 'Fan-out hybrid', 'Presence & pub/sub'],
          },
        ],
      },
    ],
  },

  {
    title: 'Backend Software Engineering',
    description:
      'Production backend mastery: API design, authentication security, relational/NoSQL persistence, background workers, and observability.',
    category: 'Backend Development',
    difficulty: 'BEGINNER',
    targetDurationDays: 90,
    dailyStudyMinutes: 90,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'HTTP, APIs & Validation',
        description: 'Design clean, predictable server interfaces.',
        topics: [
          {
            title: 'RESTful API Design, Pagination & Error Contracts',
            description: 'HTTP semantics, idempotency, cursor pagination, and schema validation.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: [],
            learningObjectives: ['Build versioned REST endpoints validated with Zod or OpenAPI'],
            subtopics: ['HTTP status codes', 'Cursor vs offset pagination', 'Rate limiting', 'OpenAPI specs'],
            resources: [
              {
                title: 'ZUNO Backend Developer',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Complete backend developer roadmap.',
              },
            ],
          },
          {
            title: 'Authentication, Sessions & API Security',
            description: 'Argon2id password hashing, HTTP-only cookies, JWT tradeoffs, CSRF, and RBAC.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['RESTful API Design, Pagination & Error Contracts'],
            learningObjectives: ['Implement secure cookie/token auth immune to XSS and CSRF'],
            subtopics: ['Argon2id vs bcrypt', 'CSRF protection', 'OWASP API Top 10', 'RBAC middleware'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Persistence, Queues & Production Readiness',
        description: 'Scale backend workloads reliably.',
        topics: [
          {
            title: 'ORMs, Migrations & Connection Pooling',
            description: 'Prisma/SQL queries, transactional integrity, and serverless connection pooling.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['RESTful API Design, Pagination & Error Contracts'],
            learningObjectives: ['Write atomic database transactions and zero-downtime migrations'],
            subtopics: ['Schema migrations', 'N+1 prevention', 'PgBouncer / pooled connections'],
          },
          {
            title: 'Structured Logging, Health Checks & Integration Testing',
            description: 'Pino logging, Supertest API suites, graceful shutdown, and background jobs.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['ORMs, Migrations & Connection Pooling'],
            learningObjectives: ['Achieve high confidence with automated API integration tests'],
            subtopics: ['Structured JSON logs', 'Supertest & Vitest', 'BullMQ / job retries'],
          },
        ],
      },
    ],
  },

  {
    title: 'Frontend Web Engineering',
    description:
      'Build accessible, high-performance web interfaces with semantic HTML, modern CSS, TypeScript, React, state management, and testing.',
    category: 'Frontend Development',
    difficulty: 'BEGINNER',
    targetDurationDays: 90,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Web Platform Core',
        description: 'Master HTML, CSS layout systems, and browser JavaScript.',
        topics: [
          {
            title: 'Semantic HTML, Accessibility (WCAG) & Forms',
            description: 'Landmarks, ARIA roles, keyboard navigation, and accessible form validation.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: [],
            learningObjectives: ['Build keyboard-navigable interfaces passing WCAG contrast and focus checks'],
            subtopics: ['Landmark elements', 'ARIA attributes', 'Focus management', 'Form constraints'],
            resources: [
              {
                title: 'ZUNO Frontend Developer',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Modern frontend engineering roadmap.',
              },
            ],
          },
          {
            title: 'Modern CSS: Grid, Flexbox, Tailwind & Responsive Design',
            description: 'Fluid layouts, design tokens, container queries, and micro-interactions.',
            difficulty: 'BEGINNER',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Semantic HTML, Accessibility (WCAG) & Forms'],
            learningObjectives: ['Compose responsive multi-column dashboards cleanly'],
            subtopics: ['CSS Grid & Flexbox', 'Tailwind design tokens', 'Media & container queries'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'TypeScript, React & Web Performance',
        description: 'Architect scalable component trees and fast client apps.',
        topics: [
          {
            title: 'React Architecture, Hooks & TanStack Query',
            description: 'Component composition, server-state caching, optimistic updates, and routing.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 270,
            prerequisites: ['Modern CSS: Grid, Flexbox, Tailwind & Responsive Design'],
            learningObjectives: ['Separate server cache state from local UI state cleanly'],
            subtopics: ['Custom hooks', 'React Router', 'TanStack Query mutations', 'React Hook Form + Zod'],
            resources: [
              {
                title: 'React Official Documentation',
                type: 'DOCUMENTATION',
                url: 'https://react.dev/',
                description: 'Official React docs and interactive guides.',
              },
            ],
          },
          {
            title: 'Core Web Vitals, Bundling & Testing',
            description: 'Code splitting, LCP/CLS/INP optimization, and Vitest/Playwright E2E tests.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['React Architecture, Hooks & TanStack Query'],
            learningObjectives: ['Diagnose re-renders and reduce bundle size via lazy loading'],
            subtopics: ['Vite chunk splitting', 'LCP & CLS', 'Playwright E2E testing'],
          },
        ],
      },
    ],
  },

  {
    title: 'Full-Stack TypeScript Engineering',
    description:
      'End-to-end type safety across monorepos: shared Zod schemas, React + Vite frontend, Express/Next.js backend, PostgreSQL + Prisma, and cloud deployment.',
    category: 'Full-Stack Development',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 75,
    dailyStudyMinutes: 90,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Monorepo & End-to-End Type Safety',
        description: 'Share validation contracts seamlessly between client and server.',
        topics: [
          {
            title: 'NPM Workspaces & Shared Zod Contracts',
            description: 'Structure shared/, client/, and server/ packages with strict TypeScript.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 120,
            prerequisites: ['TypeScript basics'],
            learningObjectives: ['Eliminate API payload drift with shared Zod runtime schemas'],
            subtopics: ['TypeScript project references', 'Zod inference', 'Shared error envelopes'],
          },
          {
            title: 'Full-Stack Auth, Cookies & Data Isolation',
            description: 'Connect React auth context to HTTP-only cookie sessions and CSRF middleware.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['NPM Workspaces & Shared Zod Contracts'],
            learningObjectives: ['Ensure strict per-user authorization across all private endpoints'],
            subtopics: ['Credentialed fetch', 'CSRF double-submit', 'Protected routes'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Production Deployment & CI/CD',
        description: 'Ship reliably to Vercel, Render, and managed PostgreSQL.',
        topics: [
          {
            title: 'Serverless API Adapters & Managed Postgres',
            description: 'Deploy Express + Prisma onto serverless runtimes with pooled Neon connections.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 150,
            prerequisites: ['Full-Stack Auth, Cookies & Data Isolation'],
            learningObjectives: ['Configure environment secrets, build pipelines, and DB migrations'],
            subtopics: ['Vercel rewrites & functions', 'Prisma binaryTargets', 'CI build & test gates'],
          },
        ],
      },
    ],
  },

  {
    title: 'DevOps, Containers & Cloud Infrastructure',
    description:
      'Automate delivery and operate resilient cloud workloads: Linux, Docker, Kubernetes, Terraform IaC, GitHub Actions CI/CD, and observability.',
    category: 'DevOps & Cloud',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 90,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Linux, Containers & CI/CD',
        description: 'Package applications reproducibly and automate testing and releases.',
        topics: [
          {
            title: 'Dockerfiles, Multi-Stage Builds & Compose',
            description: 'Minimize container image footprints, manage volumes, and bridge networks.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['Unix Shell basics'],
            learningObjectives: ['Build lean non-root multi-stage Docker images'],
            subtopics: ['Layer caching', 'Multi-stage builds', 'Docker Compose', 'Container networking'],
            resources: [
              {
                title: 'ZUNO DevOps Engineer',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'DevOps and SRE skill progression map.',
              },
            ],
          },
          {
            title: 'GitHub Actions & Deployment Pipelines',
            description: 'Build, lint, test, security-scan, and deploy artifacts automatically.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 150,
            prerequisites: ['Dockerfiles, Multi-Stage Builds & Compose'],
            learningObjectives: ['Author cached CI workflows with environment protection gates'],
            subtopics: ['Matrix builds', 'Artifact caching', 'OIDC cloud auth'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Kubernetes, Terraform & Observability',
        description: 'Orchestrate clusters declaratively and monitor SLOs.',
        topics: [
          {
            title: 'Kubernetes Pods, Services, Ingress & Autoscaling',
            description: 'Deployments, readiness probes, ConfigMaps/Secrets, and HPA.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 270,
            prerequisites: ['Dockerfiles, Multi-Stage Builds & Compose'],
            learningObjectives: ['Configure zero-downtime rolling updates and health probes'],
            subtopics: ['Control plane & kubelet', 'Services & Ingress', 'Resource limits & HPA'],
            resources: [
              {
                title: 'Kubernetes Official Documentation',
                type: 'DOCUMENTATION',
                url: 'https://kubernetes.io/docs/home/',
                description: 'Official Kubernetes concepts and tutorials.',
              },
            ],
          },
          {
            title: 'Terraform IaC & Prometheus/Grafana Monitoring',
            description: 'Modular infrastructure-as-code, remote state, metrics, logs, and alerting.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 240,
            prerequisites: ['Kubernetes Pods, Services, Ingress & Autoscaling'],
            learningObjectives: ['Define SLIs/SLOs and alert on error budget burn'],
            subtopics: ['Terraform modules & state', 'RED/USE metrics', 'Distributed tracing'],
          },
        ],
      },
    ],
  },

  {
    title: 'Cybersecurity & Applied Cryptography',
    description:
      'Protect modern applications and networks: threat modeling, OWASP Top 10 defenses, applied cryptography, network security, and incident response.',
    category: 'Cybersecurity',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 90,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Security Foundations & Applied Cryptography',
        description: 'Understand confidentiality, integrity, authentication, and cryptographic primitives.',
        topics: [
          {
            title: 'CIA Triad, Threat Modeling (STRIDE) & Least Privilege',
            description: 'Identify attack surfaces, trust boundaries, and defense-in-depth controls.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: [],
            learningObjectives: ['Produce a STRIDE threat model for a web service'],
            subtopics: ['Attack trees', 'Principle of least privilege', 'Zero-trust concepts'],
            resources: [
              {
                title: 'ZUNO Cyber Security',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Cybersecurity career and skill roadmap.',
              },
            ],
          },
          {
            title: 'Symmetric/Asymmetric Crypto, Hashing & Key Management',
            description: 'AES-GCM, SHA-256, HMAC, Argon2id, Ed25519 signatures, and PKI.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['CIA Triad, Threat Modeling (STRIDE) & Least Privilege'],
            learningObjectives: ['Select safe cryptographic primitives and avoid common misuse'],
            subtopics: ['Authenticated encryption', 'Password hashing', 'Digital signatures', 'Secret rotation'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Application & Network Defense',
        description: 'Mitigate real-world web and infrastructure vulnerabilities.',
        topics: [
          {
            title: 'OWASP Top 10 & Secure Coding',
            description: 'Prevent SQLi, XSS, CSRF, SSRF, broken access control (IDOR), and supply-chain attacks.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Symmetric/Asymmetric Crypto, Hashing & Key Management'],
            learningObjectives: ['Audit APIs for IDOR, injection, and unsafe deserialization'],
            subtopics: ['Parameterized queries', 'CSP & output encoding', 'SSRF mitigation', 'Dependency auditing'],
            resources: [
              {
                title: 'OWASP Top Ten',
                type: 'DOCUMENTATION',
                url: 'https://owasp.org/www-project-top-ten/',
                description: 'Standard awareness document for web application security.',
              },
            ],
          },
          {
            title: 'Network Security, Firewalls & Security Operations',
            description: 'Packet filtering, IDS/IPS, SIEM log analysis, and incident forensics.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Computer Networks basics'],
            learningObjectives: ['Analyze suspicious network traffic and contain security incidents'],
            subtopics: ['WireGuard & VPNs', 'SIEM alerting', 'Digital forensics'],
          },
        ],
      },
    ],
  },

  {
    title: 'Machine Learning & Deep Learning Engineering',
    description:
      'From mathematical foundations to production models: linear algebra, scikit-learn, gradient boosting, PyTorch neural networks, transformers, and MLOps.',
    category: 'Machine Learning',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 120,
    dailyStudyMinutes: 90,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Math & Classical Machine Learning',
        description: 'Build intuition on tabular data, optimization, and generalization.',
        topics: [
          {
            title: 'Linear Algebra, Calculus & NumPy/Pandas',
            description: 'Vector spaces, matrix decompositions, gradients, and clean data wrangling.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['Python programming'],
            learningObjectives: ['Implement vectorized linear regression and gradient descent in NumPy'],
            subtopics: ['Matrix multiplication & eigenvalues', 'Partial derivatives', 'Data leakage prevention'],
            resources: [
              {
                title: 'ZUNO Machine Learning',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Machine Learning Engineer skill progression.',
              },
            ],
          },
          {
            title: 'Supervised & Unsupervised Learning (Scikit-Learn)',
            description: 'Regression, logistic classification, SVMs, random forests, XGBoost, and clustering.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 270,
            prerequisites: ['Linear Algebra, Calculus & NumPy/Pandas'],
            learningObjectives: ['Evaluate models with cross-validation, ROC-AUC, and bias-variance analysis'],
            subtopics: ['Bias-variance tradeoff', 'Decision trees & boosting', 'PCA & K-Means', 'Hyperparameter tuning'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Deep Learning, Transformers & MLOps',
        description: 'Train neural architectures in PyTorch and serve them reliably.',
        topics: [
          {
            title: 'Backpropagation, CNNs & PyTorch Fundamentals',
            description: 'Autograd, optimizers (AdamW), batch/layer norm, and convolutional architectures.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 300,
            prerequisites: ['Supervised & Unsupervised Learning (Scikit-Learn)'],
            learningObjectives: ['Build custom PyTorch Dataset, DataLoader, and training loops'],
            subtopics: ['Autograd & tensors', 'Regularization & dropout', 'ResNets & transfer learning'],
            resources: [
              {
                title: 'PyTorch Official Documentation',
                type: 'DOCUMENTATION',
                url: 'https://pytorch.org/docs/stable/index.html',
                description: 'PyTorch tensors, autograd, and neural net modules.',
              },
            ],
          },
          {
            title: 'Attention, Transformers & Model Deployment',
            description: 'Self-attention mechanics, fine-tuning, experiment tracking, and inference serving.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 270,
            prerequisites: ['Backpropagation, CNNs & PyTorch Fundamentals'],
            learningObjectives: ['Explain scaled dot-product attention and monitor model drift in production'],
            subtopics: ['Self-attention', 'LoRA fine-tuning', 'ONNX / TorchServe', 'Data & concept drift'],
          },
        ],
      },
    ],
  },

  {
    title: 'AI Engineering, RAG & LLM Agents',
    description:
      'Build production AI applications: LLM APIs, structured JSON outputs, Retrieval-Augmented Generation (RAG), tool-calling agents, and automated evals.',
    category: 'AI & LLM Systems',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 60,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Foundation Models & Structured Outputs',
        description: 'Control model reliability, latency, and schema compliance.',
        topics: [
          {
            title: 'Prompt Engineering & Structured JSON Validation',
            description: 'System instructions, few-shot grounding, JSON mode, and Zod/Pydantic validation.',
            difficulty: 'BEGINNER',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: ['Backend API basics'],
            learningObjectives: ['Guarantee type-safe LLM outputs with runtime schema validation'],
            subtopics: ['Context window budgeting', 'Temperature & sampling', 'Schema-enforced JSON'],
            resources: [
              {
                title: 'ZUNO AI Engineer',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'AI Engineer path for applied LLM systems.',
              },
            ],
          },
          {
            title: 'Embeddings, Vector Databases & Hybrid RAG',
            description: 'Chunking strategies, pgvector/Qdrant indexing, hybrid BM25 + semantic reranking.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['Prompt Engineering & Structured JSON Validation'],
            learningObjectives: ['Build a cited RAG pipeline minimizing hallucinations'],
            subtopics: ['Semantic chunking', 'Cosine similarity & HNSW', 'Cross-encoder reranking'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'AI Agents, Evaluation & Cost Control',
        description: 'Design safe tool-using agents and measure quality quantitatively.',
        topics: [
          {
            title: 'Tool Calling, Memory & Multi-Step Agent Loops',
            description: 'Function schemas, state machines, retries, and human-in-the-loop approvals.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 210,
            prerequisites: ['Embeddings, Vector Databases & Hybrid RAG'],
            learningObjectives: ['Orchestrate bounded agent loops with deterministic error recovery'],
            subtopics: ['Tool schemas', 'ReAct & planning loops', 'MCP integrations', 'Prompt caching'],
            resources: [
              {
                title: 'ZUNO AI Agents',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Designing, building, and shipping AI agents.',
              },
            ],
          },
          {
            title: 'LLM Evaluation Harnesses & Guardrails',
            description: 'Golden datasets, LLM-as-a-judge metrics, latency/cost budgets, and prompt-injection defense.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 180,
            prerequisites: ['Tool Calling, Memory & Multi-Step Agent Loops'],
            learningObjectives: ['Measure regression accuracy across prompt and model changes'],
            subtopics: ['Precision/recall for RAG', 'Token & quota controls', 'Prompt injection defense'],
          },
        ],
      },
    ],
  },

  {
    title: 'Data Engineering & Distributed Pipelines',
    description:
      'Design reliable data platforms: dimensional modeling, ETL/ELT orchestration, Apache Spark, Kafka streaming, and modern cloud data warehouses.',
    category: 'Data Engineering',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 75,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: 'Data Modeling & Batch Pipelines',
        description: 'Structure analytical schemas and idempotent ETL/ELT workflows.',
        topics: [
          {
            title: 'Dimensional Modeling (Star & Snowflake Schemas)',
            description: 'Fact vs dimension tables, slowly changing dimensions (SCD Type 2), and Parquet.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 150,
            prerequisites: ['SQL basics'],
            learningObjectives: ['Design warehouse schemas optimized for analytical aggregations'],
            subtopics: ['Columnar storage (Parquet)', 'SCD Type 1/2', 'Partitioning & clustering'],
            resources: [
              {
                title: 'ZUNO Data Engineer',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Data Engineer learning roadmap.',
              },
            ],
          },
          {
            title: 'Orchestration & Transformations (Airflow & dbt)',
            description: 'DAG scheduling, idempotent backfills, data quality tests, and lineage.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 210,
            prerequisites: ['Dimensional Modeling (Star & Snowflake Schemas)'],
            learningObjectives: ['Build tested dbt models orchestrated cleanly by DAGs'],
            subtopics: ['Idempotent runs', 'DAG dependencies', 'Schema & freshness tests'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Distributed Compute & Streaming',
        description: 'Process terabyte-scale batch and real-time event streams.',
        topics: [
          {
            title: 'Apache Spark & Lakehouse Formats (Iceberg/Delta)',
            description: 'RDD/DataFrame execution plans, shuffles, skew mitigation, and ACID lakehouses.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 240,
            prerequisites: ['Orchestration & Transformations (Airflow & dbt)'],
            learningObjectives: ['Minimize expensive Spark shuffles and manage partitioned lakehouse tables'],
            subtopics: ['Catalyst optimizer', 'Broadcast joins', 'Apache Iceberg snapshots'],
          },
          {
            title: 'Event Streaming with Kafka & Flink',
            description: 'Topics, consumer groups, delivery semantics, and windowed aggregations.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 210,
            prerequisites: ['Apache Spark & Lakehouse Formats (Iceberg/Delta)'],
            learningObjectives: ['Design at-least-once and effectively-once streaming pipelines'],
            subtopics: ['Partitions & offsets', 'Schema Registry', 'Watermarks & late data'],
          },
        ],
      },
    ],
  },

  {
    title: 'Computer Graphics, Shaders & Game Development',
    description:
      'Master real-time rendering and interactive simulations: 3D linear algebra, GPU pipelines, GLSL/WGSL shaders, physics, and Entity-Component-System architecture.',
    category: 'Graphics & Games',
    difficulty: 'INTERMEDIATE',
    targetDurationDays: 90,
    dailyStudyMinutes: 75,
    sections: [
      {
        phaseLabel: 'Phase 1',
        title: '3D Math & Graphics Pipeline',
        description: 'Understand transforms, projections, and how GPUs rasterize triangles.',
        topics: [
          {
            title: 'Vectors, Matrices, Quaternions & Camera Transforms',
            description: 'Model-View-Projection matrices, dot/cross products, and gimbal-lock-free rotations.',
            difficulty: 'INTERMEDIATE',
            priority: 'CRITICAL',
            estimatedMinutes: 180,
            prerequisites: ['Trigonometry & basic programming'],
            learningObjectives: ['Transform 3D world coordinates cleanly to clip and screen space'],
            subtopics: ['Homogeneous coordinates', 'Perspective projection', 'Quaternions & slerp'],
            resources: [
              {
                title: 'ZUNO Game Developer',
                type: 'DOCUMENTATION',
                url: 'https://developer.mozilla.org/en-US/docs/Learn',
                description: 'Client and engine game developer roadmap.',
              },
            ],
          },
          {
            title: 'Rasterization, Depth Buffers & WebGL/Three.js',
            description: 'Vertex buffers, UV mapping, Z-buffering, and draw-call batching.',
            difficulty: 'INTERMEDIATE',
            priority: 'HIGH',
            estimatedMinutes: 210,
            prerequisites: ['Vectors, Matrices, Quaternions & Camera Transforms'],
            learningObjectives: ['Render instanced 3D meshes at 60+ FPS with minimal draw calls'],
            subtopics: ['VAO / VBO', 'Texture mipmapping', 'Instanced rendering'],
          },
        ],
      },
      {
        phaseLabel: 'Phase 2',
        title: 'Shaders, Physics & Engine Architecture',
        description: 'Write custom GPU shaders and structure deterministic game loops.',
        topics: [
          {
            title: 'GLSL Shaders & Physically Based Rendering (PBR)',
            description: 'Vertex/fragment shaders, normal maps, metallic-roughness lighting, and post-processing.',
            difficulty: 'ADVANCED',
            priority: 'HIGH',
            estimatedMinutes: 240,
            prerequisites: ['Rasterization, Depth Buffers & WebGL/Three.js'],
            learningObjectives: ['Implement custom fragment shaders with lighting and shadow maps'],
            subtopics: ['Blinn-Phong vs PBR', 'Shadow mapping', 'Signed distance fields'],
          },
          {
            title: 'Fixed-Timestep Game Loops, ECS & Collision Detection',
            description: 'Entity-Component-System layout, spatial hashing, AABB/SAT collisions, and rigidbodies.',
            difficulty: 'ADVANCED',
            priority: 'CRITICAL',
            estimatedMinutes: 240,
            prerequisites: ['Vectors, Matrices, Quaternions & Camera Transforms'],
            learningObjectives: ['Decouple rendering interpolation from deterministic physics ticks'],
            subtopics: ['Fixed timestep', 'ECS data locality', 'BVH & spatial grids'],
          },
        ],
      },
    ],
  },
];
