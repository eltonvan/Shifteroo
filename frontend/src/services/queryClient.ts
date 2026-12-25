import { QueryClient } from '@tanstack/react-query'

/** Data loaded from the server. Emptied whenever the signed-in person changes, see AuthContext. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
})
