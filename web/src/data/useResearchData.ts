import { useEffect, useState } from 'react'

export type ResearchState<T> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T }

export interface ResearchPayload {
  schema_version: string
  generated_at: string
  dataset_name: string
  record_count: number
  approval_status?: string
  not_approved?: boolean
  not_approved_analysis?: boolean
  not_verified_live_execution?: boolean
  not_population_estimate?: boolean
  not_causal_finding?: boolean
  not_verified_retention_or_churn?: boolean
  raw_customer_comments_withheld?: boolean
  feedback_ids_withheld?: boolean
  raw_source_urls_withheld?: boolean
  private_evidence_withheld?: boolean
}

export type Distribution = Record<string, number>

export interface AIEvidenceRecord {
  record_ordinal: number
  evaluation_metric: string | null
  result: string | null
  evaluation_metric_present: boolean
  result_present: boolean
}

export interface AIEvidenceLog extends ResearchPayload {
  sheet_name: string
  records: AIEvidenceRecord[]
  evaluation_metric_result_count: number
  metric_result_pairs: number
  evaluation_metric_distribution: Distribution
  result_distribution: Distribution
  not_approved?: boolean
  not_causal_finding?: boolean
}

export function useResearchDataset<T>(url: string): ResearchState<T> {
  const [state, setState] = useState<ResearchState<T>>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const resolvedUrl = url.startsWith('/')
      ? url
      : `${import.meta.env.BASE_URL}data/${url}`

    async function load() {
      try {
        const response = await fetch(resolvedUrl, { signal: controller.signal })
        if (!response.ok) {
          throw new Error(`Requested data returned HTTP ${response.status}`)
        }

        const json: unknown = await response.json()
        assertResearchPayload(json)

        if (!cancelled) {
          setState({ status: 'ready', data: json as T })
        }
      } catch (error: unknown) {
        if (cancelled || isAbortError(error)) return
        if (!cancelled) {
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Could not load research data.',
          })
        }
      }
    }

    void load()

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [url])

  return state
}

export function assertResearchPayload(
  value: unknown,
): asserts value is ResearchPayload {
  if (!isRecord(value)) {
    throw new Error('Invalid research payload: expected an object.')
  }
  if (typeof value.schema_version !== 'string' || value.schema_version === '') {
    throw new Error('Invalid research payload: missing schema_version.')
  }
  if (typeof value.generated_at !== 'string' || value.generated_at === '') {
    throw new Error('Invalid research payload: missing generated_at.')
  }
  if (typeof value.dataset_name !== 'string' || value.dataset_name === '') {
    throw new Error('Invalid research payload: missing dataset_name.')
  }
  if (
    typeof value.record_count !== 'number' ||
    !Number.isInteger(value.record_count) ||
    value.record_count < 0
  ) {
    throw new Error('Invalid research payload: invalid record_count.')
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAbortError(error: unknown): boolean {
  return isRecord(error) && error.name === 'AbortError'
}
