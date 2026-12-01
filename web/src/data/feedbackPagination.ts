import type { Review } from '../types'

export const FEEDBACK_PAGE_SIZES = [25, 50, 100] as const
export type FeedbackPageSize = (typeof FEEDBACK_PAGE_SIZES)[number]
export const DEFAULT_FEEDBACK_PAGE_SIZE: FeedbackPageSize = 50

export interface FeedbackPage<T> {
  items: T[]
  page: number
  pageSize: number
  pageCount: number
  totalCount: number
  startIndex: number
  endIndex: number
  hasPreviousPage: boolean
  hasNextPage: boolean
}

export function normalizePageSize(value: unknown): FeedbackPageSize {
  if (typeof value === 'number' && isFeedbackPageSize(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isInteger(parsed) && isFeedbackPageSize(parsed)) return parsed
  }
  return DEFAULT_FEEDBACK_PAGE_SIZE
}

export function isFeedbackPageSize(value: number): value is FeedbackPageSize {
  return (FEEDBACK_PAGE_SIZES as readonly number[]).includes(value)
}

export function getPageCount(
  totalCount: number,
  pageSize: FeedbackPageSize,
): number {
  const safeTotalCount = Number.isInteger(totalCount) && totalCount > 0 ? totalCount : 0
  return Math.max(1, Math.ceil(safeTotalCount / pageSize))
}

export function clampPage(
  requestedPage: unknown,
  totalCount: number,
  pageSize: FeedbackPageSize,
): number {
  const pageCount = getPageCount(totalCount, pageSize)
  const page = normalizePageNumber(requestedPage)
  return Math.min(Math.max(1, page), pageCount)
}

export function normalizePageNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1) {
    return value
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed)
      if (Number.isInteger(parsed) && parsed >= 1) return parsed
    }
  }
  return 1
}

export function paginateReviews(
  reviews: readonly Review[],
  requestedPage: unknown = 1,
  requestedPageSize: unknown = DEFAULT_FEEDBACK_PAGE_SIZE,
): FeedbackPage<Review> {
  return paginateItems(reviews, requestedPage, requestedPageSize)
}

export function paginateItems<T>(
  items: readonly T[],
  requestedPage: unknown = 1,
  requestedPageSize: unknown = DEFAULT_FEEDBACK_PAGE_SIZE,
): FeedbackPage<T> {
  const totalCount = items.length
  const pageSize = normalizePageSize(requestedPageSize)
  const pageCount = getPageCount(totalCount, pageSize)
  const page = clampPage(requestedPage, totalCount, pageSize)
  const startIndex = (page - 1) * pageSize
  const endIndex = Math.min(startIndex + pageSize, totalCount)

  return {
    items: items.slice(startIndex, endIndex),
    page,
    pageSize,
    pageCount,
    totalCount,
    startIndex,
    endIndex,
    hasPreviousPage: page > 1,
    hasNextPage: page < pageCount,
  }
}
