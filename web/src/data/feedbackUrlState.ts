import type { URLSearchParamsInit } from 'react-router-dom'
import type { HelpfulVoteFilter, TextLengthFilter } from './feedbackFilters'
import {
  DEFAULT_FEEDBACK_PAGE_SIZE,
  normalizePageNumber,
  normalizePageSize,
  type FeedbackPageSize,
} from './feedbackPagination'
import {
  FEEDBACK_SORT_OPTIONS,
  type FeedbackSort,
} from './feedbackSorting'

/** Actual coverage in the generated review corpus. */
export const FEEDBACK_DATASET_DATE_MIN = '2026-09-11'
export const FEEDBACK_DATASET_DATE_MAX = '2026-11-28'

export const FEEDBACK_URL_PARAM_KEYS = [
  'q',
  'ratings',
  'from',
  'to',
  'version',
  'unknownVersion',
  'helpful',
  'length',
  'sort',
  'page',
  'pageSize',
] as const

export type FeedbackUrlParamKey = (typeof FEEDBACK_URL_PARAM_KEYS)[number]

export interface FeedbackUrlState {
  /** User-entered search string. Review text and personal data are not added by this utility. */
  q: string
  ratings: number[]
  from?: string
  to?: string
  /** Exact named app version. Omitted when unknownVersion is true or no version filter is active. */
  version?: string
  unknownVersion: boolean
  helpful: HelpfulVoteFilter
  length: TextLengthFilter
  sort: FeedbackSort
  page: number
  pageSize: FeedbackPageSize
}

export interface FeedbackUrlParseResult {
  ok: boolean
  state: FeedbackUrlState
  /** Clear validation error. Set when valid from > valid to. */
  error: string | null
}

export interface FeedbackUrlNormalizationResult extends FeedbackUrlParseResult {
  searchParams: URLSearchParams
}

export const DEFAULT_FEEDBACK_URL_STATE: FeedbackUrlState = {
  q: '',
  ratings: [],
  unknownVersion: false,
  helpful: 'any',
  length: 'any',
  sort: 'newest',
  page: 1,
  pageSize: DEFAULT_FEEDBACK_PAGE_SIZE,
}

const HELPFUL_VALUES = ['any', '1', '5', '10', '50'] as const
const LENGTH_VALUES = ['any', 'short', 'medium', 'long'] as const
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * Parse and normalize Feedback Explorer URL state.
 * Unknown/unrelated query parameters are not returned in state and are preserved by serialization.
 * Invalid ratings are ignored; invalid dates produce no date restriction; invalid page/pageSize fall back safely.
 * Valid YYYY-MM-DD dates are preserved exactly, including outside dataset coverage. If valid from > valid to, ok=false and a clear error is returned.
 */
export function parseFeedbackUrlState(
  input: URLSearchParams | URLSearchParamsInit,
): FeedbackUrlParseResult {
  const searchParams = toSearchParams(input)
  const rawFrom = getSingle(searchParams, 'from')
  const rawTo = getSingle(searchParams, 'to')
  const validRawFrom = parseValidDate(rawFrom)
  const validRawTo = parseValidDate(rawTo)

  let error: string | null = null
  if (validRawFrom !== undefined && validRawTo !== undefined && validRawFrom > validRawTo) {
    error = `Invalid date range: from (${validRawFrom}) must not be after to (${validRawTo}).`
  }

  const from = validRawFrom
  const to = validRawTo

  const unknownVersion = parseBoolean(searchParams.get('unknownVersion'))
  const rawVersion = getSingle(searchParams, 'version')?.trim()
  const version = !unknownVersion && rawVersion ? rawVersion : undefined
  const helpful = normalizeHelpful(searchParams.get('helpful'))
  const length = normalizeLength(searchParams.get('length'))
  const sort = normalizeSort(searchParams.get('sort'))

  return {
    ok: error === null,
    state: {
      q: getSingle(searchParams, 'q')?.trim() ?? '',
      ratings: parseRatings(searchParams),
      from,
      to,
      version,
      unknownVersion,
      helpful,
      length,
      sort,
      page: normalizePageNumber(searchParams.get('page')),
      pageSize: normalizePageSize(searchParams.get('pageSize')),
    },
    error,
  }
}

/**
 * Serialize normalized state and preserve unrelated query parameters.
 * Known keys are rebuilt; defaults are omitted. Input is not mutated.
 */
export function serializeFeedbackUrlState(
  state: Partial<FeedbackUrlState>,
  preserve?: URLSearchParams | URLSearchParamsInit,
): URLSearchParams {
  const output = toSearchParams(preserve)
  for (const key of FEEDBACK_URL_PARAM_KEYS) output.delete(key)

  const q = state.q?.trim() ?? ''
  if (q) output.set('q', q)

  const ratings = normalizeRatings(state.ratings ?? [])
  if (ratings.length > 0) output.set('ratings', ratings.join(','))

  const from = parseValidDate(state.from)
  const to = parseValidDate(state.to)
  if (from !== undefined && to !== undefined && from > to) {
    throw new Error(
      `Invalid date range: from (${from}) must not be after to (${to}).`,
    )
  }

  if (from !== undefined) output.set('from', from)
  if (to !== undefined) output.set('to', to)

  const unknownVersion = state.unknownVersion ?? false
  if (unknownVersion) {
    output.set('unknownVersion', 'true')
  } else {
    const version = state.version?.trim()
    if (version) output.set('version', version)
  }

  const helpful = state.helpful ?? 'any'
  if (helpful !== 'any') output.set('helpful', String(helpful))

  const length = state.length ?? 'any'
  if (length !== 'any') output.set('length', length)

  const sort = state.sort ?? 'newest'
  if (sort !== 'newest') output.set('sort', sort)

  const page = normalizePageNumber(state.page ?? 1)
  if (page !== 1) output.set('page', String(page))

  const pageSize = normalizePageSize(state.pageSize ?? DEFAULT_FEEDBACK_PAGE_SIZE)
  if (pageSize !== DEFAULT_FEEDBACK_PAGE_SIZE) output.set('pageSize', String(pageSize))

  return output
}

/**
 * Return normalized known params while preserving unrelated params.
 * On invalid date range, ok=false, error is clear, and original input params are returned unchanged.
 */
export function normalizeFeedbackSearchParams(
  input: URLSearchParams | URLSearchParamsInit,
): FeedbackUrlNormalizationResult {
  const original = toSearchParams(input)
  const parsed = parseFeedbackUrlState(original)
  if (!parsed.ok) {
    return { ...parsed, searchParams: new URLSearchParams(original) }
  }
  return {
    ...parsed,
    searchParams: serializeFeedbackUrlState(parsed.state, original),
  }
}

function toSearchParams(input?: URLSearchParams | URLSearchParamsInit): URLSearchParams {
  const output = new URLSearchParams()
  if (input === undefined) return output
  if (input instanceof URLSearchParams) return new URLSearchParams(input)
  if (typeof input === 'string') return new URLSearchParams(input)

  if (Array.isArray(input)) {
    for (const [key, value] of input) output.append(key, value)
    return output
  }

  for (const [key, value] of Object.entries(input)) {
    if (Array.isArray(value)) {
      for (const item of value) output.append(key, item)
    } else {
      output.append(key, value)
    }
  }
  return output
}

function getSingle(searchParams: URLSearchParams, key: string): string | undefined {
  const value = searchParams.get(key)
  return value === null ? undefined : value
}

function parseValidDate(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  if (!DATE_PATTERN.test(trimmed)) return undefined
  const parsed = new Date(`${trimmed}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    return undefined
  }
  return trimmed
}

function parseRatings(searchParams: URLSearchParams): number[] {
  const values = [
    ...searchParams.getAll('ratings').flatMap((value) => value.split(',')),
  ]
  return normalizeRatings(values)
}

function normalizeRatings(values: readonly (string | number)[]): number[] {
  const ratings = values
    .map((value) => (typeof value === 'number' ? value : Number(value.trim())))
    .filter((value) => Number.isInteger(value) && value >= 1 && value <= 5)
  return [...new Set(ratings)].sort((a, b) => a - b)
}

function normalizeHelpful(value: string | null): HelpfulVoteFilter {
  if (value !== null && (HELPFUL_VALUES as readonly string[]).includes(value)) {
    return value as HelpfulVoteFilter
  }
  return 'any'
}

function normalizeLength(value: string | null): TextLengthFilter {
  if (value !== null && (LENGTH_VALUES as readonly string[]).includes(value)) {
    return value as TextLengthFilter
  }
  return 'any'
}

function normalizeSort(value: string | null): FeedbackSort {
  if (value !== null && (FEEDBACK_SORT_OPTIONS as readonly string[]).includes(value)) {
    return value as FeedbackSort
  }
  return 'newest'
}

function parseBoolean(value: string | null): boolean {
  return value === 'true' || value === '1'
}
