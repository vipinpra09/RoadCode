import type { SeedSection } from './cs-roadmaps-data.js';

export const DSA_CURRICULUM_SECTIONS: SeedSection[] = [
  {
    phaseLabel: 'Phase 1',
    title: 'Programming Foundations & DSA Mathematics',
    description:
      'Build rock-solid programming fluency in Java, understand memory and recursion call stacks, and master the core math used throughout DSA.',
    topics: [
      {
        title: 'Introduction to DSA & Language Setup (Java)',
        description:
          'Understand what Data Structures and Algorithms are, why they matter in software engineering, and master Java fundamentals: variables, primitive vs reference types, operators, conditionals, loops, methods, and the call stack.',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 90,
        prerequisites: [],
        learningObjectives: [
          'Distinguish between primitive and reference types in Java memory',
          'Trace method calls and local variable frames on the call stack',
          'Write clean loops, conditionals, and modular helper methods',
        ],
        subtopics: [
          'Introduction to Data Structures and Algorithms',
          'Choosing a programming language',
          'Java programming fundamentals',
          'Variables, data types and operators',
          'Primitive and reference data types',
          'Conditional statements and loops',
          'Functions and methods',
          'Method calls and call stack',
        ],
        resources: [
          {
            title: 'Oracle Java Tutorials — Language Basics',
            type: 'DOCUMENTATION',
            url: 'https://docs.oracle.com/javase/tutorial/java/nutsandbolts/index.html',
            description: 'Official Java documentation covering variables, operators, and control flow.',
          },
          {
            title: 'GeeksforGeeks — Java Programming Language',
            type: 'ARTICLE',
            url: 'https://www.geeksforgeeks.org/java/',
            description: 'Structured Java syntax and core programming reference for DSA.',
          },
        ],
      },
      {
        title: 'Arrays, Strings & OOP Fundamentals in Java',
        description:
          'Master fixed-size arrays, dynamic ArrayLists, immutable Strings vs mutable StringBuilder/StringBuffer, and Object-Oriented Programming concepts needed to model custom data structures.',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 120,
        prerequisites: ['Introduction to DSA & Language Setup (Java)'],
        learningObjectives: [
          'Avoid O(n^2) string concatenation traps by using StringBuilder',
          'Implement clean classes, constructors, and interfaces for custom nodes and structures',
        ],
        subtopics: [
          'Arrays and strings fundamentals',
          'Java arrays and strings',
          'StringBuilder and StringBuffer',
          'Object-oriented programming fundamentals',
        ],
        resources: [
          {
            title: 'Oracle Java Docs — Arrays',
            type: 'DOCUMENTATION',
            url: 'https://docs.oracle.com/javase/tutorial/java/nutsandbolts/arrays.html',
            description: 'Official Java array declaration, indexing, and multi-dimensional arrays.',
          },
          {
            title: 'GeeksforGeeks — StringBuilder in Java',
            type: 'ARTICLE',
            url: 'https://www.geeksforgeeks.org/stringbuilder-class-in-java-with-examples/',
            description: 'Guide to mutable string building for linear-time string manipulation.',
          },
        ],
      },
      {
        title: 'Recursion Fundamentals & Call Stack',
        description:
          'Learn how functions call themselves, how stack frames grow and unwind, how to design base cases and recurrence relations, and how to trace factorials and Fibonacci.',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 120,
        prerequisites: ['Arrays, Strings & OOP Fundamentals in Java'],
        learningObjectives: [
          'Identify base cases and recursive relations to prevent stack overflow',
          'Trace recursive execution order and stack frame state step by step',
        ],
        subtopics: [
          'Recursion fundamentals',
          'Recursive call stack',
          'Base cases and recursive relations',
          'Factorials and Fibonacci',
        ],
        resources: [
          {
            title: 'VisuAlgo — Recursion Tree Visualizer',
            type: 'OTHER',
            url: 'https://visualgo.net/en/recursion',
            description: 'Interactive visualization of recursive call stacks and DAGs.',
          },
          {
            title: 'LeetCode — Fibonacci Number (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/fibonacci-number/',
            description: 'Practice base cases and simple recursive relations.',
          },
        ],
      },
      {
        title: 'Mathematical Foundations & Number Systems',
        description:
          'Build essential discrete math intuition for DSA: binary number representation, Euclidean GCD/LCM, prime checking, modular arithmetic, and bitwise operator basics.',
        difficulty: 'BEGINNER',
        priority: 'HIGH',
        estimatedMinutes: 120,
        prerequisites: ['Introduction to DSA & Language Setup (Java)'],
        learningObjectives: [
          'Compute GCD in O(log(min(a,b))) using the Euclidean algorithm',
          'Apply modular arithmetic rules to prevent integer overflow',
          'Convert between decimal and binary representations fluently',
        ],
        subtopics: [
          'Mathematical foundations for DSA',
          'Number systems and binary representation',
          'GCD and LCM',
          'Prime numbers',
          'Modular arithmetic',
          'Bitwise operators',
        ],
        resources: [
          {
            title: 'CP-Algorithms — Euclidean Algorithm for GCD',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/algebra/euclid-algorithm.html',
            description: 'Proof, complexity, and implementation of GCD and LCM.',
          },
          {
            title: 'LeetCode — Greatest Common Divisor of Strings (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/greatest-common-divisor-of-strings/',
            description: 'Apply GCD reasoning to string periodicity.',
          },
          {
            title: 'LeetCode — Count Primes (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/count-primes/',
            description: 'Classic prime counting problem introducing sieve optimization.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 2',
    title: 'Complexity Analysis & Problem-Solving Fundamentals',
    description:
      'Quantify algorithm efficiency with asymptotic notations, analyze recurrences, and translate problem constraints into target time complexities.',
    topics: [
      {
        title: 'Time & Space Complexity and Asymptotic Notations',
        description:
          'Master Big O, Big Omega, and Big Theta notations across best, average, and worst cases. Analyze nested loops, logarithmic halving, auxiliary space, recursive stack space, and in-place algorithms.',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 120,
        prerequisites: ['Recursion Fundamentals & Call Stack'],
        learningObjectives: [
          'Classify algorithms across O(1), O(log n), O(n), O(n log n), O(n^2), O(2^n), and O(n!)',
          'Distinguish auxiliary space from input space and account for recursion depth',
        ],
        subtopics: [
          'Time Complexity',
          'Space Complexity',
          'Asymptotic Notations',
          'Big O, Big Omega and Big Theta',
          'Best, Average and Worst Case',
          'O(1), O(log n), O(n), O(n log n), O(n²), O(2ⁿ), O(n!)',
          'Nested loops analysis',
          'Auxiliary space',
          'Recursive space complexity',
          'In-place algorithms',
        ],
        resources: [
          {
            title: 'GeeksforGeeks — Time & Space Complexity',
            type: 'ARTICLE',
            url: 'https://www.geeksforgeeks.org/time-complexity-and-space-complexity/',
            description: 'Comprehensive guide to asymptotic analysis and loop counting.',
          },
          {
            title: 'MIT OCW 6.006 — Introduction to Algorithms',
            type: 'COURSE',
            url: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/',
            description: 'MIT lectures on asymptotic complexity and algorithmic thinking.',
          },
        ],
      },
      {
        title: 'Amortized Analysis & Recurrence Relations',
        description:
          'Understand why dynamic array resizing and hash table insertions are O(1) amortized, and solve divide-and-conquer recurrences using Recursion Trees and the Master Theorem.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 120,
        prerequisites: ['Time & Space Complexity and Asymptotic Notations'],
        learningObjectives: [
          'Solve T(n) = aT(n/b) + f(n) recurrences via Master Theorem and Recursion Trees',
          'Explain amortized O(1) cost for ArrayList append and stack multi-pop',
        ],
        subtopics: [
          'Amortized Analysis',
          'Recurrence Relations',
          'Recursion Tree Method',
          'Master Theorem',
        ],
        resources: [
          {
            title: 'MIT OCW 6.006 — Recurrences & Sorting Analysis',
            type: 'COURSE',
            url: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/',
            description: 'Formal treatment of recurrence trees, Master Theorem, and amortized bounds.',
          },
        ],
      },
      {
        title: 'Constraint Analysis & Brute Force to Optimal Thinking',
        description:
          'Learn how to read input bounds (N <= 20, 10^3, 10^5, 10^9) to deduce the required complexity before coding, and systematically optimize brute-force solutions via time-space tradeoffs.',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 90,
        prerequisites: ['Time & Space Complexity and Asymptotic Notations'],
        learningObjectives: [
          'Map input constraints N to feasible complexities under a 1-second (~10^8 ops) budget',
          'Formulate a brute-force baseline first, then identify repeated work to optimize',
        ],
        subtopics: [
          'Brute Force vs Optimized Solutions',
          'Problem Constraints Analysis',
          'Input constraint interpretation',
          'Time-space tradeoffs',
        ],
        resources: [
          {
            title: 'USACO Guide — Time Complexity & Constraints',
            type: 'ARTICLE',
            url: 'https://usaco.guide/bronze/time-comp',
            description: 'Practical guide to estimating operations from problem constraints.',
          },
          {
            title: 'NeetCode — DSA Roadmap',
            type: 'OTHER',
            url: 'https://neetcode.io/roadmap',
            description: 'Structured pattern progression for coding interviews.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 3',
    title: 'Arrays, Strings & Core Interview Patterns',
    description:
      'Master the six foundational linear interview patterns—Two Pointers, Sliding Window, Prefix Sum, Hashing, Kadane, and Binary Search—plus matrix and string techniques.',
    topics: [
      {
        title: 'Pattern: Two Pointers',
        description:
          'What it means: Maintain two indices moving through a linear structure to eliminate redundant nested loops. When to use: Sorted arrays, pair/triplet sums, palindromes, or in-place partitioning. Clues: "sorted array", "pair with target", "remove duplicates in-place", "palindrome". Intuition: Monotonic movement lets one pointer advance while discarding impossible pairs. Approach: Initialize left/right (or slow/fast) pointers, check condition, advance the pointer that moves toward feasibility. Brute force: O(n^2) nested loops -> Optimized: O(n) time, O(1) space. Mistakes: Off-by-one loop bounds (< vs <=), skipping duplicate checks in 3Sum. Edge cases: Empty array, 1-2 elements, all duplicates.',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 150,
        prerequisites: ['Constraint Analysis & Brute Force to Optimal Thinking'],
        learningObjectives: [
          'Recognize opposite-direction, same-direction, and read/write pointer problems',
          'Reduce O(n^2) pair and triplet searches to O(n) or O(n^2) with O(1) extra space',
          'Handle duplicate elements cleanly in 3Sum and in-place array compaction',
        ],
        subtopics: [
          'Opposite-direction pointers',
          'Same-direction pointers',
          'Fast and slow pointers',
          'Read and write pointers',
          'In-place array modification',
          'Pair and triplet problems',
          'Palindrome problems',
        ],
        resources: [
          {
            title: 'LeetCode — Two Sum II (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/',
            description: 'Opposite-direction two pointers on a sorted array.',
          },
          {
            title: 'LeetCode — 3Sum (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/3sum/',
            description: 'Sort + two pointers with duplicate skipping.',
          },
          {
            title: 'LeetCode — Container With Most Water (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/container-with-most-water/',
            description: 'Greedy two-pointer shrinking on height boundaries.',
          },
        ],
      },
      {
        title: 'Pattern: Sliding Window',
        description:
          'What it means: Maintain a contiguous [left, right] window that expands and shrinks dynamically. When to use: Contiguous subarrays or substrings satisfying length, sum, or character-frequency constraints. Clues: "longest/shortest substring", "contiguous subarray of size K", "at most K distinct". Intuition: Reuse work from the previous window by adding the entering element and removing the leaving element. Approach: Expand right; while window is invalid (or valid for minimum window), shrink left and update best answer. Brute force: O(n^2) or O(n^3) checking all subarrays -> Optimized: O(n) time, O(k) space. Mistakes: Updating answer before restoring validity, forgetting negative numbers break monotonic shrinking. Edge cases: Window larger than array, K = 0, no valid window exists.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['Pattern: Two Pointers'],
        learningObjectives: [
          'Implement both fixed-size and variable-size sliding windows in O(n)',
          'Use atMost(K) - atMost(K - 1) to solve exactly-K subarray/substring problems',
        ],
        subtopics: [
          'Fixed-size sliding window',
          'Variable-size sliding window',
          'Longest valid window',
          'Smallest valid window',
          'Frequency-based sliding window',
          'At-most-K and exactly-K transformations',
        ],
        resources: [
          {
            title: 'LeetCode — Maximum Average Subarray I (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/maximum-average-subarray-i/',
            description: 'Fixed-size sliding window warm-up.',
          },
          {
            title: 'LeetCode — Longest Substring Without Repeating Characters (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/longest-substring-without-repeating-characters/',
            description: 'Variable-size window with character index/frequency map.',
          },
          {
            title: 'LeetCode — Minimum Window Substring (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/minimum-window-substring/',
            description: 'Classic smallest valid window with frequency matching.',
          },
        ],
      },
      {
        title: 'Pattern: Prefix Sum & Difference Arrays',
        description:
          'What it means: Precompute cumulative aggregates so range queries and subarray sums resolve in O(1). When to use: Repeated range sum queries, subarray sum equals K (especially with negatives), or batch range updates. Clues: "sum of range [L, R]", "count subarrays with sum K", "equilibrium/pivot index". Intuition: sum(L..R) = prefix[R+1] - prefix[L]. Approach: Build prefix array or maintain running sum + HashMap of seen prefix frequencies. Brute force: O(n^2) or O(n*Q) -> Optimized: O(n) build, O(1) query, O(n) space. Mistakes: Off-by-one on 0-indexed prefix arrays, forgetting {0: 1} base count in HashMap. Edge cases: Negative numbers, zero-sum subarrays, single-element queries.',
        difficulty: 'BEGINNER',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['Constraint Analysis & Brute Force to Optimal Thinking'],
        learningObjectives: [
          'Answer immutable range sum queries in O(1) using prefix sums',
          'Combine running prefix sum with a HashMap to count target-sum subarrays',
          'Apply difference arrays for O(1) range increment updates',
        ],
        subtopics: [
          'Basic prefix sum',
          'Suffix sum',
          'Range sum queries',
          'Prefix and suffix products',
          'Prefix sum with HashMap',
          'Subarray sum equals K',
          'Difference arrays',
        ],
        resources: [
          {
            title: 'LeetCode — Running Sum of 1d Array (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/running-sum-of-1d-array/',
            description: 'Foundational prefix sum construction.',
          },
          {
            title: 'LeetCode — Find Pivot Index (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/find-pivot-index/',
            description: 'Left prefix sum vs right suffix sum equilibrium.',
          },
          {
            title: 'LeetCode — Subarray Sum Equals K (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/subarray-sum-equals-k/',
            description: 'Prefix sum + HashMap pattern with negative numbers.',
          },
        ],
      },
      {
        title: 'Pattern: Hashing (HashMap & HashSet)',
        description:
          'What it means: Trade O(n) memory for O(1) average lookup, grouping, and frequency counting. When to use: Complement search, anagram grouping, duplicate checks, or O(1) membership tests. Clues: "find pair summing to target", "group by", "frequency", "longest consecutive". Intuition: Store seen values or canonical keys as you scan once. Approach: Choose a collision-resistant key (frequency tuple, sorted string, or value), query map before/during insertion. Brute force: O(n^2) linear scans -> Optimized: O(n) average time, O(n) space. Mistakes: Using mutable objects as map keys, ignoring worst-case hash collisions. Edge cases: Duplicate values, empty inputs, case sensitivity.',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 150,
        prerequisites: ['Constraint Analysis & Brute Force to Optimal Thinking'],
        learningObjectives: [
          'Design canonical keys for grouping problems like Group Anagrams',
          'Use HashSets to achieve O(n) sequence detection without sorting',
        ],
        subtopics: [
          'HashMap',
          'HashSet',
          'Frequency counting',
          'Complement lookup',
          'Grouping by keys',
          'Duplicate detection',
          'Prefix sum + HashMap',
          'Collision and complexity considerations',
        ],
        resources: [
          {
            title: 'LeetCode — Two Sum (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/two-sum/',
            description: 'Classic single-pass complement lookup using a HashMap.',
          },
          {
            title: 'LeetCode — Group Anagrams (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/group-anagrams/',
            description: 'Canonical key grouping with HashMap.',
          },
          {
            title: 'LeetCode — Longest Consecutive Sequence (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/longest-consecutive-sequence/',
            description: 'O(n) sequence-start detection using a HashSet.',
          },
          {
            title: 'VisuAlgo — Hash Table',
            type: 'OTHER',
            url: 'https://visualgo.net/en/hashtable',
            description: 'Visualize open addressing, chaining, and load factors.',
          },
        ],
      },
      {
        title: "Pattern: Kadane's Algorithm",
        description:
          "What it means: Dynamic local-best vs global-best tracking for contiguous subarray extrema. When to use: Maximum/minimum subarray sum, circular subarray sum, or maximum subarray product. Clues: 'contiguous subarray with largest sum/product'. Intuition: Either extend the current subarray or restart at nums[i] when the running prefix becomes harmful. Approach: cur = max(nums[i], cur + nums[i]); best = max(best, cur). Brute force: O(n^2) all subarrays -> Optimized: O(n) time, O(1) space. Mistakes: Initializing best to 0 when all elements are negative; forgetting to track both min and max for products. Edge cases: All-negative array, single element, zeros in product subarray.",
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 120,
        prerequisites: ['Pattern: Prefix Sum & Difference Arrays'],
        learningObjectives: [
          'Implement Kadane in O(n) time and O(1) space for max and min subarrays',
          'Extend Kadane to circular arrays and negative-flipping product subarrays',
        ],
        subtopics: [
          'Maximum subarray sum',
          'Minimum subarray sum',
          'Circular maximum subarray',
          'Maximum product subarray',
        ],
        resources: [
          {
            title: 'LeetCode — Maximum Subarray (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/maximum-subarray/',
            description: "Canonical Kadane's algorithm problem.",
          },
          {
            title: 'LeetCode — Maximum Sum Circular Subarray (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/maximum-sum-circular-subarray/',
            description: 'Combine max-Kadane and total - min-Kadane.',
          },
          {
            title: 'LeetCode — Maximum Product Subarray (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/maximum-product-subarray/',
            description: 'Track both running maximum and running minimum.',
          },
        ],
      },
      {
        title: 'Pattern: Binary Search on Arrays',
        description:
          'What it means: Halve a sorted or monotonic search space at each step. When to use: Sorted arrays, rotated sorted arrays, boundary finding (lower/upper bound), or O(log n) search requirements. Clues: "sorted array", "O(log n)", "first/last occurrence", "rotated sorted". Intuition: One comparison eliminates half of the remaining candidates. Approach: Set lo/hi invariants, compute mid = lo + (hi - lo) / 2, narrow half based on predicate. Brute force: O(n) linear scan -> Optimized: O(log n) time, O(1) space. Mistakes: Integer overflow in (lo + hi)/2, infinite loop when lo = mid without +1. Edge cases: Target absent, single element, duplicates around pivot.',
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 150,
        prerequisites: ['Constraint Analysis & Brute Force to Optimal Thinking'],
        learningObjectives: [
          'Write bug-free standard, lower-bound, and upper-bound binary search templates',
          'Identify which half is sorted in a rotated sorted array',
        ],
        subtopics: [
          'Standard binary search',
          'Lower bound and upper bound',
          'First and last occurrence',
          'Search insert position',
          'Search in rotated sorted array',
          'Binary search on answer',
        ],
        resources: [
          {
            title: 'LeetCode — Binary Search (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/binary-search/',
            description: 'Core O(log n) binary search implementation.',
          },
          {
            title: 'LeetCode — Find First and Last Position of Element (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/find-first-and-last-position-of-element-in-sorted-array/',
            description: 'Lower-bound and upper-bound boundary binary search.',
          },
          {
            title: 'LeetCode — Search in Rotated Sorted Array (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/search-in-rotated-sorted-array/',
            description: 'Modified binary search on piecewise-sorted arrays.',
          },
        ],
      },
      {
        title: 'Matrix Traversal, 2D Prefix Sums & String Techniques',
        description:
          'Consolidate array and string mastery with sorting-based problem solving, spiral/diagonal matrix traversals, in-place matrix rotation, 26-letter frequency arrays, anagram checks, and 2D prefix sums.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['Pattern: Hashing (HashMap & HashSet)', 'Pattern: Prefix Sum & Difference Arrays'],
        learningObjectives: [
          'Traverse and rotate 2D matrices in-place without extra grid allocation',
          'Compute O(1) submatrix sums using inclusion-exclusion 2D prefix sums',
        ],
        subtopics: [
          'Sorting-based problem solving',
          'Matrix traversal',
          'In-place transformations',
          'Character frequency arrays',
          'Anagram detection',
          'String matching fundamentals',
          '2D prefix sums',
        ],
        resources: [
          {
            title: 'LeetCode — Valid Anagram (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/valid-anagram/',
            description: 'Fixed 26-char frequency array comparison.',
          },
          {
            title: 'LeetCode — Spiral Matrix (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/spiral-matrix/',
            description: 'Boundary-shrinking 2D matrix traversal.',
          },
          {
            title: 'LeetCode — Range Sum Query 2D - Immutable (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/range-sum-query-2d-immutable/',
            description: '2D prefix sum inclusion-exclusion queries.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 4',
    title: 'Linked Lists, Stacks & Queues',
    description:
      'Master pointer-based structures, Floyd cycle detection, LRU Cache design, and monotonic stack/deque patterns.',
    topics: [
      {
        title: 'Linked Lists & Pointer Manipulation',
        description:
          "Master singly, doubly, and circular linked lists. Practice in-place reversal, fast/slow middle finding, Floyd's tortoise-and-hare cycle detection, merging, intersection, Nth-from-end removal, and O(1) LRU Cache design.",
        difficulty: 'BEGINNER',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['Pattern: Two Pointers'],
        learningObjectives: [
          'Use dummy head nodes and fast/slow pointers to avoid null-pointer edge cases',
          'Design an O(1) get/put LRU Cache combining a HashMap and Doubly Linked List',
        ],
        subtopics: [
          'Singly Linked List',
          'Doubly Linked List',
          'Circular Linked List',
          'Reversal of linked lists',
          'Middle of linked list',
          "Cycle detection using Floyd's algorithm",
          'Finding cycle starting point',
          'Merging sorted linked lists',
          'Intersection of linked lists',
          'Removing Nth node from end',
          'LRU Cache',
        ],
        resources: [
          {
            title: 'LeetCode — Reverse Linked List (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/reverse-linked-list/',
            description: 'Iterative and recursive pointer reversal.',
          },
          {
            title: 'LeetCode — Linked List Cycle (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/linked-list-cycle/',
            description: "Floyd's fast and slow pointer cycle detection.",
          },
          {
            title: 'LeetCode — Remove Nth Node From End of List (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/remove-nth-node-from-end-of-list/',
            description: 'Single-pass fixed-gap two pointers with dummy node.',
          },
          {
            title: 'LeetCode — LRU Cache (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/lru-cache/',
            description: 'HashMap + Doubly Linked List O(1) cache.',
          },
          {
            title: 'VisuAlgo — Linked List',
            type: 'OTHER',
            url: 'https://visualgo.net/en/list',
            description: 'Interactive pointer visualization for linked lists, stacks, and queues.',
          },
        ],
      },
      {
        title: 'Stacks & Expression Evaluation',
        description:
          'Understand LIFO stack mechanics, array/list implementations, balanced parentheses validation, Min Stack in O(1), and postfix/infix expression evaluation.',
        difficulty: 'BEGINNER',
        priority: 'HIGH',
        estimatedMinutes: 120,
        prerequisites: ['Linked Lists & Pointer Manipulation'],
        learningObjectives: [
          'Validate nested delimiters and evaluate Reverse Polish Notation in O(n)',
          'Track auxiliary state in a stack to support O(1) getMin()',
        ],
        subtopics: [
          'Stack implementation',
          'Parentheses validation',
          'Expression evaluation',
        ],
        resources: [
          {
            title: 'LeetCode — Valid Parentheses (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/valid-parentheses/',
            description: 'Classic LIFO bracket matching.',
          },
          {
            title: 'LeetCode — Min Stack (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/min-stack/',
            description: 'O(1) minimum tracking stack.',
          },
          {
            title: 'LeetCode — Evaluate Reverse Polish Notation (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/evaluate-reverse-polish-notation/',
            description: 'Postfix expression evaluation with a stack.',
          },
        ],
      },
      {
        title: 'Pattern: Monotonic Stack',
        description:
          'What it means: Maintain a stack whose elements are strictly increasing or decreasing to find nearest greater/smaller elements in O(n). When to use: Next/previous greater or smaller element, span, or histogram area problems. Clues: "next greater", "warmer day", "largest rectangle", "stock span". Intuition: Elements beaten by the current element can never be the next-greater/smaller answer for future elements, so pop them immediately. Approach: Store indices on stack; while current breaks monotonicity, pop and resolve popped index. Brute force: O(n^2) inner scan -> Optimized: O(n) amortized time (each index pushed/popped once), O(n) space. Mistakes: Pushing values instead of indices when distances/widths are needed; forgetting remaining stack items at the end. Edge cases: Strictly sorted input, all equal elements, single element.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['Stacks & Expression Evaluation'],
        learningObjectives: [
          'Distinguish monotonic increasing vs decreasing stacks for NGE/NSE/PGE/PSE',
          'Solve Largest Rectangle in Histogram in a single O(n) pass',
        ],
        subtopics: [
          'Monotonic Increasing Stack',
          'Monotonic Decreasing Stack',
          'Next Greater Element',
          'Next Smaller Element',
          'Previous Greater Element',
          'Previous Smaller Element',
          'Stock Span',
          'Largest Rectangle in Histogram',
          'Daily Temperatures',
        ],
        resources: [
          {
            title: 'LeetCode — Next Greater Element I (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/next-greater-element-i/',
            description: 'Foundational monotonic decreasing stack + map.',
          },
          {
            title: 'LeetCode — Daily Temperatures (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/daily-temperatures/',
            description: 'Index-based monotonic stack for waiting days.',
          },
          {
            title: 'LeetCode — Largest Rectangle in Histogram (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/largest-rectangle-in-histogram/',
            description: 'Previous & next smaller element boundaries in one pass.',
          },
        ],
      },
      {
        title: 'Queues, Deques & Pattern: Monotonic Queue',
        description:
          'What it means: Use FIFO queues, circular buffers, and double-ended monotonic deques to track sliding window extrema in O(1) per step. When to use: Sliding window maximum/minimum, BFS level traversal, or bounded-size buffers. Clues: "maximum in every window of size K", "circular buffer", "shortest path in unweighted grid". Intuition: A monotonic decreasing deque keeps the window max at front while evicting expired indices from front and dominated values from back. Approach: Pop out-of-window indices from front, pop smaller values from back, push current index, read front. Brute force: O(n*K) -> Optimized: O(n) time, O(K) space. Mistakes: Evicting by value instead of index, reading front before first full window. Edge cases: K = 1, K = n, descending array.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['Stacks & Expression Evaluation', 'Pattern: Sliding Window'],
        learningObjectives: [
          'Implement a Circular Queue using modular array indexing',
          'Solve Sliding Window Maximum in O(n) using a monotonic deque',
        ],
        subtopics: [
          'Queue implementation',
          'Circular Queue',
          'Deque',
          'Monotonic Deque',
          'Sliding Window Maximum',
          'BFS queue applications',
          'Priority Queue introduction',
        ],
        resources: [
          {
            title: 'LeetCode — Design Circular Queue (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/design-circular-queue/',
            description: 'Array-backed ring buffer implementation.',
          },
          {
            title: 'LeetCode — Sliding Window Maximum (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/sliding-window-maximum/',
            description: 'Canonical monotonic deque sliding window problem.',
          },
          {
            title: 'LeetCode — Implement Queue using Stacks (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/implement-queue-using-stacks/',
            description: 'Amortized O(1) queue using two stacks.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 5',
    title: 'Searching, Sorting & Advanced Binary Search',
    description:
      'Master all classical and linear-time sorting algorithms, 2D/peak search variants, and the Binary Search on Answer pattern.',
    topics: [
      {
        title: 'Searching Algorithms & 2D/Rotated Variants',
        description:
          'Compare linear search with iterative/recursive binary search, then extend binary search to 2D sorted matrices, rotated arrays, local peak elements, and nearly sorted arrays.',
        difficulty: 'BEGINNER',
        priority: 'HIGH',
        estimatedMinutes: 120,
        prerequisites: ['Pattern: Binary Search on Arrays'],
        learningObjectives: [
          'Map a 2D matrix index to a 1D binary search in O(log(m*n))',
          'Find local peaks in O(log n) using slope direction',
        ],
        subtopics: [
          'Linear Search',
          'Binary Search',
          'Recursive Binary Search',
          'Search in 2D Matrix',
          'Search in Rotated Sorted Array',
          'Peak Element',
          'Search in Nearly Sorted Array',
        ],
        resources: [
          {
            title: 'LeetCode — Search a 2D Matrix (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/search-a-2d-matrix/',
            description: 'Virtual 1D binary search over a row-sorted matrix.',
          },
          {
            title: 'LeetCode — Find Peak Element (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/find-peak-element/',
            description: 'Binary search on non-sorted arrays using neighbor slope.',
          },
          {
            title: 'LeetCode — Find Minimum in Rotated Sorted Array (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/find-minimum-in-rotated-sorted-array/',
            description: 'Locate rotation pivot in O(log n).',
          },
        ],
      },
      {
        title: 'Classical & Linear-Time Sorting Algorithms',
        description:
          'Understand comparison sorts (Bubble, Selection, Insertion, Merge, Quick, Heap Sort) and non-comparison linear sorts (Counting, Radix, Bucket Sort), including stability, worst-case bounds, and when to use each.',
        difficulty: 'BEGINNER',
        priority: 'HIGH',
        estimatedMinutes: 180,
        prerequisites: [
          'Recursion Fundamentals & Call Stack',
          'Time & Space Complexity and Asymptotic Notations',
        ],
        learningObjectives: [
          'Implement Merge Sort and Quick Sort (Lomuto/Hoare partition) from scratch',
          'Choose Counting/Radix/Bucket sort when key range is bounded',
        ],
        subtopics: [
          'Bubble Sort',
          'Selection Sort',
          'Insertion Sort',
          'Merge Sort',
          'Quick Sort',
          'Heap Sort',
          'Counting Sort',
          'Radix Sort',
          'Bucket Sort',
        ],
        resources: [
          {
            title: 'VisuAlgo — Sorting Algorithms',
            type: 'OTHER',
            url: 'https://visualgo.net/en/sorting',
            description: 'Step-by-step animation of comparison and counting sorts.',
          },
          {
            title: 'LeetCode — Sort an Array (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/sort-an-array/',
            description: 'Implement O(n log n) sorting without built-in sort.',
          },
          {
            title: 'LeetCode — Sort Colors (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/sort-colors/',
            description: 'Dutch National Flag 3-way partitioning in O(n).',
          },
        ],
      },
      {
        title: 'Pattern: Binary Search on Answer (Advanced)',
        description:
          'What it means: Binary search over a monotonic range of possible answers using a feasibility check helper. When to use: Minimize-the-maximum or maximize-the-minimum optimization problems. Clues: "minimum capacity/speed", "largest minimum distance", "split array into K parts". Intuition: If a value X is feasible, all values >= X (or <= X) are also feasible, creating a monotonic boolean predicate. Approach: Define [lo, hi] answer bounds, write O(n) canAchieve(mid), binary search the boundary. Brute force: O(n * Range) -> Optimized: O(n log(Range)) time, O(1) space. Mistakes: Wrong lo/hi initialization (e.g., max(nums) vs 0), overflow in feasibility sum. Edge cases: K = 1, K = n, single-element array.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['Searching Algorithms & 2D/Rotated Variants'],
        learningObjectives: [
          'Formulate monotonic feasibility predicates for allocation and scheduling problems',
          'Solve Aggressive Cows, Book Allocation, and Split Array Largest Sum uniformly',
        ],
        subtopics: [
          'Binary Search on Answer',
          'Minimum feasible answer',
          'Maximum feasible answer',
          'Search in Answer Space',
          'Allocation and partition problems',
          'Minimize Maximum / Maximize Minimum',
          'Aggressive Cows pattern',
          'Book Allocation pattern',
          'Split Array Largest Sum',
        ],
        resources: [
          {
            title: 'LeetCode — Koko Eating Bananas (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/koko-eating-bananas/',
            description: 'Find minimum feasible eating speed via answer-space binary search.',
          },
          {
            title: 'LeetCode — Capacity To Ship Packages Within D Days (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/capacity-to-ship-packages-within-d-days/',
            description: 'Book-allocation style binary search on ship capacity.',
          },
          {
            title: 'LeetCode — Split Array Largest Sum (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/split-array-largest-sum/',
            description: 'Minimize the maximum subarray sum across k partitions.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 6',
    title: 'Recursion & Backtracking',
    description:
      'Build systematic decision-tree thinking to generate subsets, permutations, combinations, and solve constraint-satisfaction puzzles.',
    topics: [
      {
        title: 'Advanced Recursion Patterns & Decision Trees',
        description:
          'Master parameterized vs functional recursion, multiple recursive branches, include/exclude subsequence generation, and recursion over arrays and strings.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: [
          'Recursion Fundamentals & Call Stack',
          'Arrays, Strings & OOP Fundamentals in Java',
        ],
        learningObjectives: [
          'Draw complete recursion trees and count branching factor & depth',
          'Choose between parameterized accumulator recursion and functional return recursion',
        ],
        subtopics: [
          'Recursion trees',
          'Parameterized recursion',
          'Functional recursion',
          'Multiple recursion calls',
          'Subsequence generation',
          'Include/exclude recursion',
          'Recursion on arrays and strings',
        ],
        resources: [
          {
            title: 'GeeksforGeeks — Recursion Practice Guide',
            type: 'ARTICLE',
            url: 'https://www.geeksforgeeks.org/recursion/',
            description: 'Recursion patterns, stack frames, and tree tracing.',
          },
          {
            title: 'LeetCode — Pow(x, n) (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/powx-n/',
            description: 'Divide-and-conquer binary exponentiation recursion.',
          },
          {
            title: 'LeetCode — Merge Two Sorted Lists (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/merge-two-sorted-lists/',
            description: 'Clean functional recursion on linked structures.',
          },
        ],
      },
      {
        title: 'Pattern: Subsets, Permutations & Combinations (Backtracking)',
        description:
          'What it means: Explore all valid choices in a decision tree and undo each choice (backtrack) on return. When to use: Generate all subsets, permutations, combinations, or valid parentheses. Clues: "return all possible", "all combinations summing to", N <= 20. Intuition: Build a candidate path step-by-step; append a copy at base case and pop before trying the next branch. Approach: Loop from startIdx (combinations/subsets) or use used[] (permutations), recurse, undo state. Brute force / Optimal: Exponential O(2^n * n) or O(n! * n) inherent to output size. Mistakes: Forgetting to copy the list before adding to result, duplicate results when input has repeats. Edge cases: Empty input, duplicate numbers (sort + skip), target <= 0.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['Advanced Recursion Patterns & Decision Trees'],
        learningObjectives: [
          'Handle duplicates in Subsets II, Combination Sum II, and Permutations II',
          'Distinguish index-advancing combinations from used-array permutations',
        ],
        subtopics: [
          'Subsets',
          'Subsets II',
          'Permutations',
          'Unique permutations',
          'Combinations',
          'Combination Sum',
          'Combination Sum II',
          'Generate Parentheses',
          'State restoration',
        ],
        resources: [
          {
            title: 'LeetCode — Subsets (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/subsets/',
            description: 'Power set generation via include/exclude or loop backtracking.',
          },
          {
            title: 'LeetCode — Combination Sum (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/combination-sum/',
            description: 'Unbounded reuse combination backtracking.',
          },
          {
            title: 'LeetCode — Permutations (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/permutations/',
            description: 'Order-sensitive backtracking with visited tracking.',
          },
          {
            title: 'LeetCode — Generate Parentheses (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/generate-parentheses/',
            description: 'Pruned backtracking with open/close counts.',
          },
        ],
      },
      {
        title: 'Pattern: Constraint Satisfaction & Grid Backtracking',
        description:
          'What it means: Backtrack over 2D grids or string partitions while pruning invalid branches early. When to use: Placing queens, solving Sudoku, grid word search, or palindrome partitioning. Clues: "place N queens", "solve Sudoku", "path in grid without revisiting". Intuition: Validate constraints before recursing so invalid partial states are pruned immediately. Approach: Mark cell/row/diag occupied, recurse to next cell/row, restore state on backtrack. Brute force: Try all placements -> Optimized: O(1) conflict sets (cols, diag1, diag2) + early pruning. Mistakes: Failing to unmark visited grid cells on return, wrong diagonal index formulas (r - c, r + c). Edge cases: Unsolvable board, 1x1 grid, all-palindrome string.',
        difficulty: 'ADVANCED',
        priority: 'HIGH',
        estimatedMinutes: 180,
        prerequisites: ['Pattern: Subsets, Permutations & Combinations (Backtracking)'],
        learningObjectives: [
          'Use O(1) bitset/boolean arrays for N-Queens column and diagonal conflicts',
          'Restore 2D grid visited state cleanly across recursive calls',
        ],
        subtopics: [
          'N-Queens',
          'Sudoku Solver',
          'Rat in a Maze',
          'Word Search',
          'Palindrome Partitioning',
          'Backtracking with pruning',
          'State restoration',
        ],
        resources: [
          {
            title: 'LeetCode — N-Queens (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/n-queens/',
            description: 'Classic constraint satisfaction with diagonal pruning.',
          },
          {
            title: 'LeetCode — Sudoku Solver (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/sudoku-solver/',
            description: '9x9 constraint backtracking with row/col/box sets.',
          },
          {
            title: 'LeetCode — Word Search (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/word-search/',
            description: '4-directional DFS backtracking on a character grid.',
          },
          {
            title: 'LeetCode — Palindrome Partitioning (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/palindrome-partitioning/',
            description: 'Backtracking string cuts with palindrome pruning.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 7',
    title: 'Trees, Binary Search Trees & Tries',
    description:
      'Master hierarchical data structures: binary tree traversals, tree recursion patterns, BST invariants, Tree DP, Binary Lifting, and prefix/bitwise Tries.',
    topics: [
      {
        title: 'Binary Tree Traversals & Core Properties',
        description:
          'Learn tree terminology, construction from traversals, recursive & iterative DFS (Preorder, Inorder, Postorder), BFS Level Order traversal, height/depth, diameter, and height-balanced checks.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: [
          'Stacks & Expression Evaluation',
          'Queues, Deques & Pattern: Monotonic Queue',
        ],
        learningObjectives: [
          'Implement Preorder, Inorder, Postorder (recursive & iterative) and Level Order BFS',
          'Compute tree diameter in O(n) by returning height while updating global max',
        ],
        subtopics: [
          'Tree terminology',
          'Binary Tree construction',
          'Preorder Traversal',
          'Inorder Traversal',
          'Postorder Traversal',
          'Level Order Traversal',
          'Recursive and iterative traversals',
          'Height and depth',
          'Diameter of Binary Tree',
          'Balanced Binary Tree',
        ],
        resources: [
          {
            title: 'LeetCode — Maximum Depth of Binary Tree (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/maximum-depth-of-binary-tree/',
            description: 'Foundational bottom-up tree recursion.',
          },
          {
            title: 'LeetCode — Diameter of Binary Tree (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/diameter-of-binary-tree/',
            description: 'Compute longest path via post-order height aggregation.',
          },
          {
            title: 'LeetCode — Binary Tree Level Order Traversal (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/binary-tree-level-order-traversal/',
            description: 'Level-by-level BFS using queue size snapshots.',
          },
        ],
      },
      {
        title: 'Binary Tree Path, View & Serialization Patterns',
        description:
          'Solve harder tree problems: Maximum Path Sum, Lowest Common Ancestor (LCA), Boundary, Vertical Order, Zigzag, Top/Bottom views, and Tree Serialization/Deserialization.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['Binary Tree Traversals & Core Properties'],
        learningObjectives: [
          'Separate "value returned to parent" from "global answer updated at node" in Path Sum',
          'Use (row, col) coordinates for Vertical Order, Top View, and Bottom View',
        ],
        subtopics: [
          'Maximum Path Sum',
          'Lowest Common Ancestor',
          'Boundary Traversal',
          'Vertical Order Traversal',
          'Zigzag Traversal',
          'Top and Bottom View',
          'Tree Serialization and Deserialization',
        ],
        resources: [
          {
            title: 'LeetCode — Lowest Common Ancestor of a Binary Tree (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/',
            description: 'Post-order split-point detection for LCA.',
          },
          {
            title: 'LeetCode — Binary Tree Maximum Path Sum (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/binary-tree-maximum-path-sum/',
            description: 'Clamp negative branches and track global max path.',
          },
          {
            title: 'LeetCode — Serialize and Deserialize Binary Tree (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/serialize-and-deserialize-binary-tree/',
            description: 'Encode/decode binary trees with null markers.',
          },
        ],
      },
      {
        title: 'Binary Search Trees (BST) & Order Statistics',
        description:
          'Leverage the BST ordering invariant (left < root < right) for O(h) search, insertion, deletion, range validation, Kth smallest/largest via inorder, Floor/Ceil, BST LCA, construction, and recovery.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['Binary Tree Traversals & Core Properties'],
        learningObjectives: [
          'Validate BSTs using min/max value bounds rather than local child checks',
          'Delete BST nodes cleanly across 0, 1, and 2-child cases',
        ],
        subtopics: [
          'BST insertion',
          'BST deletion',
          'Search in BST',
          'Validate BST',
          'Kth Smallest and Largest',
          'Floor and Ceil',
          'LCA in BST',
          'Construct BST from traversal',
          'Recover BST',
        ],
        resources: [
          {
            title: 'LeetCode — Validate Binary Search Tree (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/validate-binary-search-tree/',
            description: 'Enforce strict (min, max) range bounds recursively.',
          },
          {
            title: 'LeetCode — Kth Smallest Element in a BST (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/kth-smallest-element-in-a-bst/',
            description: 'Early-stop iterative inorder traversal.',
          },
          {
            title: 'LeetCode — Lowest Common Ancestor of a BST (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-search-tree/',
            description: 'O(h) BST split-point traversal.',
          },
          {
            title: 'VisuAlgo — Binary Search Tree',
            type: 'OTHER',
            url: 'https://visualgo.net/en/bst',
            description: 'Interactive BST insert, delete, and traversal animations.',
          },
        ],
      },
      {
        title: 'Advanced Tree Patterns (Tree DP, Binary Lifting & Euler Tour)',
        description:
          'Bridge interview trees and competitive programming: top-down vs bottom-up DFS, Tree DP states, Binary Lifting for O(log n) Kth ancestor & LCA, Euler Tour flattening, and Segment Tree introduction.',
        difficulty: 'ADVANCED',
        priority: 'MEDIUM',
        estimatedMinutes: 180,
        prerequisites: ['Binary Tree Path, View & Serialization Patterns'],
        learningObjectives: [
          'Flatten subtrees into contiguous array ranges using Euler Tour entry/exit times',
          'Compute O(log n) LCA queries via Binary Lifting ancestor tables',
        ],
        subtopics: [
          'DFS and BFS on trees',
          'Top-down and bottom-up recursion',
          'Tree DP',
          'Binary Lifting',
          'Euler Tour',
          'Segment Tree introduction',
        ],
        resources: [
          {
            title: 'USACO Guide — Euler Tour Technique',
            type: 'ARTICLE',
            url: 'https://usaco.guide/gold/tree-euler',
            description: 'Flatten trees for subtree queries and updates.',
          },
          {
            title: 'CP-Algorithms — LCA via Binary Lifting',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/graph/lca_binary_lifting.html',
            description: 'O(N log N) preprocessing and O(log N) LCA queries.',
          },
          {
            title: 'LeetCode — Binary Tree Cameras (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/binary-tree-cameras/',
            description: '3-state bottom-up Tree DP / greedy coverage.',
          },
        ],
      },
      {
        title: 'Tries (Prefix Trees & Bitwise Tries)',
        description:
          'Build character Tries for O(L) insert, search, delete, and prefix matching, combine Tries with grid backtracking in Word Search II, and use Bitwise Tries for Maximum XOR.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['Binary Tree Traversals & Core Properties'],
        learningObjectives: [
          'Implement TrieNode with 26-child array or HashMap and isEndOfWord flag',
          'Solve Maximum XOR of Two Numbers in O(32 * n) using a Bitwise Trie',
        ],
        subtopics: [
          'Trie implementation',
          'Insert, Search and Delete',
          'Prefix search',
          'Word Dictionary',
          'Word Search II',
          'Bitwise Trie',
          'Maximum XOR',
        ],
        resources: [
          {
            title: 'LeetCode — Implement Trie (Prefix Tree) (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/implement-trie-prefix-tree/',
            description: 'Core Trie insert, search, and startsWith operations.',
          },
          {
            title: 'LeetCode — Design Add and Search Words (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/design-add-and-search-words-data-structure/',
            description: 'Trie + DFS wildcard (.) matching.',
          },
          {
            title: 'LeetCode — Word Search II (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/word-search-ii/',
            description: 'Pruned Trie + grid backtracking.',
          },
          {
            title: 'LeetCode — Maximum XOR of Two Numbers in an Array (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/maximum-xor-of-two-numbers-in-an-array/',
            description: 'Greedy opposite-bit traversal on a Bitwise Trie.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 8',
    title: 'Heaps, Greedy Algorithms & Intervals',
    description:
      'Master priority queues, Top-K and Two Heaps streaming patterns, greedy proof intuition, and interval/sweep-line algorithms.',
    topics: [
      {
        title: 'Heaps, Priority Queues & Pattern: Top-K / Two Heaps',
        description:
          'What it means: Maintain extreme elements in O(log n) per update using binary heaps, or balance two heaps around a running median. When to use: Top-K largest/smallest, K-way merge, or streaming median. Clues: "Kth largest", "top K frequent", "merge K sorted", "median from data stream". Intuition: A min-heap of size K evicts anything smaller than the Kth largest; two balanced heaps expose the middle in O(1). Approach: Use Java PriorityQueue (min-heap by default, reverse comparator for max-heap) and enforce size/balance invariants. Brute force: O(n log n) full sort per query -> Optimized: O(n log K) or O(log n) per stream item, O(K) or O(n) space. Mistakes: Using max-heap instead of min-heap for Kth largest; forgetting to rebalance Two Heaps. Edge cases: K > n, duplicate frequencies, negative numbers.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: [
          'Binary Tree Traversals & Core Properties',
          'Classical & Linear-Time Sorting Algorithms',
        ],
        learningObjectives: [
          'Explain why bottom-up heapify runs in O(n) while n insertions take O(n log n)',
          'Implement Top-K, Merge K Sorted Lists, and Two Heaps Median',
        ],
        subtopics: [
          'Min Heap',
          'Max Heap',
          'Heap implementation',
          'Heapify',
          'PriorityQueue in Java',
          'Top K Elements',
          'Kth Largest and Smallest',
          'K Closest Elements',
          'Merge K Sorted Lists',
          'Find Median from Data Stream',
          'Two Heaps Pattern',
        ],
        resources: [
          {
            title: 'LeetCode — Kth Largest Element in an Array (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/kth-largest-element-in-an-array/',
            description: 'Size-K min-heap and Quickselect comparison.',
          },
          {
            title: 'LeetCode — Top K Frequent Elements (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/top-k-frequent-elements/',
            description: 'Frequency map + min-heap (or bucket sort).',
          },
          {
            title: 'LeetCode — Find Median from Data Stream (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/find-median-from-data-stream/',
            description: 'Canonical Two Heaps (max-heap + min-heap) pattern.',
          },
          {
            title: 'VisuAlgo — Binary Heap',
            type: 'OTHER',
            url: 'https://visualgo.net/en/heap',
            description: 'Visualize sift-up, sift-down, and O(n) heapify.',
          },
        ],
      },
      {
        title: 'Pattern: Greedy Algorithms',
        description:
          'What it means: Make the locally optimal choice at each step when the greedy-choice property holds. When to use: Activity selection, jump reachability, circular gas/fuel tours, Huffman coding, or job sequencing. Clues: "minimum jumps/platforms", "maximum non-overlapping activities", "can complete circuit". Intuition: Exchange arguments show replacing any other choice with the greedy one never worsens the solution. Approach: Sort by the key criterion (e.g., end time, ratio) or track running reach/balance in one pass. Brute force: O(2^n) or DP O(n^2) -> Optimized: O(n log n) or O(n) time, O(1) space. Mistakes: Assuming greedy works without checking counterexamples (e.g., 0/1 Knapsack needs DP). Edge cases: Ties in sorting keys, unreachable end state, single element.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['Classical & Linear-Time Sorting Algorithms'],
        learningObjectives: [
          'Verify whether a problem has greedy-choice property or requires DP',
          'Solve Activity Selection, Jump Game, Gas Station, and Huffman Coding',
        ],
        subtopics: [
          'Greedy choice property',
          'Activity Selection',
          'Interval Scheduling',
          'Fractional Knapsack',
          'Job Sequencing',
          'Jump Game',
          'Gas Station',
          'Huffman Coding',
          'Minimum Platforms',
          'Meeting Rooms',
        ],
        resources: [
          {
            title: 'LeetCode — Jump Game (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/jump-game/',
            description: 'Track farthest reachable index greedily in O(n).',
          },
          {
            title: 'LeetCode — Gas Station (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/gas-station/',
            description: 'Single-pass greedy start-index reset.',
          },
          {
            title: 'LeetCode — Assign Cookies (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/assign-cookies/',
            description: 'Two-pointer greedy matching after sorting.',
          },
        ],
      },
      {
        title: 'Pattern: Intervals & Sweep Line',
        description:
          'What it means: Sort [start, end] intervals or decompose them into +1/-1 events along a timeline. When to use: Merging overlaps, inserting intervals, counting max concurrent meetings, or finding intersections. Clues: "overlapping intervals", "meeting rooms", "merge ranges", "intersection of two lists". Intuition: Sorting by start (for merging) or end (for max non-overlapping) orders all potential conflicts adjacently. Approach: Sort intervals, compare current.start with last.end; or sort start/end events for Sweep Line. Brute force: O(n^2) pairwise overlap checks -> Optimized: O(n log n) time, O(n) space. Mistakes: Sorting by start instead of end when minimizing removals; mishandling touching endpoints [1,2] & [2,3]. Edge cases: Empty list, nested intervals [1,10] & [2,3], identical intervals.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['Pattern: Greedy Algorithms'],
        learningObjectives: [
          'Know when to sort by start time (Merge Intervals) vs end time (Non-overlapping)',
          'Use Sweep Line / difference events to count peak overlapping intervals',
        ],
        subtopics: [
          'Merge Intervals',
          'Insert Interval',
          'Non-overlapping Intervals',
          'Meeting Rooms I and II',
          'Minimum Meeting Rooms',
          'Interval Intersection',
          'Sweep Line Algorithm',
          'Difference Events',
        ],
        resources: [
          {
            title: 'LeetCode — Merge Intervals (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/merge-intervals/',
            description: 'Sort by start time and merge overlapping ranges.',
          },
          {
            title: 'LeetCode — Insert Interval (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/insert-interval/',
            description: 'Three-phase O(n) interval insertion.',
          },
          {
            title: 'LeetCode — Non-overlapping Intervals (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/non-overlapping-intervals/',
            description: 'Sort by end time to minimize interval removals.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 9',
    title: 'Graph Algorithms & Problem Patterns',
    description:
      'Master graph representations, BFS/DFS, grid & multi-source BFS, topological sorting, shortest paths, MST/DSU, and advanced connectivity algorithms.',
    topics: [
      {
        title: 'Graph Fundamentals & Representations',
        description:
          'Understand directed vs undirected and weighted vs unweighted graphs, and compare Adjacency Matrix, Adjacency List, and Edge List representations in Java.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 120,
        prerequisites: ['Binary Tree Traversals & Core Properties'],
        learningObjectives: [
          'Choose Adjacency List O(V+E) over Adjacency Matrix O(V^2) for sparse graphs',
          'Build weighted and unweighted adjacency lists cleanly in Java',
        ],
        subtopics: [
          'Directed and Undirected Graphs',
          'Weighted and Unweighted Graphs',
          'Adjacency Matrix',
          'Adjacency List',
          'Edge List',
          'Graph Representation in Java',
        ],
        resources: [
          {
            title: 'VisuAlgo — Graph Data Structures',
            type: 'OTHER',
            url: 'https://visualgo.net/en/graphds',
            description: 'Compare adjacency matrix, adjacency list, and edge list.',
          },
          {
            title: 'GeeksforGeeks — Graph Data Structure & Algorithms',
            type: 'ARTICLE',
            url: 'https://www.geeksforgeeks.org/graph-data-structure-and-algorithms/',
            description: 'Core graph terminology and Java representations.',
          },
          {
            title: 'LeetCode — Find the Town Judge (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/find-the-town-judge/',
            description: 'In-degree and out-degree graph modeling.',
          },
        ],
      },
      {
        title: 'Pattern: Graph Traversals (BFS, DFS, Grids & Cycle Detection)',
        description:
          'What it means: Explore vertices layer-by-layer (BFS) or depth-first (DFS) with visited tracking. When to use: Connected components, grid islands, flood fill, multi-source spreading, or cycle detection. Clues: "number of islands", "minimum steps in unweighted grid", "detect cycle". Intuition: Mark visited on enqueue (BFS) or entry (DFS) to visit each node/edge once. Approach: Standard BFS queue (enqueue all sources at t=0 for multi-source) or recursive DFS; use 3-color states for directed cycles vs parent-check for undirected cycles. Complexity: O(V + E) time, O(V) space. Mistakes: Marking visited on dequeue instead of enqueue (causes TLE), using undirected cycle logic on directed graphs. Edge cases: Disconnected components, self-loops, empty grid.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 210,
        prerequisites: ['Graph Fundamentals & Representations'],
        learningObjectives: [
          'Implement multi-source BFS for simultaneous spreading problems like Rotting Oranges',
          'Detect cycles in undirected (parent check) and directed (3-color/recStack) graphs',
        ],
        subtopics: [
          'BFS',
          'DFS',
          'Connected Components',
          'Grid BFS and DFS',
          'Flood Fill',
          'Number of Islands',
          'Multi-source BFS',
          'Cycle Detection in Directed Graphs',
          'Cycle Detection in Undirected Graphs',
        ],
        resources: [
          {
            title: 'LeetCode — Number of Islands (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/number-of-islands/',
            description: 'Grid connected-components traversal with DFS/BFS.',
          },
          {
            title: 'LeetCode — Rotting Oranges (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/rotting-oranges/',
            description: 'Canonical multi-source BFS level-time simulation.',
          },
          {
            title: 'LeetCode — Flood Fill (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/flood-fill/',
            description: 'Grid DFS/BFS with color-change guard.',
          },
          {
            title: 'VisuAlgo — Graph Traversal (DFS/BFS)',
            type: 'OTHER',
            url: 'https://visualgo.net/en/dfsbfs',
            description: 'Interactive BFS and DFS traversal visualizer.',
          },
        ],
      },
      {
        title: "Pattern: Topological Sorting (Kahn's & DFS)",
        description:
          "What it means: Linearly order a Directed Acyclic Graph (DAG) so every directed edge u -> v has u before v. When to use: Course prerequisites, build/dependency resolution, or DAG cycle detection. Clues: 'prerequisites', 'dependencies', 'valid build order', 'course schedule'. Intuition: Nodes with in-degree 0 have no unmet dependencies and can be processed immediately. Approach: Kahn's BFS (queue in-degree-0 nodes, decrement neighbors) or DFS post-order reversal. Complexity: O(V + E) time, O(V + E) space. Mistakes: Forgetting to check processedCount == V for cycle detection in Kahn's. Edge cases: Disconnected DAG, cycle present (impossible order), single node.",
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 150,
        prerequisites: ['Pattern: Graph Traversals (BFS, DFS, Grids & Cycle Detection)'],
        learningObjectives: [
          "Implement both Kahn's BFS in-degree algorithm and DFS post-order topological sort",
          'Detect impossible dependency cycles when processed count < V',
        ],
        subtopics: [
          "Kahn's Algorithm",
          'DFS-based Topological Sort',
          'Course Schedule',
          'Course Schedule II',
          'Dependency Resolution',
        ],
        resources: [
          {
            title: 'LeetCode — Course Schedule (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/course-schedule/',
            description: 'DAG cycle detection via topological sort.',
          },
          {
            title: 'LeetCode — Course Schedule II (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/course-schedule-ii/',
            description: 'Return a valid topological ordering.',
          },
          {
            title: 'CP-Algorithms — Topological Sort',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/graph/topological-sort.html',
            description: 'Theory, correctness proof, and implementation.',
          },
        ],
      },
      {
        title: 'Pattern: Shortest Path Algorithms',
        description:
          "What it means: Find minimum-cost paths from a source (or all pairs) using relaxation. When to use: Weighted networks, 0-1 edge weights, negative weights, or all-pairs distances. Clues: 'minimum cost/time to reach', 'network delay', 'within K stops'. Intuition: Greedily finalize the closest unsettled vertex (Dijkstra) or relax edges V-1 times (Bellman-Ford). Approach: Choose BFS (unweighted), 0-1 BFS (deque), Dijkstra (min-heap, non-negative weights), Bellman-Ford (negative weights / K stops), or Floyd-Warshall (all-pairs small V). Complexity: Dijkstra O((V+E) log V), Bellman-Ford O(VE), Floyd-Warshall O(V^3). Mistakes: Using Dijkstra with negative weights; skipping stale-distance check in PQ. Edge cases: Unreachable nodes, negative cycles, disconnected graph.",
        difficulty: 'ADVANCED',
        priority: 'CRITICAL',
        estimatedMinutes: 210,
        prerequisites: [
          'Pattern: Graph Traversals (BFS, DFS, Grids & Cycle Detection)',
          'Heaps, Priority Queues & Pattern: Top-K / Two Heaps',
        ],
        learningObjectives: [
          'Select the right shortest-path algorithm based on edge weights and V/E bounds',
          'Implement Dijkstra with lazy deletion and Bellman-Ford with K-stop cloning',
        ],
        subtopics: [
          'BFS Shortest Path',
          "Dijkstra's Algorithm",
          'Bellman-Ford',
          'Floyd-Warshall',
          '0-1 BFS',
        ],
        resources: [
          {
            title: 'LeetCode — Network Delay Time (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/network-delay-time/',
            description: "Standard single-source Dijkstra's algorithm.",
          },
          {
            title: 'LeetCode — Cheapest Flights Within K Stops (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/cheapest-flights-within-k-stops/',
            description: 'Bellman-Ford / level-constrained shortest path.',
          },
          {
            title: 'LeetCode — Shortest Path in Binary Matrix (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/shortest-path-in-binary-matrix/',
            description: '8-directional unweighted grid BFS shortest path.',
          },
          {
            title: 'VisuAlgo — Single-Source Shortest Paths',
            type: 'OTHER',
            url: 'https://visualgo.net/en/sssp',
            description: 'Interactive Dijkstra and Bellman-Ford visualizer.',
          },
        ],
      },
      {
        title: 'Minimum Spanning Tree & Disjoint Set Union (DSU)',
        description:
          'Connect all vertices with minimum total edge weight using Prim or Kruskal, powered by Disjoint Set Union (Union-Find) with Union by Rank and Path Compression.',
        difficulty: 'ADVANCED',
        priority: 'HIGH',
        estimatedMinutes: 180,
        prerequisites: ['Pattern: Graph Traversals (BFS, DFS, Grids & Cycle Detection)'],
        learningObjectives: [
          'Implement DSU with path compression and union by rank in O(alpha(N)) amortized time',
          'Build MSTs with Kruskal (edge sort + DSU) and Prim (min-heap)',
        ],
        subtopics: [
          "Prim's Algorithm",
          "Kruskal's Algorithm",
          'Disjoint Set Union',
          'Union by Rank',
          'Path Compression',
        ],
        resources: [
          {
            title: 'LeetCode — Redundant Connection (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/redundant-connection/',
            description: 'Cycle detection in undirected graphs via DSU.',
          },
          {
            title: 'LeetCode — Min Cost to Connect All Points (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/min-cost-to-connect-all-points/',
            description: 'Minimum Spanning Tree using Prim or Kruskal.',
          },
          {
            title: 'CP-Algorithms — Disjoint Set Union',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/data_structures/disjoint_set_union.html',
            description: 'Path compression, union by rank/size, and applications.',
          },
        ],
      },
      {
        title: 'Advanced Graph Patterns (Bipartite, SCC, Bridges & A*)',
        description:
          "Tackle advanced graph theory: 2-coloring bipartite graphs, Strongly Connected Components (Kosaraju & Tarjan), Bridges & Articulation Points, DAG shortest paths, and A* heuristic search.",
        difficulty: 'ADVANCED',
        priority: 'MEDIUM',
        estimatedMinutes: 210,
        prerequisites: [
          "Pattern: Topological Sorting (Kahn's & DFS)",
          'Pattern: Shortest Path Algorithms',
        ],
        learningObjectives: [
          'Check bipartiteness via 2-coloring BFS/DFS',
          'Find bridges and articulation points using tin[] and low[] timestamps in Tarjan DFS',
        ],
        subtopics: [
          'Bipartite Graph',
          'Graph Coloring',
          'Strongly Connected Components',
          "Kosaraju's Algorithm",
          "Tarjan's Algorithm",
          'Bridges and Articulation Points',
          'Network Connectivity',
          'Shortest Path in DAG',
          'A* Search fundamentals',
        ],
        resources: [
          {
            title: 'LeetCode — Is Graph Bipartite? (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/is-graph-bipartite/',
            description: '2-coloring BFS/DFS across disconnected components.',
          },
          {
            title: 'LeetCode — Critical Connections in a Network (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/critical-connections-in-a-network/',
            description: "Tarjan's bridge-finding algorithm.",
          },
          {
            title: 'CP-Algorithms — Finding Bridges',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/graph/bridge-searching.html',
            description: 'Entry time and low-link explanation for bridges.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 10',
    title: 'Dynamic Programming: Complete Pattern Coverage',
    description:
      'Master every major Dynamic Programming family—from 1D/Grid and Knapsack to Subsequence, String, Stock, Interval, Partition, Tree, DAG, Bitmask, and Digit DP.',
    topics: [
      {
        title: 'DP Foundations: Memoization, Tabulation & Space Optimization',
        description:
          'Learn when DP applies (overlapping subproblems + optimal substructure), how to define DP states and transitions, and the systematic 3-step progression: Recursion -> Top-Down Memoization -> Bottom-Up Tabulation -> Space Optimization.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 150,
        prerequisites: ['Advanced Recursion Patterns & Decision Trees'],
        learningObjectives: [
          'Convert any top-down memoized recurrence into bottom-up tabulation',
          'Compress 2D/1D DP tables to O(1) or O(W) rolling space',
        ],
        subtopics: [
          'Overlapping Subproblems',
          'Optimal Substructure',
          'Memoization',
          'Tabulation',
          'State Definition',
          'State Transition',
          'Base Cases',
          'Space Optimization',
          'Recursion to Memoization to Tabulation',
        ],
        resources: [
          {
            title: 'GeeksforGeeks — Dynamic Programming Guide',
            type: 'ARTICLE',
            url: 'https://www.geeksforgeeks.org/dynamic-programming/',
            description: 'Core DP principles, memoization vs tabulation.',
          },
          {
            title: 'NeetCode — Dynamic Programming Patterns',
            type: 'OTHER',
            url: 'https://neetcode.io/roadmap',
            description: 'Visual progression from 1D to 2D DP.',
          },
        ],
      },
      {
        title: 'DP Pattern 1: 1D Dynamic Programming',
        description:
          'What it means: State dp[i] depends on a constant number of previous indices. When to use: Linear counting or optimization along a 1D sequence. Clues: "number of ways to reach step N", "max sum with no adjacent elements". Intuition: Choices at index i only depend on i-1, i-2, etc. Approach: Define dp[i], initialize dp[0..1], iterate 2..n, then replace array with two variables. Brute force: O(2^n) recursion -> Optimized: O(n) time, O(1) space. Mistakes: Off-by-one base cases for n=0/n=1, invalid "0" decoding in Decode Ways. Edge cases: Empty/single element, leading zeros.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 150,
        prerequisites: ['DP Foundations: Memoization, Tabulation & Space Optimization'],
        learningObjectives: [
          'Solve Climbing Stairs, House Robber, and Decode Ways with O(1) space',
        ],
        subtopics: [
          'Fibonacci',
          'Climbing Stairs',
          'House Robber',
          'Maximum Sum of Non-Adjacent Elements',
          'Decode Ways',
        ],
        resources: [
          {
            title: 'LeetCode — Climbing Stairs (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/climbing-stairs/',
            description: 'Introductory 1D counting DP.',
          },
          {
            title: 'LeetCode — House Robber (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/house-robber/',
            description: 'Include/exclude 1D DP with non-adjacent constraint.',
          },
          {
            title: 'LeetCode — Decode Ways (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/decode-ways/',
            description: '1D string DP with 1-digit and 2-digit validity checks.',
          },
        ],
      },
      {
        title: 'DP Pattern 2: 2D and Grid DP',
        description:
          'What it means: State dp[r][c] aggregates optimal values or counts from top/left/diagonal neighbors. When to use: Path counting or min/max path sum on 2D grids or triangles. Clues: "move only right or down", "minimum path sum in grid". Intuition: Every cell (r, c) is reached from a small fixed set of prior cells. Approach: Initialize first row/col (or bottom row for Triangle), fill row-by-row, optimize to 1D row array. Brute force: O(2^(m+n)) -> Optimized: O(m*n) time, O(n) space. Mistakes: Forgetting obstacle cells reset ways to 0, out-of-bounds checks on triangle edges. Edge cases: 1x1 grid, obstacle at start or end.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['DP Pattern 1: 1D Dynamic Programming'],
        learningObjectives: [
          'Optimize 2D grid DP tables down to a single 1D rolling row',
        ],
        subtopics: [
          'Unique Paths',
          'Unique Paths II',
          'Minimum Path Sum',
          'Triangle',
          'Minimum Falling Path Sum',
        ],
        resources: [
          {
            title: 'LeetCode — Unique Paths (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/unique-paths/',
            description: 'Grid path counting DP.',
          },
          {
            title: 'LeetCode — Minimum Path Sum (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/minimum-path-sum/',
            description: '2D grid cost minimization.',
          },
          {
            title: 'LeetCode — Triangle (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/triangle/',
            description: 'Bottom-up 1D-space DP on triangular grids.',
          },
        ],
      },
      {
        title: 'DP Pattern 3: 0/1 & Unbounded Knapsack',
        description:
          'What it means: Choose subsets of items (at most once in 0/1, unlimited in Unbounded) to hit a capacity/target. When to use: Subset sum, equal partition, target sum, or coin change. Clues: "partition into equal sum", "minimum coins", "number of ways to make amount". Intuition: State (index, remainingCapacity) branches into pick vs skip. Approach: 0/1 space optimization loops capacity backwards (W -> w[i]); Unbounded loops capacity forwards (w[i] -> W). Brute force: O(2^n) -> Optimized: O(n * W) time, O(W) space. Mistakes: Wrong inner loop direction causing accidental item reuse in 0/1; integer overflow in coin-min + 1. Edge cases: Target = 0, odd total sum, unreachable amount.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['DP Pattern 2: 2D and Grid DP'],
        learningObjectives: [
          'Explain why 0/1 Knapsack iterates capacity backwards while Unbounded iterates forwards',
          'Reduce Subset Sum, Equal Partition, and Target Sum to one template',
        ],
        subtopics: [
          '0/1 Knapsack',
          'Unbounded Knapsack',
          'Subset Sum',
          'Equal Sum Partition',
          'Count Subsets with Given Sum',
          'Target Sum',
          'Coin Change',
          'Coin Change II',
        ],
        resources: [
          {
            title: 'LeetCode — Partition Equal Subset Sum (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/partition-equal-subset-sum/',
            description: '0/1 Knapsack boolean subset sum.',
          },
          {
            title: 'LeetCode — Coin Change (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/coin-change/',
            description: 'Unbounded Knapsack minimum coins.',
          },
          {
            title: 'LeetCode — Target Sum (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/target-sum/',
            description: 'Transform +/- assignment into subset-sum counting.',
          },
        ],
      },
      {
        title: 'DP Pattern 4: Subsequence DP (LCS, LIS & Edit Distance)',
        description:
          'What it means: Compare prefixes of two sequences (dp[i][j]) or extend increasing subsequences (dp[i]). When to use: Longest Common Subsequence, Longest Increasing Subsequence, palindromic subsequence, or string edit distance. Clues: "subsequence", "transform word1 to word2", "longest increasing". Intuition: Match characters at (i, j) to advance both, or take best of skipping/editing one side. Approach: 2D DP for LCS/Edit Distance (O(m*n)); O(n^2) DP or O(n log n) patience-sorting binary search for LIS. Brute force: O(2^n) -> Optimized: O(m*n) or O(n log n). Mistakes: Confusing subsequence with contiguous substring; forgetting base cases for empty string prefixes. Edge cases: Empty string, identical strings, strictly decreasing array.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 180,
        prerequisites: ['DP Pattern 2: 2D and Grid DP'],
        learningObjectives: [
          'Derive LCS, LPS, Shortest Common Supersequence, and Edit Distance from 2D prefix DP',
          'Optimize LIS from O(n^2) to O(n log n) using patience sorting + binary search',
        ],
        subtopics: [
          'Longest Common Subsequence',
          'Longest Increasing Subsequence',
          'Longest Palindromic Subsequence',
          'Longest Repeating Subsequence',
          'Edit Distance',
          'Shortest Common Supersequence',
        ],
        resources: [
          {
            title: 'LeetCode — Longest Common Subsequence (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/longest-common-subsequence/',
            description: 'Foundational two-string 2D DP.',
          },
          {
            title: 'LeetCode — Longest Increasing Subsequence (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/longest-increasing-subsequence/',
            description: 'O(n^2) DP and O(n log n) binary search tails array.',
          },
          {
            title: 'LeetCode — Edit Distance (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/edit-distance/',
            description: 'Insert, delete, replace transitions on two strings.',
          },
        ],
      },
      {
        title: 'DP Pattern 5: String DP',
        description:
          'What it means: Match patterns, wildcards, or distinct occurrences across two strings using dp[i][j]. When to use: Wildcard/regex matching, distinct subsequences, or palindrome cuts. Clues: "* or ? wildcard", ".* regex", "count distinct subsequences". Intuition: Special characters (*, ?) branch into 0-match vs 1+-match transitions. Approach: Handle empty-string + "*" base cases carefully, then fill dp[i][j]. Brute force: Exponential backtracking -> Optimized: O(m*n) time, O(n) space. Mistakes: Mishandling "a*" matching zero characters in base row/column. Edge cases: Consecutive "***", empty text with non-empty pattern.',
        difficulty: 'ADVANCED',
        priority: 'HIGH',
        estimatedMinutes: 180,
        prerequisites: ['DP Pattern 4: Subsequence DP (LCS, LIS & Edit Distance)'],
        learningObjectives: [
          'Model 0-or-more wildcard (*) transitions accurately in 2D DP',
        ],
        subtopics: [
          'Wildcard Matching',
          'Regular Expression Matching',
          'Distinct Subsequences',
          'Palindrome Partitioning II',
        ],
        resources: [
          {
            title: 'LeetCode — Distinct Subsequences (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/distinct-subsequences/',
            description: 'Counting subsequence matches in 2D DP.',
          },
          {
            title: 'LeetCode — Wildcard Matching (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/wildcard-matching/',
            description: '2D DP for ? and * wildcard matching.',
          },
          {
            title: 'LeetCode — Regular Expression Matching (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/regular-expression-matching/',
            description: '2D DP for . and * kleene-star regex semantics.',
          },
        ],
      },
      {
        title: 'DP Pattern 6: Stock Buy & Sell State Machine DP',
        description:
          'What it means: Track finite states (holding vs not holding, remaining transactions k, cooldown) across days. When to use: Stock trading problems with transaction limits, fees, or cooldowns. Clues: "at most K transactions", "cooldown of 1 day", "transaction fee". Intuition: At day i, transition between hold and sold/cash states. Approach: Maintain hold/cash (or dp[k][0/1]) variables and update in O(1) per day. Brute force: O(2^n) -> Optimized: O(n * k) or O(n) time, O(k) or O(1) space. Mistakes: Applying fee twice (both buy and sell), allowing buy on cooldown day. Edge cases: K >= n/2 (reduces to unlimited), decreasing prices.',
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['DP Pattern 1: 1D Dynamic Programming'],
        learningObjectives: [
          'Unify all 6 LeetCode Stock problems under a single state-machine framework',
        ],
        subtopics: [
          'Best Time to Buy and Sell Stock',
          'Unlimited Transactions',
          'At Most K Transactions',
          'Transaction Fee',
          'Cooldown',
        ],
        resources: [
          {
            title: 'LeetCode — Best Time to Buy and Sell Stock (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock/',
            description: 'Single transaction min-price tracking.',
          },
          {
            title: 'LeetCode — Best Time to Buy and Sell Stock with Cooldown (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock-with-cooldown/',
            description: '3-state (hold, sold, rest) state-machine DP.',
          },
          {
            title: 'LeetCode — Best Time to Buy and Sell Stock IV (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/best-time-to-buy-and-sell-stock-iv/',
            description: 'At most K transactions state-machine DP.',
          },
        ],
      },
      {
        title: 'DP Pattern 7: Interval DP',
        description:
          'What it means: Compute dp[i][j] for every subarray/interval [i..j] by trying all split points k in [i..j]. When to use: Matrix Chain Multiplication, Burst Balloons, Stick Cutting, or Boolean Parenthesization. Clues: "burst/merge adjacent items", "order of operations changes cost", N <= 300. Intuition: Solve smaller intervals first, or think of the LAST operation in [i..j] so subproblems stay independent. Approach: Iterate length L from 2..n, start i, end j, and split k. Complexity: O(n^3) time, O(n^2) space. Mistakes: Iterating i forward instead of by interval length; choosing first vs last balloon in Burst Balloons. Edge cases: Empty interval, length 1.',
        difficulty: 'ADVANCED',
        priority: 'MEDIUM',
        estimatedMinutes: 180,
        prerequisites: ['DP Pattern 4: Subsequence DP (LCS, LIS & Edit Distance)'],
        learningObjectives: [
          'Order loops by interval length and pick the last-operation split in Burst Balloons',
        ],
        subtopics: [
          'Matrix Chain Multiplication',
          'Burst Balloons',
          'Boolean Parenthesization',
          'Minimum Cost to Cut a Stick',
        ],
        resources: [
          {
            title: 'LeetCode — Burst Balloons (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/burst-balloons/',
            description: 'Canonical interval DP choosing the last balloon to burst.',
          },
          {
            title: 'LeetCode — Minimum Cost to Cut a Stick (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/minimum-cost-to-cut-a-stick/',
            description: 'Interval DP over sorted cut coordinates.',
          },
          {
            title: 'USACO Guide — Range DP',
            type: 'ARTICLE',
            url: 'https://usaco.guide/gold/range-dp',
            description: 'Interval DP patterns and loop ordering.',
          },
        ],
      },
      {
        title: 'DP Pattern 8: Partition DP',
        description:
          'What it means: Partition a linear array/string into contiguous segments with optimal cost via dp[i] = best over j < i. When to use: Minimum palindrome cuts, max-sum K-length partitions, or word break. Clues: "partition into substrings/subarrays of size at most K", "minimum cuts". Intuition: Try all valid last segments [j..i] and combine with optimal dp[j-1]. Approach: Precompute segment validity (e.g., isPal[j][i]) in O(n^2), then run partition DP. Complexity: O(n^2) or O(n * K) time. Mistakes: Recomputing palindrome checks inside the inner loop (O(n^3)). Edge cases: Single character, whole string is valid.',
        difficulty: 'ADVANCED',
        priority: 'MEDIUM',
        estimatedMinutes: 150,
        prerequisites: ['DP Pattern 4: Subsequence DP (LCS, LIS & Edit Distance)'],
        learningObjectives: [
          'Precompute segment predicates to keep partition DP at O(n^2)',
        ],
        subtopics: [
          'Palindrome Partitioning',
          'Partition Array for Maximum Sum',
          'Minimum Cost Partitioning',
        ],
        resources: [
          {
            title: 'LeetCode — Palindrome Partitioning II (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/palindrome-partitioning-ii/',
            description: 'Minimum cuts for palindrome partitioning in O(n^2).',
          },
          {
            title: 'LeetCode — Partition Array for Maximum Sum (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/partition-array-for-maximum-sum/',
            description: 'Front-partition DP with bounded subarray length K.',
          },
          {
            title: 'LeetCode — Word Break (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/word-break/',
            description: '1D prefix-partition DP with dictionary lookup.',
          },
        ],
      },
      {
        title: 'DP Pattern 9: DP on Trees',
        description:
          'What it means: Compute DP states for each subtree bottom-up during post-order DFS. When to use: Maximum independent set on trees, House Robber III, or tree diameter/rerooting. Clues: "select non-adjacent nodes in tree", "optimal subtree value". Intuition: Each child returns a fixed tuple of states (e.g., [takeNode, skipNode]) to its parent. Approach: Post-order DFS returning state tuple per node. Complexity: O(N) time, O(H) stack space. Mistakes: Mutating shared global state instead of returning clean tuples. Edge cases: Null root, single node, skewed tree.',
        difficulty: 'ADVANCED',
        priority: 'MEDIUM',
        estimatedMinutes: 150,
        prerequisites: [
          'DP Pattern 1: 1D Dynamic Programming',
          'Binary Tree Path, View & Serialization Patterns',
        ],
        learningObjectives: [
          'Model [rob, notRob] subtree state tuples cleanly in post-order DFS',
        ],
        subtopics: [
          'House Robber III',
          'Maximum Independent Set fundamentals',
          'Tree Diameter DP',
        ],
        resources: [
          {
            title: 'LeetCode — House Robber III (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/house-robber-iii/',
            description: 'Classic [withRoot, withoutRoot] Tree DP.',
          },
          {
            title: 'USACO Guide — DP on Trees',
            type: 'ARTICLE',
            url: 'https://usaco.guide/gold/dp-trees',
            description: 'Subtree DP and all-roots rerooting techniques.',
          },
        ],
      },
      {
        title: 'DP Pattern 10: DP on Graphs and DAGs',
        description:
          'What it means: Evaluate DP transitions along topological order in a DAG (or K-step layered graph). When to use: Longest/shortest path in a DAG, number of paths in a DAG, or state-augmented shortest paths. Clues: "directed acyclic graph", "longest increasing path in matrix". Intuition: Topological ordering guarantees all predecessors are finalized before a node is evaluated. Approach: Run Kahn/DFS topo sort (or memoized DFS on DAG) and relax dp[v] from dp[u]. Complexity: O(V + E) time. Mistakes: Applying DAG DP without confirming the graph has no cycles. Edge cases: Multiple sources, disconnected DAG.',
        difficulty: 'ADVANCED',
        priority: 'MEDIUM',
        estimatedMinutes: 150,
        prerequisites: [
          'DP Pattern 1: 1D Dynamic Programming',
          "Pattern: Topological Sorting (Kahn's & DFS)",
        ],
        learningObjectives: [
          'Compute longest and shortest paths in a DAG in O(V + E) via topological DP',
        ],
        subtopics: [
          'Longest Path in DAG',
          'Shortest Path in DAG',
          'DP with Topological Ordering',
        ],
        resources: [
          {
            title: 'LeetCode — Longest Increasing Path in a Matrix (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/longest-increasing-path-in-a-matrix/',
            description: 'Memoized DFS / topological DP on an implicit grid DAG.',
          },
          {
            title: 'LeetCode — Cheapest Flights Within K Stops (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/cheapest-flights-within-k-stops/',
            description: 'Layered graph DP over stop counts.',
          },
        ],
      },
      {
        title: 'DP Pattern 11: Bitmask DP',
        description:
          'What it means: Encode a small set of visited/used elements (N <= 20) as an integer bitmask in dp[mask] or dp[mask][last]. When to use: Traveling Salesman Problem, Hamiltonian paths, or K-subset assignment. Clues: N <= 20, "visit all nodes", "assign N tasks to N workers". Intuition: Bit i of mask is 1 iff item i is already used, compressing subset state into O(2^N) integers. Approach: Iterate mask 0..(1<<N)-1 and transition by setting an unset bit. Complexity: O(2^N * N) or O(2^N * N^2) time, O(2^N * N) space. Mistakes: Operator precedence bugs with (mask & (1 << i)) == 0. Edge cases: N = 1, disconnected nodes.',
        difficulty: 'EXPERT',
        priority: 'MEDIUM',
        estimatedMinutes: 180,
        prerequisites: ['DP Pattern 3: 0/1 & Unbounded Knapsack'],
        learningObjectives: [
          'Encode subset states into bitmasks for TSP and assignment problems when N <= 20',
        ],
        subtopics: [
          'State compression',
          'Traveling Salesman Problem',
          'Assignment Problems',
        ],
        resources: [
          {
            title: 'USACO Guide — Bitmask DP',
            type: 'ARTICLE',
            url: 'https://usaco.guide/gold/dp-bitmasks',
            description: 'Subset state compression and TSP transitions.',
          },
          {
            title: 'LeetCode — Partition to K Equal Sum Subsets (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/partition-to-k-equal-sum-subsets/',
            description: 'Subset bitmask DP / pruned backtracking.',
          },
          {
            title: 'LeetCode — Shortest Path Visiting All Nodes (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/shortest-path-visiting-all-nodes/',
            description: 'BFS over (node, visitedMask) state space.',
          },
        ],
      },
      {
        title: 'DP Pattern 12: Digit DP',
        description:
          'What it means: Count numbers in [L, R] satisfying digit-level properties by building digits left-to-right with (pos, tight, state). When to use: Counting integers up to 10^18 with digit sum, no-adjacent-equal, or digit-set rules. Clues: "count numbers in [1, N] where N <= 10^9+", "digit sum". Intuition: Track a tight boolean indicating whether the prefix still matches N\'s digits, bounding the next digit to [0..N[pos]] vs [0..9]. Approach: Solve f(R) - f(L - 1) using memoized digit recursion. Complexity: O(digits * states * 10). Mistakes: Forgetting leading-zero state when 0s affect validity. Edge cases: L = 0, N = 0, single-digit bounds.',
        difficulty: 'EXPERT',
        priority: 'LOW',
        estimatedMinutes: 180,
        prerequisites: ['DP Pattern 2: 2D and Grid DP'],
        learningObjectives: [
          'Implement (pos, tight, leadingZero) Digit DP for large range counting',
        ],
        subtopics: [
          'Digit constraints',
          'Counting numbers in ranges',
          'State-based digit transitions',
        ],
        resources: [
          {
            title: 'USACO Guide — Digit DP',
            type: 'ARTICLE',
            url: 'https://usaco.guide/gold/digit-dp',
            description: 'Tight-bound digit transition template.',
          },
          {
            title: 'LeetCode — Numbers At Most N Given Digit Set (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/numbers-at-most-n-given-digit-set/',
            description: 'Count valid numbers <= N from an allowed digit set.',
          },
          {
            title: 'LeetCode — Number of Digit One (Hard)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/number-of-digit-one/',
            description: 'Count digit occurrences across [1, n].',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 11',
    title: 'Bit Manipulation, Mathematics & Advanced Techniques',
    description:
      'Master bit-level tricks, number theory & combinatorics, range-query trees (Fenwick, Segment Tree, Sparse Table), and advanced string/geometric algorithms.',
    topics: [
      {
        title: 'Pattern: Bit Manipulation & Bitmasking',
        description:
          "What it means: Manipulate individual bits directly using AND, OR, XOR, NOT, and shifts in O(1) operations. When to use: Unique element via XOR, power-of-two checks, set-bit counting, or subset generation. Clues: 'appears once while others appear twice/thrice', 'O(1) space', 'without + operator'. Intuition: a ^ a = 0 and a ^ 0 = a cancels pairs; n & (n - 1) clears the lowest set bit. Approach: Apply bit masks (1 << i), Brian Kernighan's loop, or bit-wise carry addition. Complexity: O(1) or O(log N) per number, O(1) space. Mistakes: Signed right shift (>>) vs unsigned (>>>) in Java; operator precedence (& lower than ==). Edge cases: Negative numbers (two's complement), 0, Integer.MIN_VALUE.",
        difficulty: 'INTERMEDIATE',
        priority: 'HIGH',
        estimatedMinutes: 150,
        prerequisites: ['Mathematical Foundations & Number Systems'],
        learningObjectives: [
          "Apply Brian Kernighan's n & (n - 1) and XOR cancellation fluently",
          'Generate all 2^n subsets iteratively using integer bitmasks',
        ],
        subtopics: [
          'AND, OR, XOR, NOT',
          'Left and Right Shift',
          'Set, Clear and Toggle Bits',
          'Check ith Bit',
          'Count Set Bits',
          "Brian Kernighan's Algorithm",
          'Power of Two',
          'XOR Properties',
          'Single Number Problems',
          'Bitmasking',
          'Subsets using Bits',
          'Bitwise Trie',
        ],
        resources: [
          {
            title: 'LeetCode — Single Number (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/single-number/',
            description: 'XOR cancellation in O(n) time and O(1) space.',
          },
          {
            title: 'LeetCode — Counting Bits (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/counting-bits/',
            description: 'Bit DP + n & (n - 1) set-bit counting.',
          },
          {
            title: 'LeetCode — Sum of Two Integers (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/sum-of-two-integers/',
            description: 'Half-adder addition using XOR and AND-shift carry.',
          },
          {
            title: 'CP-Algorithms — Bit Manipulation',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/algebra/bit-manipulation.html',
            description: 'Reference for bit tricks and built-in popcount.',
          },
        ],
      },
      {
        title: 'Number Theory, Modular Arithmetic & Combinatorics',
        description:
          'Master Sieve of Eratosthenes O(n log log n), Extended Euclidean Algorithm, modular exponentiation, modular inverse (Fermat/Extended Euclid), nCr combinatorics, and Matrix Exponentiation.',
        difficulty: 'ADVANCED',
        priority: 'MEDIUM',
        estimatedMinutes: 180,
        prerequisites: ['Mathematical Foundations & Number Systems'],
        learningObjectives: [
          'Compute a^b mod M in O(log b) via binary exponentiation',
          'Precompute factorials and modular inverses for O(1) nCr mod P queries',
        ],
        subtopics: [
          'Prime Number Algorithms',
          'Sieve of Eratosthenes',
          'GCD and Extended Euclidean Algorithm',
          'Modular Arithmetic',
          'Modular Exponentiation',
          'Modular Inverse',
          'Combinatorics',
          'Permutations and Combinations',
          'Fast Exponentiation',
          'Matrix Exponentiation fundamentals',
        ],
        resources: [
          {
            title: 'CP-Algorithms — Sieve of Eratosthenes',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/algebra/sieve-of-eratosthenes.html',
            description: 'Prime sieve optimizations and segmented sieve.',
          },
          {
            title: 'CP-Algorithms — Binary Exponentiation',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/algebra/binary-exp.html',
            description: 'Fast modular and matrix exponentiation.',
          },
          {
            title: 'LeetCode — Count Primes (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/count-primes/',
            description: 'Implement Sieve of Eratosthenes efficiently.',
          },
        ],
      },
      {
        title: 'Advanced Data Structures (Segment Tree, Fenwick Tree & Sparse Table)',
        description:
          'Support dynamic range queries and updates in O(log n) using Fenwick Trees (BIT) and Segment Trees with Lazy Propagation, plus O(1) idempotent RMQ via Sparse Tables and Ordered Sets.',
        difficulty: 'EXPERT',
        priority: 'MEDIUM',
        estimatedMinutes: 240,
        prerequisites: [
          'Binary Tree Traversals & Core Properties',
          'Minimum Spanning Tree & Disjoint Set Union (DSU)',
        ],
        learningObjectives: [
          'Implement a Fenwick Tree (BIT) in 15 lines using i & -i',
          'Build a Segment Tree with Lazy Propagation for O(log n) range updates',
        ],
        subtopics: [
          'Fenwick Tree / Binary Indexed Tree',
          'Segment Tree',
          'Lazy Propagation',
          'Sparse Table',
          'Ordered Sets',
          'Disjoint Set Union',
          'Persistent Data Structure fundamentals',
        ],
        resources: [
          {
            title: 'CP-Algorithms — Segment Tree',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/data_structures/segment_tree.html',
            description: 'Build, point/range queries, and lazy propagation.',
          },
          {
            title: 'CP-Algorithms — Fenwick Tree (BIT)',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/data_structures/fenwick.html',
            description: 'Prefix sums and point updates in O(log n).',
          },
          {
            title: 'LeetCode — Range Sum Query - Mutable (Medium)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/range-sum-query-mutable/',
            description: 'Apply Fenwick Tree or Segment Tree to mutable range sums.',
          },
          {
            title: 'VisuAlgo — Segment Tree',
            type: 'OTHER',
            url: 'https://visualgo.net/en/segmenttree',
            description: 'Interactive Segment Tree and Lazy Propagation visualizer.',
          },
        ],
      },
      {
        title: 'Advanced String & Algorithmic Techniques (KMP, Rabin-Karp, Z, Geometry)',
        description:
          "Master linear-time string matching (KMP LPS array, Rabin-Karp rolling hash, Z Algorithm, Manacher's longest palindrome), plus Sweep Line, Computational Geometry, Meet in the Middle, and Randomized Algorithms.",
        difficulty: 'EXPERT',
        priority: 'LOW',
        estimatedMinutes: 210,
        prerequisites: [
          'Pattern: Hashing (HashMap & HashSet)',
          'Pattern: Intervals & Sweep Line',
        ],
        learningObjectives: [
          'Build the KMP prefix function (LPS) and Z-array in O(n + m)',
          'Use Meet in the Middle to solve N <= 40 subset problems in O(2^(N/2))',
        ],
        subtopics: [
          'KMP String Matching',
          'Rabin-Karp',
          'Z Algorithm',
          "Manacher's Algorithm",
          'Rolling Hash',
          'Computational Geometry fundamentals',
          'Sweep Line',
          'Meet in the Middle',
          'Randomized Algorithms fundamentals',
        ],
        resources: [
          {
            title: 'CP-Algorithms — Prefix Function (KMP)',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/string/prefix-function.html',
            description: 'O(n + m) pattern matching and KMP automaton.',
          },
          {
            title: 'CP-Algorithms — Z-function',
            type: 'ARTICLE',
            url: 'https://cp-algorithms.com/string/z-function.html',
            description: 'Linear-time Z-array construction and applications.',
          },
          {
            title: 'LeetCode — Find the Index of the First Occurrence in a String (Easy)',
            type: 'OTHER',
            url: 'https://leetcode.com/problems/find-the-index-of-the-first-occurrence-in-a-string/',
            description: 'Practice KMP / Rabin-Karp / Z-Algorithm.',
          },
        ],
      },
    ],
  },
  {
    phaseLabel: 'Phase 12',
    title: 'Interview Preparation & Competitive Problem Solving',
    description:
      'Synthesize all patterns under timed interview conditions: decode unknown problems, communicate tradeoffs clearly, drill tiered problem sets, and complete final assessments.',
    topics: [
      {
        title: 'Systematic Problem-Solving & Interview Strategy',
        description:
          'Learn a repeatable 5-step interview framework: clarify constraints, spot pattern clues, state brute force, optimize with data structures, dry-run edge cases, write clean Java code, and explain time/space complexity.',
        difficulty: 'INTERMEDIATE',
        priority: 'CRITICAL',
        estimatedMinutes: 120,
        prerequisites: ['Constraint Analysis & Brute Force to Optimal Thinking'],
        learningObjectives: [
          'Map unfamiliar problem statements to candidate DSA patterns within 3 minutes',
          'Conduct structured dry runs and catch off-by-one or null edge cases before submitting',
        ],
        subtopics: [
          'How to approach an unknown problem',
          'Constraint-based algorithm selection',
          'Brute force to optimal solution',
          'Pattern recognition',
          'Edge case identification',
          'Dry runs and debugging',
          'Writing clean Java solutions',
          'Interview communication',
          'Complexity explanation',
          'Timed problem solving',
        ],
        resources: [
          {
            title: 'NeetCode — Curated Practice Lists',
            type: 'OTHER',
            url: 'https://neetcode.io/practice',
            description: 'Blind 75 and NeetCode 150 pattern-grouped interview prep.',
          },
          {
            title: 'LeetCode — Problemset',
            type: 'OTHER',
            url: 'https://leetcode.com/',
            description: 'Timed coding practice and company-style problem sets.',
          },
        ],
      },
      {
        title: 'Difficulty-Tiered & Mixed-Pattern Problem Sets',
        description:
          'Practice across Easy warm-ups, Medium interview staples, Hard multi-pattern problems (e.g., Dijkstra + Bitmask, Trie + Backtracking, Monotonic Stack + DP), company-style rounds, and contest-style problems.',
        difficulty: 'ADVANCED',
        priority: 'HIGH',
        estimatedMinutes: 240,
        prerequisites: [
          'Systematic Problem-Solving & Interview Strategy',
          'DP Pattern 4: Subsequence DP (LCS, LIS & Edit Distance)',
          'Pattern: Shortest Path Algorithms',
        ],
        learningObjectives: [
          'Combine 2+ patterns cleanly in Hard interview and contest problems',
          'Maintain speed and accuracy across Easy, Medium, and Hard difficulty tiers',
        ],
        subtopics: [
          'Easy problems',
          'Medium problems',
          'Hard problems',
          'Mixed-pattern problems',
          'Company interview-style problems',
          'Contest-style problems',
        ],
        resources: [
          {
            title: 'LeetCode — Top Interview 150',
            type: 'COURSE',
            url: 'https://leetcode.com/studyplan/top-interview-150/',
            description: 'Comprehensive 150-problem coding interview study plan.',
          },
          {
            title: 'NeetCode 150',
            type: 'OTHER',
            url: 'https://neetcode.io/practice',
            description: 'Pattern-organized interview preparation list.',
          },
          {
            title: 'USACO Guide',
            type: 'COURSE',
            url: 'https://usaco.guide/',
            description: 'Contest-style problem sets from Bronze to Platinum.',
          },
        ],
      },
      {
        title: 'Final Revision & Assessment Checkpoints',
        description:
          'Validate mastery across every major domain with timed assessments: Arrays & Strings, Linked Lists & Stacks, Trees & Graphs, Greedy & Backtracking, Dynamic Programming, Advanced DSA, and Full Mock Interviews.',
        difficulty: 'ADVANCED',
        priority: 'CRITICAL',
        estimatedMinutes: 240,
        prerequisites: ['Difficulty-Tiered & Mixed-Pattern Problem Sets'],
        learningObjectives: [
          'Pass timed 45-minute mock coding rounds across all core DSA categories',
          'Identify and close remaining weak-pattern gaps before real interviews',
        ],
        subtopics: [
          'Arrays and Strings assessment',
          'Linked Lists and Stacks assessment',
          'Trees and Graphs assessment',
          'Greedy and Backtracking assessment',
          'Dynamic Programming assessment',
          'Advanced DSA assessment',
          'Full mock interview assessment',
        ],
        resources: [
          {
            title: 'LeetCode — Coding Interview Prep',
            type: 'OTHER',
            url: 'https://leetcode.com/',
            description: 'Run timed virtual contests and mock interview assessments.',
          },
          {
            title: 'NeetCode — Complete DSA Roadmap',
            type: 'OTHER',
            url: 'https://neetcode.io/roadmap',
            description: 'Final pattern checklist for technical interview readiness.',
          },
        ],
      },
    ],
  },
];
