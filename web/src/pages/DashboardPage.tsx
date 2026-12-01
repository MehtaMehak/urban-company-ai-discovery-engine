import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { MetricCard } from '../components/MetricCard'
import { MonthlyBars } from '../components/MonthlyBars'
import { RatingDonut } from '../components/RatingDonut'
import { StatusBanner } from '../components/StatusBanner'
import { useDashboardData } from '../data/useDashboardData'
import { useResearchDataset, type ResearchPayload } from '../data/useResearchData'
import {
  formatDateRange,
  formatNumber,
  formatPercent,
  formatTimestamp,
} from '../lib/format'
import './DashboardPage.css'

interface RawFeedback extends ResearchPayload {
  non_empty_records: number
  physical_data_rows: number
  source_breakdown: Record<string, number>
  source_breakdown_total: number
}

interface GooglePlayAIAnalysis extends ResearchPayload {
  unique_id_count: number
  duplicate_id_occurrences: number
  not_additional_google_play_reviews: boolean
  overlay_on_existing_reviews: boolean
  not_approved_analysis?: boolean
}

interface RelevanceScreening extends ResearchPayload {
  not_total_screened_corpus?: boolean
}

interface GoldenSet extends ResearchPayload {
  agreement_total: number
  agree_count: number
  disagree_count: number
  agreement_rate: number | null
  approval_status?: string
  not_production_accuracy?: boolean
}

interface OpportunityAnalysis extends ResearchPayload {
  actual_record_count: number
  not_approved_analysis?: boolean
}

interface CompanyResearch extends ResearchPayload {
  backup?: boolean
  counted_with_primary?: boolean
  source_approval_status?: string
}

interface AIAnalyzer extends ResearchPayload {
  not_approved_analysis?: boolean
  not_verified_retention_or_churn?: boolean
}

interface CustomerInsights extends ResearchPayload {
  not_approved_analysis?: boolean
}

function HeroArt() {
  return (
    <svg
      className="hero-art"
      viewBox="0 0 520 260"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id="dot-grid"
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2" cy="2" r="1" fill="#8fc7a9" opacity="0.22" />
        </pattern>
      </defs>
      <rect width="520" height="260" fill="url(#dot-grid)" />
      {Array.from({ length: 22 }, (_, index) => (
        <path
          key={index}
          fill="none"
          stroke="#8fd2ae"
          strokeWidth="1.1"
          opacity={0.16 + index * 0.014}
          d={`M ${-20 + index * 7} 285 C ${100 + index * 3} ${
            245 - index * 6
          } ${150 + index * 4} ${125 - index * 4} ${240 + index * 5} ${
            155 - index * 2
          } S ${355 + index * 4} ${235 - index * 5} 560 ${5 - index * 4}`}
        />
      ))}
    </svg>
  )
}

function LoadingState() {
  return (
    <div className="state-panel" role="status">
      <span className="loading-pulse" aria-hidden="true" />
      <h2>Loading the research snapshot</h2>
      <p>Reading the generated dashboard data.</p>
    </div>
  )
}

export function DashboardPage() {
  const state = useDashboardData()

  const rawFeedbackState = useResearchDataset<RawFeedback>('/data/raw-feedback.json')
  const googlePlayAIState = useResearchDataset<GooglePlayAIAnalysis>('/data/google-play-ai-analysis.json')
  const relevanceState = useResearchDataset<RelevanceScreening>('/data/relevance-screening.json')
  const relevanceBatch2State = useResearchDataset<RelevanceScreening>('/data/relevance-screening-batch-2.json')
  const goldenSetState = useResearchDataset<GoldenSet>('/data/golden-set.json')
  const opportunityState = useResearchDataset<OpportunityAnalysis>('/data/opportunity-analysis.json')
  const companyResearchState = useResearchDataset<CompanyResearch>('/data/company-research.json')
  const companyBackupState = useResearchDataset<CompanyResearch>('/data/company-research-backup.json')
  const aiAnalyzerState = useResearchDataset<AIAnalyzer>('/data/ai-analyzer.json')
  const customerInsightsState = useResearchDataset<CustomerInsights>('/data/customer-insights.json')

  if (state.status === 'loading') {
    return (
      <div className="dashboard-page">
        <LoadingState />
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="dashboard-page">
        <div className="state-panel error" role="alert">
          <Icon name="alert" size={24} />
          <h2>Dashboard data could not load</h2>
          <p>{state.message}</p>
          <p className="muted-small">
            The generated dashboard snapshot could not be read. No live workflow
            or automatic refresh is assumed.
          </p>
        </div>
      </div>
    )
  }

  const data = state.data
  const { quality, ratings, scope, app_versions, helpful_votes, text } = data
  const lowStarDetail = `${formatNumber(ratings.low_star_count)} reviews rated 1–2 stars`
  const helpfulDetail = `${formatNumber(
    helpful_votes.reviews_with_votes,
  )} reviews with at least one vote`

  const rawFeedback = rawFeedbackState.status === 'ready' ? rawFeedbackState.data : null
  const googlePlayAI = googlePlayAIState.status === 'ready' ? googlePlayAIState.data : null
  const relevance = relevanceState.status === 'ready' ? relevanceState.data : null
  const relevanceBatch2 = relevanceBatch2State.status === 'ready' ? relevanceBatch2State.data : null
  const goldenSet = goldenSetState.status === 'ready' ? goldenSetState.data : null
  const opportunity = opportunityState.status === 'ready' ? opportunityState.data : null
  const companyResearch = companyResearchState.status === 'ready' ? companyResearchState.data : null
  const companyBackup = companyBackupState.status === 'ready' ? companyBackupState.data : null
  const aiAnalyzer = aiAnalyzerState.status === 'ready' ? aiAnalyzerState.data : null
  const customerInsights = customerInsightsState.status === 'ready' ? customerInsightsState.data : null

  const rawFeedbackTotal = safeCount(rawFeedback?.record_count || rawFeedback?.non_empty_records)
  const youtubeCount = safeCount(rawFeedback?.source_breakdown?.YouTube)
  const redditCount = safeCount(rawFeedback?.source_breakdown?.Reddit)
  const googlePlayAIAnalysisCount = safeCount(googlePlayAI?.record_count)
  const goldenSetCount = safeCount(goldenSet?.record_count || goldenSet?.agreement_total)
  const opportunityCount = safeCount(opportunity?.record_count || opportunity?.actual_record_count)
  const companyResearchCount = safeCount(companyResearch?.record_count)
  const companyBackupCount = safeCount(companyBackup?.record_count)
  const aiAnalyzerCount = safeCount(aiAnalyzer?.record_count)
  const customerInsightsCount = safeCount(customerInsights?.record_count)

  return (
    <div className="dashboard-page">
      <section className="hero">
        <HeroArt />
        <div className="hero-copy">
          <div className="eyebrow">Consumer discovery research</div>
          <h1>Urban Company AI Discovery Engine</h1>
          <p>
            A research workspace for understanding public customer feedback
            across the Urban Company service journey — from discovery and
            booking to delivery, recovery and repeat consideration.
          </p>
          <div className="hero-meta">
            <span>Google Play</span>
            <span>{formatDateRange(scope.date_min, scope.date_max)}</span>
            <span>{formatNumber(quality.row_count)} raw reviews</span>
            <span>India · English collection</span>
          </div>
        </div>
      </section>

      <StatusBanner tone="info" title="Generated sanitised static snapshot — not live verification">
        <p>
          This dashboard loads generated sanitised JSON snapshots, not a live raw
          CSV feed. Google Play metrics are source-sample metrics; research
          outputs are workbook-local and not approved. Live workflow execution,
          published status, automatic website refresh, production AI accuracy,
          retention, churn, repeat-booking, causality, or market-size claims are
          not verified.
        </p>
      </StatusBanner>

      <section className="metrics-grid" aria-label="Key dataset metrics">
        <MetricCard
          accent
          icon="database"
          label="Raw reviews"
          value={formatNumber(quality.row_count)}
          detail="Google Play records in generated snapshot"
        />
        <MetricCard
          icon="star"
          label="Mean rating"
          value={ratings.average.toFixed(2)}
          detail={`Across ${formatNumber(ratings.total)} rated reviews`}
        />
        <MetricCard
          icon="trend"
          label="1–2 star share"
          value={formatPercent(ratings.low_star_percentage)}
          detail={lowStarDetail}
        />
        <MetricCard
          icon="calendar"
          label="Date coverage"
          value={`${scope.span_days} days`}
          detail={formatDateRange(scope.date_min, scope.date_max)}
        />
        <MetricCard
          icon="chat"
          label="Helpful votes"
          value={formatNumber(helpful_votes.total)}
          detail={helpfulDetail}
        />
      </section>

      <nav className="dashboard-links" aria-label="Research navigation">
        <Link className="dashboard-link" to="/feedback">
          <Icon name="chat" size={17} />
          <span>Feedback Explorer</span>
          <small>Synthetic demo records · not genuine Google Play</small>
        </Link>
        <Link className="dashboard-link" to="/ai-analysis">
          <Icon name="spark" size={17} />
          <span>AI Analysis</span>
          <small>Workbook-local AI outputs; not approved</small>
        </Link>
        <Link className="dashboard-link" to="/golden-set">
          <Icon name="check" size={17} />
          <span>Golden Set</span>
          <small>20 local records; approval not verified</small>
        </Link>
        <Link className="dashboard-link" to="/investigation">
          <Icon name="search" size={17} />
          <span>Opportunity Investigation</span>
          <small>6 incomplete rows; not validated</small>
        </Link>
        <Link className="dashboard-link" to="/methodology">
          <Icon name="book" size={17} />
          <span>Research Methodology</span>
          <small>Sources, workflows, privacy, limitations</small>
        </Link>
      </nav>

      <section className="panel dashboard-section" aria-labelledby="record-status-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Record status</div>
            <h2 id="record-status-title">Collected, screened, AI-analysed and human-reviewed are not the same</h2>
          </div>
          <span className="badge warning">Not approved</span>
        </div>
        <div className="status-grid" aria-label="Record status distinctions">
          <article className="status-card">
            <span className="status-kicker">Collected</span>
            <strong>{formatNumber(quality.row_count)}</strong>
            <p>Google Play sanitised snapshot records. Separate sources are not added together.</p>
          </article>
          <article className="status-card">
            <span className="status-kicker">Screened</span>
            <strong>{formatCount(relevance?.record_count)} + {formatCount(relevanceBatch2?.record_count)}</strong>
            <p>Relevance Screening + Batch 2 separate tabs; not a unique screened total; no combined total. Not available if source dataset is not loaded.</p>
          </article>
          <article className="status-card">
            <span className="status-kicker">AI-analysed</span>
            <strong>Separate counts</strong>
            <p>See separate source cards; not additive; Google Play AI Analysis is an overlay, not additional reviews; production approval not verified.</p>
          </article>
          <article className="status-card">
            <span className="status-kicker">Human-reviewed</span>
            <strong>{formatNumber(goldenSetCount)}</strong>
            <p>Golden dataset workbook-local records; human/AI agreement fields; approval not verified; not production accuracy.</p>
          </article>
        </div>
      </section>

      <section className="panel dashboard-section" aria-labelledby="source-coverage-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Source coverage</div>
            <h2 id="source-coverage-title">Separate safe generated datasets; no combined totals</h2>
          </div>
          <Icon name="database" size={20} />
        </div>
        <p className="panel-note">
          Counts are collected, workbook-local, screened, analysed, human-reviewed,
          overlay, or backup counts as labelled. They are not added together and
          not unique-customer counts. Research sources are `not_approved`; live
          execution is not verified.
        </p>
        <div className="source-coverage-grid">
          <article className="source-coverage-card">
            <span className="status-kicker">Google Play primary</span>
            <strong>{formatNumber(quality.row_count)}</strong>
            <p>Sanitised static snapshot; `website_dataset=generated`; live collection workflow not verified; not population.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">Raw Feedback</span>
            <strong>{formatCount(rawFeedbackTotal)}</strong>
            <p>YouTube {formatCount(youtubeCount)} + Reddit {formatCount(redditCount)}; workbook-local; not unique customers; not added to Google Play.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">Google Play AI Analysis</span>
            <strong>{formatCount(googlePlayAIAnalysisCount)}</strong>
            <p>Overlay; not additional Google Play reviews; {formatCount(googlePlayAI?.unique_id_count)} unique; {formatCount(googlePlayAI?.duplicate_id_occurrences)} duplicate occurrences; approval not verified.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">Relevance screening</span>
            <strong>{formatCount(relevance?.record_count)} + {formatCount(relevanceBatch2?.record_count)}</strong>
            <p>Relevance Screening + Batch 2 separate rows; not necessarily unique; not production screening total; no combined total.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">AI Analyzer</span>
            <strong>{formatCount(aiAnalyzerCount)}</strong>
            <p>Workbook-local AI fields; not approved; no verified retention/churn; not additional reviews.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">Customer Insights</span>
            <strong>{formatCount(customerInsightsCount)}</strong>
            <p>Workbook-local safe aggregates; no raw evidence; not unique customers; not approved.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">Golden dataset</span>
            <strong>{formatCount(goldenSetCount)}</strong>
            <p>Human/AI labels; observed agreement {formatAgreement(goldenSet?.agreement_rate)}; not production accuracy; not approved.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">Opportunity analysis</span>
            <strong>{formatCount(opportunityCount)}</strong>
            <p>Workbook-local rows; incomplete; unvalidated hypotheses; not six validated opportunities; no causal/retention/churn claims.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">Company Research</span>
            <strong>{formatCount(companyResearchCount)}</strong>
            <p>Primary official research extract; original documents not present; approval not verified; source URLs withheld.</p>
          </article>
          <article className="source-coverage-card">
            <span className="status-kicker">Company Research Backup</span>
            <strong>{formatCount(companyBackupCount)}</strong>
            <p>Separate backup; not counted with primary; not additive; `counted_with_primary=false`.</p>
          </article>
        </div>
      </section>

      <div className="dashboard-grid two-col">
        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="kicker">Rating distribution</div>
              <h2>Star mix</h2>
            </div>
            <span className="tag">{formatNumber(ratings.total)} rated</span>
          </div>
          <RatingDonut
            distribution={ratings.distribution}
            average={ratings.average}
          />
          <p className="panel-note">
            The collected sample is bimodal: 5-star reviews account for{' '}
            {formatPercent(
              ratings.distribution.find((bucket) => bucket.stars === 5)
                ?.percentage ?? 0,
            )}{' '}
            while 1–2 star reviews account for{' '}
            {formatPercent(ratings.low_star_percentage)}.
          </p>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="kicker">Collected volume</div>
              <h2>Reviews by month</h2>
            </div>
            <span className="tag">Source dates</span>
          </div>
          <MonthlyBars months={data.monthly_volume} />
          <p className="panel-note">
            November is partial: the source window ends on 28 Nov 2026. These
            are counts in the collected sample, not all Google Play reviews.
          </p>
        </section>
      </div>

      <div className="dashboard-grid two-col">
        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="kicker">Validation</div>
              <h2>Data coverage & quality</h2>
            </div>
            <span className="badge success">
              <Icon name="check" size={14} /> Passed
            </span>
          </div>

          <ul className="check-list">
            <li>
              <Icon name="check" size={16} />
              <span>
                <b>{formatNumber(quality.row_count)}</b> data rows and{' '}
                <b>{quality.column_count}</b> columns
              </span>
            </li>
            <li>
              <Icon name="check" size={16} />
              <span>
                <b>{formatNumber(quality.unique_review_ids)}</b> unique review
                IDs; <b>{quality.duplicate_review_ids}</b> duplicates
              </span>
            </li>
            <li>
              <Icon name="check" size={16} />
              <span>
                <b>{quality.blank_review_text}</b> blank review texts;{' '}
                <b>{quality.blank_rating}</b> blank ratings;{' '}
                <b>{quality.blank_date}</b> blank dates
              </span>
            </li>
            <li>
              <Icon name="check" size={16} />
              <span>
                <b>{quality.extra_field_rows}</b> malformed rows;{' '}
                <b>{quality.invalid_ratings}</b> invalid ratings;{' '}
                <b>{quality.invalid_dates}</b> invalid dates
              </span>
            </li>
            <li className="warning">
              <Icon name="alert" size={16} />
              <span>
                <b>{formatNumber(quality.blank_app_version)}</b> rows (
                {formatPercent(
                  (quality.blank_app_version / quality.row_count) * 100,
                )}
                ) have no app version
              </span>
            </li>
            <li>
              <Icon name="check" size={16} />
              <span>
                <b>{quality.blank_source}</b> blank sources; all records are
                labelled <b>google_play</b>
              </span>
            </li>
          </ul>

          <div className="source-footnote">
            <Icon name="shield" size={15} />
            <span>
              Generated {formatTimestamp(data.generated_at)} UTC · real research
              corpus kept private; public Feedback Explorer uses synthetic demo
            </span>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="kicker">Dataset shape</div>
              <h2>What is inside</h2>
            </div>
            <span className="tag">Google Play only</span>
          </div>

          <dl className="stat-list">
            <div>
              <dt>App versions</dt>
              <dd>
                <b>{app_versions.named_versions}</b> named versions;{' '}
                {formatNumber(app_versions.unknown_count)} unknown
              </dd>
            </div>
            <div>
              <dt>Review length</dt>
              <dd>
                Median <b>{text.median_length}</b> characters; mean{' '}
                {text.mean_length}
              </dd>
            </div>
            <div>
              <dt>Short reviews</dt>
              <dd>
                <b>{formatNumber(text.reviews_under_20_chars)}</b> under 20
                characters
              </dd>
            </div>
            <div>
              <dt>Most helpful</dt>
              <dd>
                One review has <b>{formatNumber(helpful_votes.max)}</b> helpful
                votes
              </dd>
            </div>
            <div>
              <dt>Collection method</dt>
              <dd>{scope.collection_method}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="panel dashboard-section" id="provenance" aria-labelledby="provenance-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Provenance & freshness</div>
            <h2 id="provenance-title">Static generated snapshot</h2>
          </div>
          <Icon name="info" size={20} />
        </div>
        <dl className="stat-list provenance-grid">
          <div><dt>Dashboard generated at</dt><dd>{formatTimestamp(data.generated_at)} UTC</dd></div>
          <div><dt>Source format</dt><dd>{data.source.format}</dd></div>
          <div><dt>Source size</dt><dd>{formatNumber(data.source.size_bytes)} bytes</dd></div>
          <div><dt>Scope</dt><dd>{scope.source}; <code>{scope.app_id}</code>; {scope.language}; {scope.country}; {formatDateRange(scope.date_min, scope.date_max)}</dd></div>
          <div><dt>Quality status</dt><dd>{quality.status}</dd></div>
          <div><dt>Website dataset</dt><dd>Loaded from generated sanitised JSON</dd></div>
          <div><dt>Live collection workflow</dt><dd>Not verified</dd></div>
          <div><dt>Automatic website refresh</dt><dd>Not verified</dd></div>
          <div><dt>Published workflow</dt><dd>Not verified; no n8n output is connected here</dd></div>
          <div><dt>Research approval</dt><dd>not_approved; no production readiness</dd></div>
        </dl>
        <p className="panel-note">
          `dashboard.json` (genuine aggregates over the real 5,015-review corpus;
          original kept private; no source checksum or source file name) and
          `reviews.json` (Feedback Explorer: 40 clearly labelled synthetic
          demonstration records, not genuine Google Play reviews) are separate
          static generated artifacts. No `meta.json`. No source URLs, credentials,
          private evidence, raw customer text, real customer IDs, or private paths
          are added.
        </p>
      </section>

      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="kicker">Research pipeline</div>
            <h2>What is complete and what is pending</h2>
          </div>
          <span className="tag">Step 1 + Stage 1 data</span>
        </div>

        <div className="pipeline">
          <div className="pipeline-step complete">
            <span className="pipeline-index">01</span>
            <div>
              <h3>Collection</h3>
              <p>
                {formatNumber(quality.row_count)} public Google Play reviews in
                generated sanitised snapshot for <code>{scope.app_id}</code>;
                separate workbook sources are not added.
              </p>
            </div>
            <span className="badge success">Snapshot loaded</span>
          </div>
          <div className="pipeline-step complete">
            <span className="pipeline-index">02</span>
            <div>
              <h3>Screening</h3>
              <p>
                Google Play corpus validated; separate Relevance Screening and
                Relevance Screening - Batch 2 generated datasets exist; not a
                unique screened total.
              </p>
            </div>
            <span className="badge success">Separate outputs</span>
          </div>
          <div className="pipeline-step progress">
            <span className="pipeline-index">03</span>
            <div>
              <h3>AI analysis</h3>
              <p>
                Google Play AI Analysis, AI Analyzer, Customer Insights and
                Opportunity analysis generated safe outputs; not approved
                production findings; not verified live n8n output.
              </p>
            </div>
            <span className="badge warning">Not approved</span>
          </div>
          <div className="pipeline-step progress">
            <span className="pipeline-index">04</span>
            <div>
              <h3>Golden Set</h3>
              <p>
                Golden dataset has {formatCount(goldenSetCount)} workbook-local
                records; human/AI agreement fields; not verified approval or
                production accuracy.
              </p>
            </div>
            <span className="badge warning">Not approved</span>
          </div>
          <div className="pipeline-step pending">
            <span className="pipeline-index">05</span>
            <div>
              <h3>Opportunity investigation</h3>
              <p>
                {formatCount(opportunityCount)} workbook-local rows; incomplete
                fields; unvalidated hypotheses; no verified four-theme approval.
              </p>
            </div>
            <span className="badge">Not validated</span>
          </div>
        </div>
      </section>

      <section className="panel boundary-panel">
        <div className="panel-header">
          <div>
            <div className="kicker">Interpretation guardrail</div>
            <h2>What this dataset can and cannot tell us</h2>
          </div>
          <Icon name="info" size={20} />
        </div>
        <div className="boundary-grid">
          <div>
            <h3>Can show</h3>
            <ul>
              <li>What reviewers chose to write publicly in sanitised generated data.</li>
              <li>Rating mix and review volume in this collected sample.</li>
              <li>App-version and helpful-vote coverage where present.</li>
              <li>Workbook-local research categories and safe aggregate outputs; not approved production evidence.</li>
            </ul>
          </div>
          <div>
            <h3>Cannot show</h3>
            <ul>
              <li>All Urban Company customers or all app reviews; no representativeness claim.</li>
              <li>Verified bookings, retention, churn, repeat booking, customer lifetime, or market size.</li>
              <li>City or service-category performance from this Google Play sample alone.</li>
              <li>Causal explanations, production accuracy, human approval, or live workflow execution.</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  )
}

function safeCount(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function formatCount(value: number | null | undefined): string {
  return value === null || value === undefined ? 'Not available' : formatNumber(value)
}

function formatAgreement(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? formatPercent(value * 100, 1)
    : 'Not available'
}
