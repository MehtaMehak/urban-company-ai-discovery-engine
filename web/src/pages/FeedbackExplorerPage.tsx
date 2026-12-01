import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  useLocation,
  useNavigationType,
  useSearchParams,
} from 'react-router-dom'
import { Icon } from '../components/Icon'
import { PageHeader } from '../components/PageHeader'
import { StatusBanner } from '../components/StatusBanner'
import { useReviewsData } from '../data/useReviewsData'
import { reviewsToCsv } from '../data/csvExport'
import {
  FEEDBACK_PAGE_SIZES,
  paginateReviews,
  type FeedbackPage,
} from '../data/feedbackPagination'
import {
  FEEDBACK_SORT_OPTIONS,
  sortReviews,
  type FeedbackSort,
} from '../data/feedbackSorting'
import type { Review } from '../types'
import {
  ALL_APP_VERSIONS,
  filterReviews,
  HELPFUL_VOTE_THRESHOLDS,
  RATING_OPTIONS,
  TEXT_LENGTH_FILTERS,
  UNKNOWN_APP_VERSION,
  type AppVersionFilter,
  type FeedbackFilters,
  type TextLengthFilter,
} from '../data/feedbackFilters'
import {
  FEEDBACK_DATASET_DATE_MAX,
  FEEDBACK_DATASET_DATE_MIN,
  normalizeFeedbackSearchParams,
  serializeFeedbackUrlState,
  type FeedbackUrlParamKey,
  type FeedbackUrlState,
} from '../data/feedbackUrlState'
import { formatDate, formatNumber, formatTimestamp } from '../lib/format'
import './FeedbackExplorerPage.css'

const EMPTY_REVIEWS: readonly Review[] = []

export function FeedbackExplorerPage() {
  const dataState = useReviewsData()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigationType = useNavigationType()
  const [searchDraft, setSearchDraft] = useState(
    normalizeFeedbackSearchParams(searchParams).state.q,
  )
  const searchDraftRef = useRef(searchDraft)
  const lastHandledLocationKeyRef = useRef(location.key)

  const urlState = useMemo(
    () => normalizeFeedbackSearchParams(searchParams),
    [searchParams],
  )
  const { state: filterState, ok, error } = urlState

  const reviews =
    dataState.status === 'ready' ? dataState.data.reviews : EMPTY_REVIEWS
  const appVersions = useMemo(() => getNamedAppVersions(reviews), [reviews])

  useEffect(() => {
    const locationChanged = location.key !== lastHandledLocationKeyRef.current
    lastHandledLocationKeyRef.current = location.key
    if (!locationChanged) return

    if (navigationType === 'POP') {
      // Restore draft only for an actual browser history location change.
      searchDraftRef.current = filterState.q
      // oxlint-disable-next-line react/set-state-in-effect
      setSearchDraft(filterState.q)
      return
    }

    // Own REPLACE search updates can trim URL whitespace; preserve the draft.
    if (filterState.q !== searchDraftRef.current.trim()) {
      searchDraftRef.current = filterState.q
      setSearchDraft(filterState.q)
    }
  }, [filterState.q, location.key, navigationType])

  useEffect(() => {
    if (!urlState.ok) return

    const normalizedParams = urlState.searchParams
    if (normalizedParams.toString() !== searchParams.toString()) {
      setSearchParams(normalizedParams, { replace: true })
    }
  }, [searchParams, setSearchParams, urlState])

  const filters = useMemo<FeedbackFilters>(() => {
    return {
      query: filterState.q,
      ratings: filterState.ratings,
      from: filterState.from,
      to: filterState.to,
      appVersion: getAppVersionFilter(filterState),
      helpfulVotes: filterState.helpful,
      textLength: filterState.length,
    }
  }, [filterState])

  const filteredReviews = useMemo(() => {
    if (dataState.status !== 'ready' || !ok) return []
    return filterReviews(reviews, filters)
  }, [dataState.status, filters, ok, reviews])

  const sortedReviews = useMemo(
    () => sortReviews(filteredReviews, filterState.sort),
    [filteredReviews, filterState.sort],
  )

  const paginatedReviews = useMemo(
    () =>
      paginateReviews(
        sortedReviews,
        filterState.page,
        filterState.pageSize,
      ),
    [filterState.page, filterState.pageSize, sortedReviews],
  )

  useEffect(() => {
    if (dataState.status !== 'ready' || !urlState.ok) return
    if (filterState.page === paginatedReviews.page) return

    setSearchParams(
      (previous) => {
        const current = normalizeFeedbackSearchParams(previous)
        if (!current.ok) return previous
        return serializeFeedbackUrlState(
          {
            ...current.state,
            page: paginatedReviews.page,
            pageSize: current.state.pageSize,
          },
          previous,
        )
      },
      { replace: true },
    )
  }, [
    dataState.status,
    filterState.page,
    paginatedReviews.page,
    paginatedReviews.pageSize,
    setSearchParams,
    urlState.ok,
  ])

  const updateFilter = useCallback(
    (key: FeedbackUrlParamKey, value: string | null) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          if (value === null || value === '') next.delete(key)
          else next.set(key, value)
          return serializeRawFilterUpdate(next)
        },
        { replace: key === 'q' },
      )
    },
    [setSearchParams],
  )

  const goToPage = useCallback(
    (page: number) => {
      setSearchParams((previous) => {
        const current = normalizeFeedbackSearchParams(previous)
        if (!current.ok) return previous
        return serializeFeedbackUrlState(
          { ...current.state, page },
          previous,
        )
      })
    },
    [setSearchParams],
  )

  const updateRating = useCallback(
    (rating: number, checked: boolean) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        const currentRatings = normalizeFeedbackSearchParams(previous).state.ratings
        const ratings = checked
          ? [...new Set([...currentRatings, rating])]
          : currentRatings.filter((value) => value !== rating)

        if (ratings.length > 0) next.set('ratings', ratings.join(','))
        else next.delete('ratings')
        return serializeRawFilterUpdate(next)
      })
    },
    [setSearchParams],
  )

  const updateVersionFilter = useCallback(
    (value: string) => {
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        next.delete('version')
        next.delete('unknownVersion')

        if (value === '__unknown__') {
          next.set('unknownVersion', 'true')
        } else if (value !== '') {
          next.set('version', value)
        }

        return serializeRawFilterUpdate(next)
      })
    },
    [setSearchParams],
  )

  const handleSearchDraftChange = useCallback((value: string) => {
    searchDraftRef.current = value
    setSearchDraft(value)
  }, [])

  const handleExportCsv = useCallback(() => {
    if (sortedReviews.length === 0) return

    const csv = reviewsToCsv(sortedReviews)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const date = new Date().toISOString().slice(0, 10)

    link.href = url
    link.download = `urban-company-synthetic-demo-${date}.csv`
    link.style.display = 'none'
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }, [sortedReviews])

  const clearFilters = useCallback(() => {
    setSearchParams((previous) => {
      const current = normalizeFeedbackSearchParams(previous).state
      return serializeFeedbackUrlState(
        {
          ...current,
          q: '',
          ratings: [],
          from: undefined,
          to: undefined,
          version: undefined,
          unknownVersion: false,
          helpful: 'any',
          length: 'any',
          page: 1,
        },
        previous,
      )
    })
  }, [setSearchParams])

  return (
    <>
      <PageHeader
        eyebrow="Customer voices · synthetic demo"
        title="Feedback Explorer"
        description="Synthetic demonstration dataset. Fabricated example records for exploring search, filters, sorting and pagination — NOT genuine Google Play reviews, NOT real customer comments, NOT real review IDs. The real 5,015-review corpus stays private; genuine aggregate statistics are on the Dashboard. Static snapshot; no raw source URLs, credentials, private evidence, or live workflow verification; not approved."
        meta={
          <>
            <span className="pill">Step 2</span>
            <span className="pill subtle">Synthetic demonstration data</span>
            <span className="pill subtle">Not genuine Google Play · not real customer data</span>
            <span className="pill subtle">Not approved · local preview only</span>
          </>
        }
      />

      {dataState.status === 'loading' ? <ReviewsLoadingState /> : null}
      {dataState.status === 'error' ? (
        <ReviewsErrorState message={dataState.message} />
      ) : null}
      {dataState.status === 'ready' ? (
        <>
          <ReadyReviewsShell
            count={dataState.data.count}
            generatedAt={dataState.data.generated_at}
            sanitised={dataState.data.privacy.sanitised}
            synthetic={dataState.data.privacy.synthetic ?? false}
            datasetKind={dataState.data.privacy.dataset_kind ?? 'synthetic_demo'}
            reviewsChanged={dataState.data.privacy.reviews_changed}
            privacyNote={dataState.data.privacy.note}
            privacyRules={dataState.data.privacy.rules}
          />

          <FeedbackFiltersPanel
            state={filterState}
            searchDraft={searchDraft}
            onSearchDraftChange={handleSearchDraftChange}
            appVersions={appVersions}
            invalidDateRange={!ok}
            error={error}
            onUpdateFilter={updateFilter}
            onUpdateRating={updateRating}
            onUpdateVersionFilter={updateVersionFilter}
            onClearFilters={clearFilters}
          />

          <ReviewResults
            page={paginatedReviews}
            sort={filterState.sort}
            totalMatching={filteredReviews.length}
            onSortChange={(sort) => updateFilter('sort', sort)}
            onPageSizeChange={(pageSize) =>
              updateFilter('pageSize', pageSize)
            }
            onPageChange={goToPage}
            onExportCsv={handleExportCsv}
          />
        </>
      ) : null}
    </>
  )
}

interface ReviewResultsProps {
  page: FeedbackPage<Review>
  sort: FeedbackSort
  totalMatching: number
  onSortChange: (sort: FeedbackSort) => void
  onPageSizeChange: (pageSize: string) => void
  onPageChange: (page: number) => void
  onExportCsv: () => void
}

function ReviewResults({
  page,
  sort,
  totalMatching,
  onSortChange,
  onPageSizeChange,
  onPageChange,
  onExportCsv,
}: ReviewResultsProps) {
  return (
    <section className="panel" aria-labelledby="review-results-title">
      <div className="panel-header">
        <div>
          <div className="kicker">Current evidence view</div>
          <h2 id="review-results-title">Review list</h2>
        </div>
        <Icon name="chat" size={20} />
      </div>

      <div className="dashboard-grid two-col">
        <div>
          <label htmlFor="feedback-sort">Sort reviews</label>
          <select
            id="feedback-sort"
            value={sort}
            onChange={(event) =>
              onSortChange(event.currentTarget.value as FeedbackSort)
            }
          >
            {FEEDBACK_SORT_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {sortLabel(option)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="feedback-page-size">Records per page</label>
          <select
            id="feedback-page-size"
            value={String(page.pageSize)}
            onChange={(event) => onPageSizeChange(event.currentTarget.value)}
          >
            {FEEDBACK_PAGE_SIZES.map((pageSize) => (
              <option key={pageSize} value={String(pageSize)}>
                {pageSize}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button
        type="button"
        disabled={totalMatching === 0}
        aria-label={`Export synthetic demonstration CSV. ${totalMatching} matching record${totalMatching === 1 ? '' : 's'}.`}
        aria-describedby="csv-export-help"
        title={totalMatching === 0 ? 'No matching records to export' : 'Export every matching synthetic record, not only this page'}
        onClick={onExportCsv}
      >
        Export synthetic CSV
      </button>
      <p id="csv-export-help" className="muted-small">
        <b>Synthetic demonstration data only.</b> Exports fabricated synthetic
        records (not genuine Google Play reviews, no real customer text/IDs) for
        all {formatNumber(totalMatching)} matching record{totalMatching === 1 ? '' : 's'},
        independently of pagination. CSV formula-injection protection retained.
      </p>

      <p aria-live="polite" aria-atomic="true">
        <b>{formatNumber(totalMatching)}</b> matching synthetic record
        {totalMatching === 1 ? '' : 's'}. Showing{' '}
        {page.totalCount === 0
          ? '0'
          : `${formatNumber(page.startIndex + 1)}–${formatNumber(page.endIndex)}`}{' '}
        of {formatNumber(page.totalCount)}. Page{' '}
        <b>{formatNumber(page.page)}</b> of <b>{formatNumber(page.pageCount)}</b>
        .
      </p>

      {page.totalCount === 0 ? (
        <div className="state-panel" role="status">
          <Icon name="search" size={20} />
          <h3>No synthetic records match the selected filters</h3>
          <p>
            Try clearing filters, adjusting the search text, widening the date
            range, or choosing another app version, rating, helpful-vote, or
            text-length filter. Records are synthetic demonstration data.
          </p>
        </div>
      ) : (
        <ReviewList reviews={page.items} />
      )}

      <PaginationControls page={page} onPageChange={onPageChange} />
    </section>
  )
}

function ReviewList({ reviews }: { reviews: Review[] }) {
  return (
    <ol className="review-list">
      {reviews.map((review) => (
        <li key={review.review_id} className="panel review-card">
          <article aria-labelledby={`review-${review.review_id}`}>
            <div className="panel-header">
              <div>
                <div className="kicker">Synthetic demo record</div>
                <h3 id={`review-${review.review_id}`}>
                  Synthetic record {review.review_id}
                </h3>
              </div>
              <span className="badge">{review.rating} star{review.rating === 1 ? '' : 's'}</span>
            </div>

            <p>{review.review_text}</p>

            <dl className="stat-list">
              <div>
                <dt>Demo ID</dt>
                <dd>{review.review_id} <span className="muted-small">synthetic · not a real review ID</span></dd>
              </div>
              <div>
                <dt>Rating</dt>
                <dd>{review.rating}</dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{formatDate(review.date)}</dd>
              </div>
              <div>
                <dt>App version</dt>
                <dd>{appVersionLabel(review.app_version)}</dd>
              </div>
              <div>
                <dt>Helpful votes</dt>
                <dd>{formatNumber(review.helpful_votes)}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>{review.source === 'synthetic_demo' ? 'synthetic_demo (fabricated; not Google Play)' : review.source}</dd>
              </div>
              <div>
                <dt>Text length</dt>
                <dd>{formatNumber(review.text_length)} characters</dd>
              </div>
            </dl>
          </article>
        </li>
      ))}
    </ol>
  )
}

function PaginationControls({
  page,
  onPageChange,
}: {
  page: FeedbackPage<Review>
  onPageChange: (page: number) => void
}) {
  return (
    <nav className="pagination" aria-label="Review pagination">
      <button
        type="button"
        disabled={!page.hasPreviousPage}
        onClick={() => onPageChange(page.page - 1)}
      >
        Previous
      </button>
      <span>
        Page {formatNumber(page.page)} of {formatNumber(page.pageCount)}
      </span>
      <button
        type="button"
        disabled={!page.hasNextPage}
        onClick={() => onPageChange(page.page + 1)}
      >
        Next
      </button>
    </nav>
  )
}

interface FeedbackFiltersPanelProps {
  state: FeedbackUrlState
  searchDraft: string
  onSearchDraftChange: (value: string) => void
  appVersions: string[]
  invalidDateRange: boolean
  error: string | null
  onUpdateFilter: (key: FeedbackUrlParamKey, value: string | null) => void
  onUpdateRating: (rating: number, checked: boolean) => void
  onUpdateVersionFilter: (value: string) => void
  onClearFilters: () => void
}

function FeedbackFiltersPanel({
  state,
  searchDraft,
  onSearchDraftChange,
  appVersions,
  invalidDateRange,
  error,
  onUpdateFilter,
  onUpdateRating,
  onUpdateVersionFilter,
  onClearFilters,
}: FeedbackFiltersPanelProps) {
  const selectedVersion = state.unknownVersion
    ? '__unknown__'
    : (state.version ?? '')
  const unavailableNamedVersion =
    !state.unknownVersion &&
    state.version !== undefined &&
    !appVersions.includes(state.version)
      ? state.version
      : null

  return (
    <section className="panel" aria-labelledby="feedback-filters-title">
      <div className="panel-header">
        <div>
          <div className="kicker">Evidence filters</div>
          <h2 id="feedback-filters-title">Filter reviews</h2>
        </div>
        <Icon name="filter" size={20} />
      </div>

      <div className="dashboard-grid two-col">
        <div>
          <label htmlFor="feedback-search">Search synthetic text or demo ID</label>
          <input
            id="feedback-search"
            type="search"
            value={searchDraft}
            autoComplete="off"
            placeholder="Enter a phrase or demo- ID"
            aria-describedby="feedback-search-help"
            onChange={(event) => {
              const value = event.currentTarget.value
              onSearchDraftChange(value)
              onUpdateFilter('q', value)
            }}
          />
          <p id="feedback-search-help" className="muted-small">
            Case-insensitive search across synthetic review text and synthetic
            demo ID. No real customer data.
          </p>
        </div>

        <div>
          <label htmlFor="feedback-version">App version</label>
          <select
            id="feedback-version"
            value={selectedVersion}
            aria-describedby="feedback-version-help"
            onChange={(event) =>
              onUpdateVersionFilter(event.currentTarget.value)
            }
          >
            <option value="">All versions</option>
            <option value="__unknown__">Unknown version</option>
            {appVersions.map((version) => (
              <option key={version} value={version}>
                {version}
              </option>
            ))}
            {unavailableNamedVersion !== null ? (
              <option value={unavailableNamedVersion}>
                {unavailableNamedVersion} (not in current dataset)
              </option>
            ) : null}
          </select>
          <p id="feedback-version-help" className="muted-small">
            {unavailableNamedVersion !== null
              ? `Named app version “${unavailableNamedVersion}” is not in the current dataset; no reviews can match it.`
              : 'All versions, a named version, or unknown version.'}
          </p>
        </div>
      </div>

      <fieldset>
        <legend>Star ratings</legend>
        <div className="dashboard-grid two-col">
          {RATING_OPTIONS.map((rating) => (
            <label key={rating} htmlFor={`feedback-rating-${rating}`}>
              <input
                id={`feedback-rating-${rating}`}
                type="checkbox"
                checked={state.ratings.includes(rating)}
                onChange={(event) =>
                  onUpdateRating(rating, event.currentTarget.checked)
                }
              />
              {rating} star{rating === 1 ? '' : 's'}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="dashboard-grid two-col">
        <div>
          <label htmlFor="feedback-from">From date</label>
          <input
            id="feedback-from"
            type="date"
            value={state.from ?? ''}
            min={FEEDBACK_DATASET_DATE_MIN}
            max={FEEDBACK_DATASET_DATE_MAX}
            aria-describedby="feedback-date-help"
            onChange={(event) =>
              onUpdateFilter('from', event.currentTarget.value || null)
            }
          />
        </div>
        <div>
          <label htmlFor="feedback-to">To date</label>
          <input
            id="feedback-to"
            type="date"
            value={state.to ?? ''}
            min={FEEDBACK_DATASET_DATE_MIN}
            max={FEEDBACK_DATASET_DATE_MAX}
            aria-describedby="feedback-date-help"
            onChange={(event) =>
              onUpdateFilter('to', event.currentTarget.value || null)
            }
          />
        </div>
      </div>
      <p id="feedback-date-help" className="muted-small">
        Inclusive dates. Dataset coverage is {FEEDBACK_DATASET_DATE_MIN} through{' '}
        {FEEDBACK_DATASET_DATE_MAX}. Valid dates in URLs are preserved exactly;
        invalid calendar dates are ignored.
      </p>

      {invalidDateRange ? (
        <div className="state-panel error" role="alert">
          <Icon name="alert" size={20} />
          <p>{error}</p>
          <p className="muted-small">
            No reviews are filtered while the date range is invalid. Correct
            either date; no dates are invented or swapped automatically.
          </p>
        </div>
      ) : null}

      <div className="dashboard-grid two-col">
        <div>
          <label htmlFor="feedback-helpful">Helpful votes</label>
          <select
            id="feedback-helpful"
            value={state.helpful}
            onChange={(event) =>
              onUpdateFilter('helpful', event.currentTarget.value)
            }
          >
            <option value="any">Any</option>
            {HELPFUL_VOTE_THRESHOLDS.map((threshold) => (
              <option key={threshold} value={String(threshold)}>
                {threshold}+
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="feedback-length">Review text length</label>
          <select
            id="feedback-length"
            value={state.length}
            onChange={(event) =>
              onUpdateFilter('length', event.currentTarget.value)
            }
          >
            {TEXT_LENGTH_FILTERS.map((length) => (
              <option key={length} value={length}>
                {textLengthLabel(length)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <button type="button" onClick={onClearFilters}>
        Clear filters
      </button>
    </section>
  )
}

function ReviewsLoadingState() {
  return (
    <div className="state-panel" role="status">
      <span className="loading-pulse" aria-hidden="true" />
      <h2>Loading synthetic demonstration data</h2>
      <p>Reading the generated synthetic review data (not real customer data).</p>
    </div>
  )
}

function ReviewsErrorState({ message }: { message: string }) {
  return (
    <div className="state-panel error" role="alert">
      <Icon name="alert" size={24} />
      <h2>Synthetic review data could not load</h2>
      <p>{message}</p>
      <p className="muted-small">
        The generated synthetic data could not be read. Source data has not been
        modified; no real customer data is shown.
      </p>
    </div>
  )
}

interface ReadyReviewsShellProps {
  count: number
  generatedAt: string
  sanitised: boolean
  synthetic: boolean
  datasetKind: string
  reviewsChanged: number
  privacyNote: string
  privacyRules: string[]
}

function ReadyReviewsShell({
  count,
  generatedAt,
  sanitised,
  synthetic,
  datasetKind,
  reviewsChanged,
  privacyNote,
  privacyRules,
}: ReadyReviewsShellProps) {
  return (
    <>
      <StatusBanner
        tone="info"
        title={`${formatNumber(count)} ${synthetic ? 'synthetic demo records' : 'sanitised reviews'} loaded`}
      >
        <p>
          {synthetic ? (
            <>
              <b>Synthetic demonstration data.</b> These {formatNumber(count)}{' '}
              records are fabricated examples, not genuine Google Play reviews,
              not real customer comments, and not real review IDs. They are not
              the original 5,015-review corpus; that real research corpus stays
              private. Genuine aggregate statistics are on the Dashboard.{' '}
            </>
          ) : null}
          The read-only dataset is validated. Search and filters affect the
          derived view only; source data is not modified. Static generated
          snapshot; automatic refresh and live n8n execution are not verified;
          not approved. (dataset_kind={datasetKind}.)
        </p>
      </StatusBanner>

      <div className="dashboard-grid two-col">
        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="kicker">Demonstration corpus</div>
              <h2>Dataset snapshot</h2>
            </div>
            <Icon name="database" size={20} />
          </div>
          <dl className="stat-list">
            <div>
              <dt>Validated record count</dt>
              <dd>
                <b>{formatNumber(count)}</b> {synthetic ? 'synthetic demo' : ''}{' '}
                records; not the real 5,015-corpus
              </dd>
            </div>
            <div>
              <dt>Generated at</dt>
              <dd>{formatTimestamp(generatedAt)} UTC</dd>
            </div>
            <div>
              <dt>Synthetic demonstration data</dt>
              <dd>
                <span className={synthetic ? 'badge success' : 'badge warning'}>
                  {synthetic ? 'Synthetic demo' : 'Not marked synthetic'}
                </span>
              </dd>
            </div>
            <div>
              <dt>Sanitisation</dt>
              <dd>
                <span className={sanitised ? 'badge success' : 'badge warning'}>
                  {sanitised ? 'Sanitised' : 'Not sanitised'}
                </span>
                {' · '}no real data
              </dd>
            </div>
            <div>
              <dt>Reviews changed for sanitisation</dt>
              <dd>{formatNumber(reviewsChanged)} (synthetic; nothing to redact)</dd>
            </div>
          </dl>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="kicker">Privacy</div>
              <h2>Synthetic-data notice</h2>
            </div>
            <Icon name="shield" size={20} />
          </div>
          <p>{privacyNote}</p>
          <ul className="check-list">
            {privacyRules.map((rule) => (
              <li key={rule}>
                <Icon name="check" size={16} />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="panel boundary-panel feedback-provenance" aria-label="Provenance freshness and source scope">
        <div className="panel-header">
          <div>
            <div className="kicker">Provenance · freshness · scope</div>
            <h2>Synthetic demo; not genuine Google Play; static generated snapshot</h2>
          </div>
          <span className="badge warning">Not approved · local preview</span>
        </div>
        <dl className="stat-list feedback-provenance-grid">
          <div><dt>Source scope</dt><dd>Synthetic `reviews.json` only (`source=synthetic_demo`); fabricated; not genuine Google Play; not YouTube, Reddit, Company Research, or n8n outputs; not real customer reviews.</dd></div>
          <div><dt>Real research corpus</dt><dd>Real 5,015 Google Play aggregates remain on Dashboard; real sanitised original kept private, not loaded here.</dd></div>
          <div><dt>Freshness</dt><dd>Generated at {formatTimestamp(generatedAt)} UTC; static snapshot; no generated-at change inferred.</dd></div>
          <div><dt>Website dataset</dt><dd>Loaded from generated synthetic JSON; no live data.</dd></div>
          <div><dt>Automatic refresh</dt><dd>Not verified; no live workflow execution.</dd></div>
          <div><dt>Live collection workflow</dt><dd>Not verified; no published n8n output.</dd></div>
          <div><dt>Research approval</dt><dd>not_approved; no production accuracy, causality, retention, churn, repeat-booking, or market-size claims.</dd></div>
          <div><dt>Privacy</dt><dd>Synthetic only; no raw customer text, real personal IDs, private evidence, source URLs, credentials, API keys, or tokens.</dd></div>
          <div><dt>Publication</dt><dd>Local preview; synthetic-only Feedback Explorer; real originals private.</dd></div>
        </dl>
      </section>

      <section className="panel boundary-panel" aria-label="Synthetic data notice">
        <div className="panel-header">
          <div>
            <div className="kicker">Deployment notice</div>
            <h2>Synthetic demonstration data, not real customer feedback</h2>
          </div>
          <span className="badge warning">
            <Icon name="alert" size={14} /> Synthetic · not approved
          </span>
        </div>
        <p>
          Every record here is fabricated for interface testing; nothing is a
          genuine Google Play review, real customer comment, or real customer
          ID. No automated-sanitisation claim is made because no real personal
          data is present. Real research/raw files remain private and unchanged;
          production accuracy, causality, retention, churn, and live execution
          are not claimed. Not approved; deploy only after approval.
        </p>
      </section>
    </>
  )
}

function getAppVersionFilter(state: FeedbackUrlState): AppVersionFilter {
  if (state.unknownVersion) return UNKNOWN_APP_VERSION
  if (state.version) return { kind: 'named', version: state.version }
  return ALL_APP_VERSIONS
}

function getNamedAppVersions(reviews: readonly { app_version: string | null }[]): string[] {
  const versions = new Set<string>()
  for (const review of reviews) {
    if (review.app_version !== null && review.app_version.trim() !== '') {
      versions.add(review.app_version)
    }
  }
  return [...versions].sort((a, b) => a.localeCompare(b))
}

function serializeRawFilterUpdate(next: URLSearchParams): URLSearchParams {
  next.delete('page')
  const normalized = normalizeFeedbackSearchParams(next)
  if (!normalized.ok) return next
  return serializeFeedbackUrlState({ ...normalized.state, page: 1 }, next)
}

function sortLabel(value: FeedbackSort): string {
  if (value === 'newest') return 'Newest'
  if (value === 'oldest') return 'Oldest'
  if (value === 'highest-rating') return 'Highest rating'
  if (value === 'lowest-rating') return 'Lowest rating'
  if (value === 'most-helpful') return 'Most helpful'
  if (value === 'longest-text') return 'Longest text'
  return 'Shortest text'
}

function appVersionLabel(value: string | null): string {
  return value === null || value.trim() === '' ? 'Unknown version' : value
}

function textLengthLabel(value: TextLengthFilter): string {
  if (value === 'short') return 'Short (<20 characters)'
  if (value === 'medium') return 'Medium (20–199 characters)'
  if (value === 'long') return 'Long (200+ characters)'
  return 'Any length'
}
