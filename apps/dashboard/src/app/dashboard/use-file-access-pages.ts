import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiErrorKind } from "@/api/http";
import { readFilePage, type FileCursor } from "@/api/file-access";

interface DisplayedPage {
  owner: string;
  filters: string;
  size: number;
  page: Awaited<ReturnType<typeof readFilePage>>;
  index: number;
  total: number | undefined;
  updatedAt: number;
}

const firstPage = {
  source: undefined as DisplayedPage | undefined,
  starts: [null] as (FileCursor | null)[],
  index: 0,
  lastFrom: undefined as number | undefined,
  total: undefined as number | undefined,
};

export function useFileAccessPages(owner: string, filters: string, size: number) {
  const [nav, setNav] = useState(firstPage);
  const client = useQueryClient();
  const start = nav.starts[nav.index];
  const query = useQuery({
    queryKey: [
      "owner-file-accesses",
      owner,
      filters,
      size,
      start,
      nav.lastFrom !== undefined,
    ],
    queryFn: async ({ signal }) => {
      try {
        const following: FileCursor[] = [];
        let page = await readFilePage(filters, start, size, signal);
        // Only a last-page jump walks the rest of the history. Retain cursors for
        // navigation and discard the intermediate records.
        while (nav.lastFrom !== undefined && page.next) {
          following.push(page.next);
          page = await readFilePage(filters, page.next, size, signal);
        }
        return { page, following };
      } catch (error) {
        if (signal.aborted || apiErrorKind(error) !== "unauthorized") throw error;
        // Cache an explicit denial in place of any previously authorized response.
        // A retry must not redisplay those records before the server grants access.
        client.removeQueries({
          queryKey: ["owner-file-accesses", owner],
          type: "inactive",
        });
        return null;
      }
    },
    staleTime: 60_000,
  });
  const denied = query.data === null;
  if (denied && nav.source) setNav({ ...nav, source: undefined });
  const { page, following } = query.data ?? {};
  const index = nav.index + (following?.length ?? 0);
  const next = page?.next;
  const knownNext = nav.starts[index + 1];
  const sameNext =
    next &&
    knownNext &&
    next.before_id === knownNext.before_id &&
    next.before === knownNext.before &&
    next.offset === knownNext.offset;
  const starts =
    page && !sameNext
      ? [
          ...nav.starts.slice(0, nav.index + 1),
          ...(following ?? []),
          ...(next ? [next] : []),
        ]
      : nav.starts;
  const total =
    page && !next ? index * size + page.count : sameNext ? nav.total : undefined;
  // Keep the rows and footer from the same completed page while a cursor loads.
  // Resetting filters, the page size or the owner must never carry those rows over.
  const source = denied ? undefined : nav.source;
  const resolved = page && {
    owner,
    filters,
    size,
    page,
    index,
    total,
    updatedAt: query.dataUpdatedAt,
  };
  const displayed =
    resolved ??
    (source?.owner === owner && source.filters === filters && source.size === size
      ? source
      : undefined);
  function goToPage(target: number) {
    if (!resolved) return;
    setNav({ source: resolved, starts, index: target, total, lastFrom: undefined });
  }
  function goToLast() {
    if (!resolved) return;
    setNav({
      source: resolved,
      starts,
      index: starts.length - 1,
      total,
      lastFrom: total === undefined ? index : undefined,
    });
  }
  const reset = () => setNav(firstPage);
  const refresh = (nextFilters: string) => {
    const prefix = ["owner-file-accesses", owner];
    client.removeQueries({ queryKey: prefix, type: "inactive" });
    void client.invalidateQueries({ queryKey: prefix, refetchType: "none" });
    reset();
    // A different first-page key loads on navigation. Refetch explicitly
    // when the first page is already being displayed under the same key.
    if (!start && filters === nextFilters) void query.refetch();
  };
  const cancelSeek =
    nav.lastFrom === undefined || !nav.source
      ? undefined
      : () => setNav({ ...nav, index: nav.lastFrom ?? 0, lastFrom: undefined });
  return {
    query,
    displayed,
    failed: denied || query.isError,
    navigating: !!displayed && !resolved,
    goToPage,
    goToLast,
    reset,
    refresh,
    cancelSeek,
  };
}
