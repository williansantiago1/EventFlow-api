export interface PageInfo {
  readonly nextCursor: string | null;
  readonly hasNextPage: boolean;
}

export interface Paginated<T> {
  readonly items: T[];
  readonly pageInfo: PageInfo;
}

export interface PaginationInput {
  readonly cursor?: string;
  readonly limit?: number;
}

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

export function normalizeLimit(limit?: number): number {
  if (limit === undefined) {
    return DEFAULT_PAGE_LIMIT;
  }
  if (!Number.isInteger(limit) || limit < 1) {
    return DEFAULT_PAGE_LIMIT;
  }
  return Math.min(limit, MAX_PAGE_LIMIT);
}

export function paginateItems<T>(
  items: T[],
  limit: number,
  getCursor: (item: T) => string,
): Paginated<T> {
  const hasNextPage = items.length > limit;
  const pageItems = hasNextPage ? items.slice(0, limit) : items;
  const last = pageItems[pageItems.length - 1];
  return {
    items: pageItems,
    pageInfo: {
      nextCursor: hasNextPage && last ? getCursor(last) : null,
      hasNextPage,
    },
  };
}
