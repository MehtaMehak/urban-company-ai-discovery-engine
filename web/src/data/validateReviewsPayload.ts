import type { Review, ReviewsPayload, ReviewsPrivacy } from '../types'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fail(path: string, message: string): never {
  throw new Error(`Invalid reviews payload at ${path}: ${message}`)
}

function requireString(value: unknown, path: string, allowEmpty = true): string {
  if (typeof value !== 'string') fail(path, 'expected a string')
  if (!allowEmpty && value.length === 0) fail(path, 'expected a non-empty string')
  return value
}

function requireBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail(path, 'expected a boolean')
  return value
}

function requireInteger(
  value: unknown,
  path: string,
  minimum: number,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    fail(path, 'expected an integer')
  }
  if (value < minimum) fail(path, `expected a value >= ${minimum}`)
  return value
}

function requireDate(value: unknown, path: string): string {
  const date = requireString(value, path, false)
  if (!DATE_PATTERN.test(date)) fail(path, 'expected YYYY-MM-DD')

  const parsed = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    fail(path, 'expected a real calendar date')
  }

  return date
}

function requireTimestamp(value: unknown, path: string): string {
  const timestamp = requireString(value, path, false)
  if (Number.isNaN(new Date(timestamp).getTime())) {
    fail(path, 'expected a valid timestamp')
  }
  return timestamp
}

function validatePrivacy(value: unknown, path: string): ReviewsPrivacy {
  if (!isRecord(value)) fail(path, 'expected an object')

  const sanitised = requireBoolean(value.sanitised, `${path}.sanitised`)
  if (!sanitised) fail(`${path}.sanitised`, 'expected sanitised reviews')

  const reviewsChanged = requireInteger(
    value.reviews_changed,
    `${path}.reviews_changed`,
    0,
  )
  const note = requireString(value.note, `${path}.note`, false)

  if (!Array.isArray(value.rules)) fail(`${path}.rules`, 'expected an array')
  const rules = value.rules.map((rule, index) =>
    requireString(rule, `${path}.rules[${index}]`, false),
  )

  return {
    sanitised,
    reviews_changed: reviewsChanged,
    rules,
    note,
  }
}

function validateReview(value: unknown, index: number): Review {
  const path = `reviews[${index}]`
  if (!isRecord(value)) fail(path, 'expected an object')

  const reviewId = requireString(value.review_id, `${path}.review_id`, false)
  const reviewText = requireString(value.review_text, `${path}.review_text`)
  const rating = requireInteger(value.rating, `${path}.rating`, 1)
  if (rating > 5) fail(`${path}.rating`, 'expected a value between 1 and 5')

  const appVersion = value.app_version
  if (appVersion !== null && typeof appVersion !== 'string') {
    fail(`${path}.app_version`, 'expected a string or null')
  }

  return {
    review_id: reviewId,
    review_text: reviewText,
    rating,
    date: requireDate(value.date, `${path}.date`),
    app_version: appVersion,
    source: requireString(value.source, `${path}.source`),
    helpful_votes: requireInteger(
      value.helpful_votes,
      `${path}.helpful_votes`,
      0,
    ),
    text_length: requireInteger(value.text_length, `${path}.text_length`, 0),
  }
}

export function validateReviewsPayload(value: unknown): ReviewsPayload {
  if (!isRecord(value)) fail('$', 'expected an object')

  const generatedAt = requireTimestamp(value.generated_at, 'generated_at')
  const count = requireInteger(value.count, 'count', 0)
  const privacy = validatePrivacy(value.privacy, 'privacy')

  if (!Array.isArray(value.reviews)) fail('reviews', 'expected an array')

  const reviews = value.reviews.map(validateReview)
  if (count !== reviews.length) {
    fail('count', `expected ${reviews.length} to match reviews.length`)
  }

  const seenReviewIds = new Set<string>()
  for (const review of reviews) {
    if (seenReviewIds.has(review.review_id)) {
      fail('reviews', `duplicate review_id ${JSON.stringify(review.review_id)}`)
    }
    seenReviewIds.add(review.review_id)
  }

  return {
    generated_at: generatedAt,
    count,
    privacy,
    reviews,
  }
}
