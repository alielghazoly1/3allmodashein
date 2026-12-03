import { useMemo } from 'react';

/**
 * A list that grows while scrolling, from an RTK Query infinite query whose pages look like
 * { items, nextCursor, total } (the server's cursor pages).
 *
 *   const orders = useInfiniteList(useGetOrdersListInfiniteQuery(filters, LIVE));
 *   orders.items · orders.total · orders.hasMore · orders.loadMore() · orders.isLoadingMore
 *
 * Rows are de-duplicated by `id`: a row can move while the list is open (a conversation that gets a new
 * message), so the same row could otherwise come back in a later page.
 */
export function useInfiniteList(result) {
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isLoading, isFetching, isError, error, refetch } = result;

  const items = useMemo(() => {
    if (!data) return undefined;
    const seen = new Set();
    const rows = [];
    for (const page of data.pages) {
      for (const item of page.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        rows.push(item);
      }
    }
    return rows;
  }, [data]);

  return {
    items,
    /** Number of rows matching the filters (counted once, with the first page). */
    total: data?.pages[0]?.total,
    /** The first page as the server sent it — for extra fields such as tab counters. */
    firstPage: data?.pages[0],
    hasMore: Boolean(hasNextPage),
    loadMore: fetchNextPage,
    isLoading,
    isLoadingMore: isFetchingNextPage,
    /** Refreshing what is already on screen (polling, new filters) — not loading more rows. */
    isRefreshing: isFetching && !isLoading && !isFetchingNextPage,
    isError,
    error,
    refetch,
  };
}
