import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 120_000,
      gcTime: 600_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const publicContentQueryOptions = {
  staleTime: 0,
  gcTime: 0,
  refetchOnWindowFocus: true,
} as const;
