import { useEffect, useState } from 'react'
import type { DashboardData, DashboardState } from '../types'

export function useDashboardData(): DashboardState {
  const [state, setState] = useState<DashboardState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    const url = `${import.meta.env.BASE_URL}data/dashboard.json`

    fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Dashboard data returned HTTP ${response.status}`)
        }
        return response.json() as Promise<DashboardData>
      })
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data })
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Could not load dashboard data.',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  return state
}
