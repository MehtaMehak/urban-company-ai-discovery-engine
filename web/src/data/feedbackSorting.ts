import type { Review } from '../types'
import { getReviewTextLength } from './feedbackFilters'

export const FEEDBACK_SORT_OPTIONS = [
  'newest',
  'oldest',
  'highest-rating',
  'lowest-rating',
  'most-helpful',
  'longest-text',
  'shortest-text',
] as const

export type FeedbackSort = (typeof FEEDBACK_SORT_OPTIONS)[number]

interface IndexedReview {
  review: Review
  originalIndex: number
}

export function sortReviews(
  reviews: readonly Review[],
  sort: FeedbackSort = 'newest',
): Review[] {
  return reviews
    .map((review, originalIndex): IndexedReview => ({ review, originalIndex }))
    .sort((left, right) => compareIndexedReviews(left, right, sort))
    .map(({ review }) => review)
}

function compareIndexedReviews(
  left: IndexedReview,
  right: IndexedReview,
  sort: FeedbackSort,
): number {
  const a = left.review
  const b = right.review

  switch (sort) {
    case 'newest':
      return (
        compareDatesDescending(a.date, b.date) ||
        compareReviewIds(a, b) ||
        compareOriginalIndex(left, right)
      )
    case 'oldest':
      return (
        compareDatesAscending(a.date, b.date) ||
        compareReviewIds(a, b) ||
        compareOriginalIndex(left, right)
      )
    case 'highest-rating':
      return (
        compareNumbersDescending(a.rating, b.rating) ||
        compareDatesDescending(a.date, b.date) ||
        compareReviewIds(a, b) ||
        compareOriginalIndex(left, right)
      )
    case 'lowest-rating':
      return (
        compareNumbersAscending(a.rating, b.rating) ||
        compareDatesDescending(a.date, b.date) ||
        compareReviewIds(a, b) ||
        compareOriginalIndex(left, right)
      )
    case 'most-helpful':
      return (
        compareNumbersDescending(a.helpful_votes, b.helpful_votes) ||
        compareDatesDescending(a.date, b.date) ||
        compareReviewIds(a, b) ||
        compareOriginalIndex(left, right)
      )
    case 'longest-text':
      return (
        compareNumbersDescending(getReviewTextLength(a), getReviewTextLength(b)) ||
        compareDatesDescending(a.date, b.date) ||
        compareReviewIds(a, b) ||
        compareOriginalIndex(left, right)
      )
    case 'shortest-text':
      return (
        compareNumbersAscending(getReviewTextLength(a), getReviewTextLength(b)) ||
        compareDatesDescending(a.date, b.date) ||
        compareReviewIds(a, b) ||
        compareOriginalIndex(left, right)
      )
  }
}

function compareDatesAscending(left: string, right: string): number {
  return compareStrings(left, right)
}

function compareDatesDescending(left: string, right: string): number {
  return compareStrings(right, left)
}

function compareNumbersAscending(left: number, right: number): number {
  return left - right
}

function compareNumbersDescending(left: number, right: number): number {
  return right - left
}

function compareReviewIds(left: Review, right: Review): number {
  return compareStrings(left.review_id, right.review_id)
}

function compareStrings(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

function compareOriginalIndex(
  left: IndexedReview,
  right: IndexedReview,
): number {
  return left.originalIndex - right.originalIndex
}
