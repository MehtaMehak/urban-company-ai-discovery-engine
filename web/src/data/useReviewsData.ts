import { useEffect, useState } from 'react'
import type { ReviewsState } from '../types'
import { validateReviewsPayload } from './validateReviewsPayload'

export function useReviewsData(): ReviewsState {
  const [state, setState] = useState<ReviewsState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const url = `${import.meta.env.BASE_URL}data/reviews.json`

    async function loadReviews() {
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) {
          throw new Error(`Reviews data returned HTTP ${response.status}`)
        }

        const json: unknown = await response.json()
        const data = validateReviewsPayload(json)
        if (!cancelled) setState({ status: 'ready', data })
      } catch (error: unknown) {
        if (cancelled || isAbortError(error)) return

        if (!cancelled) {
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Could not load reviews data.',
          })
        }
      }
    }

    void loadReviews()

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [])

  return state
}

function isAbortError(error: unknown): boolean {
  return isRecord(error) && error.name === 'AbortError'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
