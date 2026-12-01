import type { Review } from '../types'

export const RATING_OPTIONS = [1, 2, 3, 4, 5] as const

export const HELPFUL_VOTE_THRESHOLDS = [1, 5, 10, 50] as const
export type HelpfulVoteThreshold = (typeof HELPFUL_VOTE_THRESHOLDS)[number]
export type HelpfulVoteFilter = 'any' | HelpfulVoteThreshold

export const TEXT_LENGTH_FILTERS = ['any', 'short', 'medium', 'long'] as const
export type TextLengthFilter = (typeof TEXT_LENGTH_FILTERS)[number]

export type AppVersionFilter =
  | { kind: 'all' }
  | { kind: 'unknown' }
  | { kind: 'named'; version: string }

export interface FeedbackFilters {
  /** Case-insensitive substring match across sanitised review text and review ID. */
  query?: string
  /** Empty or omitted means no rating restriction. */
  ratings?: readonly number[]
  /**
   * Inclusive lower bound in YYYY-MM-DD form.
   * Must already be validated; invalid date strings are not interpreted.
   * URL normalization is handled in a later stage.
   */
  from?: string
  /**
   * Inclusive upper bound in YYYY-MM-DD form.
   * Must already be validated; invalid date strings are not interpreted.
   * URL normalization is handled in a later stage.
   */
  to?: string
  appVersion?: AppVersionFilter
  helpfulVotes?: HelpfulVoteFilter
  textLength?: TextLengthFilter
}

export const ALL_APP_VERSIONS: AppVersionFilter = { kind: 'all' }
export const UNKNOWN_APP_VERSION: AppVersionFilter = { kind: 'unknown' }

export function getReviewTextLength(review: Review): number {
  return review.review_text.length
}

export function getTextLengthFilter(length: number): TextLengthFilter {
  if (length < 20) return 'short'
  if (length <= 199) return 'medium'
  return 'long'
}

export function isUnknownAppVersion(value: string | null): boolean {
  return value === null || value.trim().length === 0
}

export function filterReviews(
  reviews: readonly Review[],
  filters: FeedbackFilters = {},
): Review[] {
  const query = filters.query?.trim().toLowerCase() ?? ''
  const ratings = filters.ratings?.filter(isValidRating) ?? []
  const hasRatingRestriction = ratings.length > 0
  const appVersion = filters.appVersion ?? ALL_APP_VERSIONS
  const helpfulVotes = filters.helpfulVotes ?? 'any'
  const textLength = filters.textLength ?? 'any'
  const from = filters.from
  const to = filters.to

  // Callers must validate date bounds before calling this pure filter.
  // Invalid strings are not silently interpreted; URL normalization is separate.
  if (from !== undefined) assertValidatedDate(from, 'from')
  if (to !== undefined) assertValidatedDate(to, 'to')

  return reviews.filter((review) => {
    if (query.length > 0) {
      const reviewText = review.review_text.toLowerCase()
      const reviewId = review.review_id.toLowerCase()
      if (!reviewText.includes(query) && !reviewId.includes(query)) return false
    }

    if (hasRatingRestriction && !ratings.includes(review.rating)) return false
    if (from !== undefined && review.date < from) return false
    if (to !== undefined && review.date > to) return false

    if (appVersion.kind === 'unknown') {
      if (!isUnknownAppVersion(review.app_version)) return false
    } else if (appVersion.kind === 'named') {
      if (isUnknownAppVersion(review.app_version)) return false
      if (review.app_version !== appVersion.version) return false
    }

    if (helpfulVotes !== 'any' && review.helpful_votes < helpfulVotes) {
      return false
    }

    if (textLength !== 'any') {
      const actualTextLength = getReviewTextLength(review)
      if (getTextLengthFilter(actualTextLength) !== textLength) return false
    }

    return true
  })
}

function isValidRating(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 5
}

function assertValidatedDate(value: string, name: 'from' | 'to'): void {
  if (!isValidatedYyyyMmDd(value)) {
    throw new Error(
      `${name} must be a validated YYYY-MM-DD date; invalid date strings are not interpreted`,
    )
  }
}

function isValidatedYyyyMmDd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}
