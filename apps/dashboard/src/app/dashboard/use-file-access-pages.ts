import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { readFilePage, type FileCursor } from "@/api/file-access";

const firstPage = {
  starts: [null] as (FileCursor | null)[],
  index: 0,
  lastFrom: undefined as number | undefined,
  total: undefined as number | undefined,
};

export function useFileAccessPages(owner: string, filters: string, size: number) {
  const [nav, setNav] = useState(firstPage);
  const [revision, setRevision] = useState(0);
  const start = nav.starts[nav.index];
  const query = useQuery({
    queryKey: [
      "owner-file-accesses",
      owner,
      filters,
      size,
      start,
      nav.lastFrom !== undefined,
      revision,
    ],
    queryFn: async ({ signal }) => {
      const following: FileCursor[] = [];
      let page = await readFilePage(filters, start, size, signal);
      // Only a last-page jump walks the rest of the history. Retain cursors for
      // navigation and discard the intermediate records.
      while (nav.lastFrom !== undefined && page.next) {
        following.push(page.next);
        page = await readFilePage(filters, page.next, size, signal);
      }
      return { page, following };
    },
    staleTime: 60_000,
  });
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
  function goToPage(target: number) {
    setNav({ starts, index: target, total, lastFrom: undefined });
  }
  function goToLast() {
    setNav({
      starts,
      index: starts.length - 1,
      total,
      lastFrom: total === undefined ? index : undefined,
    });
  }
  const reset = () => setNav(firstPage);
  const refresh = () => {
    reset();
    setRevision((value) => value + 1);
  };
  const cancelSeek =
    nav.lastFrom === undefined ? undefined : () => goToPage(nav.lastFrom ?? 0);
  return { query, page, index, total, goToPage, goToLast, reset, refresh, cancelSeek };
}
