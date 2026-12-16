# DSA Patterns & Time Complexity Cheatsheet

## 1. Core Interview Patterns & When to Use Them

| Pattern | Trigger / Clue in Problem | Typical Complexity | Classic Problems |
|---|---|---|---|
| **Two Pointers** | Sorted array/string, pairs/triplets, palindrome check | O(N) time, O(1) space | 3Sum, Container With Most Water, Trapping Rain Water |
| **Sliding Window** | Contiguous subarray/substring, max/min length or sum | O(N) time, O(K) space | Longest Substring Without Repeating, Min Window Substring |
| **Binary Search on Answer** | Monotonic condition ("minimum possible max", "k days") | O(N log R) | Koko Eating Bananas, Allocate Minimum Pages |
| **Monotonic Stack** | Next greater/smaller element, histogram area, span | O(N) time, O(N) space | Daily Temperatures, Largest Rectangle in Histogram |
| **Fast & Slow Pointers** | Linked list cycle, middle node, duplicate number | O(N) time, O(1) space | Linked List Cycle II, Happy Number |
| **Top-K / Two Heaps** | Kth largest/smallest, running median, merge K sorted | O(N log K) | Find Median from Data Stream, Merge K Sorted Lists |
| **Topological Sort** | Dependencies, prerequisites, DAG ordering | O(V + E) | Course Schedule I & II, Alien Dictionary |
| **Union-Find (DSU)** | Dynamic connectivity, cycle detection in undirected graph | O(alpha(N)) per op | Number of Provinces, Redundant Connection |
| **Backtracking** | All combinations/permutations/subsets, N-Queens | Exponential | Combination Sum, Subsets, Word Search |
| **Dynamic Programming** | Optimal substructure + overlapping subproblems | O(N*M) or O(N) | Coin Change, LIS, LCS, Edit Distance, 0/1 Knapsack |

---

## 2. Quick Complexity Targets by Input Size `N`

- `N <= 12`: O(N!) or O(2^N) — Backtracking / Bitmask DP
- `N <= 20`: O(2^N * N) — Bitmask DP / Meet-in-the-middle
- `N <= 500`: O(N^3) — Floyd-Warshall, Interval DP
- `N <= 5,000`: O(N^2) — 2D DP, nested loops
- `N <= 10^5`: O(N log N) or O(N) — Sorting, Binary Search, Two Pointers, Heap, Segment Tree
- `N >= 10^8`: O(log N) or O(1) — Math, Binary Search, Bit Manipulation
