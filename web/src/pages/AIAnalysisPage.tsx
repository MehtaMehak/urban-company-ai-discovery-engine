import { Icon } from '../components/Icon'
import { MetricCard } from '../components/MetricCard'
import { PageHeader } from '../components/PageHeader'
import { StatusBanner } from '../components/StatusBanner'
import {
  useResearchDataset,
  type AIEvidenceLog,
  type Distribution,
  type ResearchPayload,
  type ResearchState,
} from '../data/useResearchData'
import { formatNumber, formatPercent, formatTimestamp } from '../lib/format'
import './AIAnalysisPage.css'

interface GooglePlayAIAnalysis extends ResearchPayload {
  sheet_name: string
  unique_id_count: number
  duplicate_id_occurrences: number
  public_google_play_corpus_count: number | null
  overlap_with_public_google_play_corpus: number | null
  not_found_in_public_google_play_corpus: number | null
  not_additional_google_play_reviews: boolean
  overlay_on_existing_reviews: boolean
  source_distribution: Distribution
  sentiment_distribution: Distribution
  topic_distribution: Distribution
  rating_distribution: Distribution
  not_approved_analysis?: boolean
}

interface AIAnalyzer extends ResearchPayload {
  sheet_name: string
  experience_distribution: Distribution
  journey_stage_distribution: Distribution
  repeat_behaviour_distribution: Distribution
  confidence_distribution: Distribution
  customer_need_populated_count: number
  evidence_populated_count: number
  reason_for_returning_populated_count: number
  reason_for_not_returning_populated_count: number
  unmet_need_populated_count: number
  not_approved_analysis?: boolean
  repeat_behaviour_not_verified_retention_churn?: boolean
}

interface RelevanceScreening extends ResearchPayload {
  sheet_name: string
  relevance_category_distribution: Distribution
  confidence_distribution: Distribution
  not_total_screened_corpus?: boolean
}

interface CustomerInsights extends ResearchPayload {
  sheet_name: string
  records: Array<{
    service_category: string | null
    journey_stage: string | null
    customer_problem_present: boolean
    evidence_from_comment_present: boolean
    possible_unmet_need_present: boolean
  }>
  service_category_distribution: Distribution
  journey_stage_distribution: Distribution
  customer_problem_populated_count: number
  evidence_from_comment_populated_count: number
  possible_unmet_need_populated_count: number
  not_approved_analysis?: boolean
}

export function AIAnalysisPage() {
  const googlePlayState = useResearchDataset<GooglePlayAIAnalysis>(
    '/data/google-play-ai-analysis.json',
  )
  const analyzerState = useResearchDataset<AIAnalyzer>('/data/ai-analyzer.json')
  const relevanceState = useResearchDataset<RelevanceScreening>(
    '/data/relevance-screening.json',
  )
  const relevanceBatch2State = useResearchDataset<RelevanceScreening>(
    '/data/relevance-screening-batch-2.json',
  )
  const evidenceLogState = useResearchDataset<AIEvidenceLog>(
    '/data/ai-evidence-log.json',
  )
  const customerInsightsState = useResearchDataset<CustomerInsights>(
    '/data/customer-insights.json',
  )

  const states: ResearchState<unknown>[] = [
    googlePlayState,
    analyzerState,
    relevanceState,
    relevanceBatch2State,
    evidenceLogState,
    customerInsightsState,
  ]

  if (states.some((state) => state.status === 'loading')) {
    return (
      <div className="dashboard-page ai-analysis-page">
        <PageHeader
          eyebrow="Analysis layer"
          title="AI Analysis"
          description="Workbook-local AI analysis outputs, shown only as privacy-safe aggregate summaries."
        />
        <LoadingState label="Loading privacy-safe analysis datasets" />
      </div>
    )
  }

  const failed = states.find((state) => state.status === 'error')
  if (failed?.status === 'error') {
    return (
      <div className="dashboard-page ai-analysis-page">
        <PageHeader
          eyebrow="Analysis layer"
          title="AI Analysis"
          description="Workbook-local AI analysis outputs, shown only as privacy-safe aggregate summaries."
        />
        <ErrorState message={failed.message} />
      </div>
    )
  }

  const googlePlay =
    googlePlayState.status === 'ready' ? googlePlayState.data : null
  const analyzer = analyzerState.status === 'ready' ? analyzerState.data : null
  const relevance =
    relevanceState.status === 'ready' ? relevanceState.data : null
  const relevanceBatch2 =
    relevanceBatch2State.status === 'ready' ? relevanceBatch2State.data : null
  const evidenceLog =
    evidenceLogState.status === 'ready' ? evidenceLogState.data : null
  const customerInsights =
    customerInsightsState.status === 'ready' ? customerInsightsState.data : null

  if (
    !googlePlay ||
    !analyzer ||
    !relevance ||
    !relevanceBatch2 ||
    !evidenceLog ||
    !customerInsights
  ) {
    return (
      <div className="dashboard-page ai-analysis-page">
        <PageHeader
          eyebrow="Analysis layer"
          title="AI Analysis"
          description="Workbook-local AI analysis outputs, shown only as privacy-safe aggregate summaries."
        />
        <EmptyState label="No privacy-safe analysis data is available." />
      </div>
    )
  }

  const screenedRows =
    safeCount(relevance.record_count) + safeCount(relevanceBatch2.record_count)

  return (
    <div className="dashboard-page ai-analysis-page">
      <PageHeader
        eyebrow="Analysis layer"
        title="AI Analysis"
        description="Workbook-local AI outputs rendered as privacy-safe aggregate counts and category distributions. No raw comments, feedback IDs, private evidence, source URLs, or credentials are shown."
        meta={
          <>
            <span className="pill">Workbook-local analysis</span>
            <span className="pill subtle">Not approved</span>
            <span className="pill subtle">Not verified live execution</span>
          </>
        }
      />

      <StatusBanner tone="info" title="AI analysis is workbook-local and not approved">
        <p>
          These are exported research outputs, not verified production findings.
          Google Play AI Analysis is an overlay on existing reviews, not additional
          reviews. Relevance screening is not a unique screened total. No verified
          retention, churn, causal findings, or production accuracy are claimed.
        </p>
      </StatusBanner>

      <section className="metrics-grid ai-analysis-metrics" aria-label="Analysis coverage">
        <MetricCard
          accent
          icon="database"
          label="Google Play AI Analysis"
          value={formatNumber(googlePlay.record_count)}
          detail={`Overlay; not additional reviews. ${formatCount(googlePlay.unique_id_count)} unique IDs; ${formatCount(googlePlay.duplicate_id_occurrences)} duplicate occurrences.`}
        />
        <MetricCard
          icon="spark"
          label="AI Analyzer"
          value={formatNumber(analyzer.record_count)}
          detail="Workbook-local customer-need, journey, experience, repeat-behaviour, confidence fields."
        />
        <MetricCard
          icon="filter"
          label="Relevance-screening rows"
          value={formatNumber(screenedRows)}
          detail={`${formatNumber(relevance.record_count)} + ${formatNumber(relevanceBatch2.record_count)} separate tab rows; not unique total.`}
        />
        <MetricCard
          icon="chat"
          label="Customer Insights"
          value={formatNumber(customerInsights.record_count)}
          detail="Safe service-category and journey-stage aggregates; no raw evidence."
        />
        <MetricCard
          icon="file"
          label="AI evidence log"
          value={formatNumber(evidenceLog.record_count)}
          detail={`${formatNumber(evidenceLog.metric_result_pairs)} metric/result pairs; evaluation summary, not causal proof.`}
        />
      </section>

      <section className="panel provenance-panel">
        <div className="panel-header">
          <div>
            <div className="kicker">Data provenance &amp; approval</div>
            <h2>What these datasets are</h2>
          </div>
          <Icon name="shield" size={20} />
        </div>
        <div className="provenance-grid">
          <ProvenanceNotice data={googlePlay} sourceLabel={googlePlay.sheet_name} />
          <ProvenanceNotice data={analyzer} sourceLabel={analyzer.sheet_name} />
          <ProvenanceNotice data={relevance} sourceLabel={relevance.sheet_name} />
          <ProvenanceNotice data={relevanceBatch2} sourceLabel={relevanceBatch2.sheet_name} />
          <ProvenanceNotice data={evidenceLog} sourceLabel={evidenceLog.sheet_name} />
          <ProvenanceNotice data={customerInsights} sourceLabel={customerInsights.sheet_name} />
        </div>
      </section>

      <div className="dashboard-grid two-col ai-analysis-section">
        <section className="panel" aria-labelledby="google-play-overlay-title">
          <div className="panel-header">
            <div>
              <div className="kicker">Google Play analysis overlay</div>
              <h2 id="google-play-overlay-title">Coverage, not extra reviews</h2>
            </div>
            <span className="badge warning">Not approved</span>
          </div>
          <dl className="stat-list">
            <div>
              <dt>Records in sheet</dt>
              <dd><b>{formatNumber(googlePlay.record_count)}</b></dd>
            </div>
            <div>
              <dt>Unique Review IDs</dt>
              <dd><b>{formatCount(googlePlay.unique_id_count)}</b>; IDs withheld</dd>
            </div>
            <div>
              <dt>Duplicate occurrences</dt>
              <dd><b>{formatCount(googlePlay.duplicate_id_occurrences)}</b> within sheet; not added to review total</dd>
            </div>
            <div>
              <dt>Public Google Play corpus</dt>
              <dd><b>{formatCount(googlePlay.public_google_play_corpus_count)}</b> existing sanitized reviews</dd>
            </div>
            <div>
              <dt>Overlap with public corpus</dt>
              <dd><b>{formatCount(googlePlay.overlap_with_public_google_play_corpus)}</b> unique IDs match; not added</dd>
            </div>
            <div>
              <dt>Not found in public corpus</dt>
              <dd><b>{formatCount(googlePlay.not_found_in_public_google_play_corpus)}</b> unique IDs; join needs verification</dd>
            </div>
          </dl>
          <p className="panel-note">
            `Google Play AI Analysis` is an AI overlay. Do not add {formatNumber(googlePlay.record_count)} to
            the {formatCount(googlePlay.public_google_play_corpus_count)} Google Play review total.
          </p>
        </section>

        <section className="panel" aria-labelledby="source-distribution-title">
          <div className="panel-header">
            <div>
              <div className="kicker">Source</div>
              <h2 id="source-distribution-title">Analysed source mix</h2>
            </div>
            <span className="tag">Aggregate</span>
          </div>
          <DistributionBars
            title="Source distribution"
            distribution={googlePlay.source_distribution}
            emptyLabel="No source distribution is available."
          />
          <DistributionBars
            title="Rating distribution in analysis sheet"
            distribution={googlePlay.rating_distribution}
            emptyLabel="No rating distribution is available."
          />
        </section>
      </div>

      <section className="panel ai-analysis-section" aria-labelledby="sentiment-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Sentiment</div>
            <h2 id="sentiment-title">Sentiment distribution</h2>
          </div>
          <span className="tag">Not verified</span>
        </div>
        <DistributionBars
          title="Sentiment"
          distribution={googlePlay.sentiment_distribution}
          emptyLabel="No sentiment distribution is available."
        />
        <p className="panel-note">
          Sentiment is workbook AI output, not human-approved; no verified retention, churn, or causality is implied.
        </p>
      </section>

      <section className="panel ai-analysis-section" aria-labelledby="topic-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Topics</div>
            <h2 id="topic-title">Topic distribution</h2>
          </div>
          <span className="tag">Not verified</span>
        </div>
        <DistributionBars
          title="Topic"
          distribution={googlePlay.topic_distribution}
          emptyLabel="No topic distribution is available."
        />
      </section>

      <div className="dashboard-grid two-col ai-analysis-section">
        <section className="panel" aria-labelledby="experience-title">
          <div className="panel-header">
            <div>
              <div className="kicker">AI Analyzer</div>
              <h2 id="experience-title">Experience distribution</h2>
            </div>
            <span className="tag">{formatNumber(analyzer.record_count)} records</span>
          </div>
          <DistributionBars
            title="Experience"
            distribution={analyzer.experience_distribution}
            emptyLabel="No experience distribution is available."
          />
        </section>

        <section className="panel" aria-labelledby="journey-title">
          <div className="panel-header">
            <div>
              <div className="kicker">AI Analyzer</div>
              <h2 id="journey-title">Journey-stage distribution</h2>
            </div>
            <span className="tag">Labels not normalised</span>
          </div>
          <DistributionBars
            title="Journey stage"
            distribution={analyzer.journey_stage_distribution}
            emptyLabel="No journey-stage distribution is available."
          />
        </section>
      </div>

      <section className="panel ai-analysis-section" aria-labelledby="repeat-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Repeat behaviour</div>
            <h2 id="repeat-title">Not verified retention or churn</h2>
          </div>
          <span className="badge warning">Not verified</span>
        </div>
        <DistributionBars
          title="Repeat behaviour"
          distribution={analyzer.repeat_behaviour_distribution}
          emptyLabel="No repeat-behaviour distribution is available."
        />
        <p className="panel-note">
          `No intention to return`, `Not mentioned`, or other labels are workbook fields only. No verified repeat booking,
          retention, churn, LTV, or causal outcome is shown.
        </p>
      </section>

      <div className="dashboard-grid two-col ai-analysis-section">
        <section className="panel" aria-labelledby="relevance-title">
          <div className="panel-header">
            <div>
              <div className="kicker">Relevance screening</div>
              <h2 id="relevance-title">Relevance categories</h2>
            </div>
            <span className="tag">Separate tabs</span>
          </div>
          <h3>Relevance Screening</h3>
          <DistributionBars
            title="Relevance Screening"
            distribution={relevance.relevance_category_distribution}
            emptyLabel="No relevance distribution is available."
          />
          <h3>Relevance Screening - Batch 2</h3>
          <DistributionBars
            title="Relevance Screening - Batch 2"
            distribution={relevanceBatch2.relevance_category_distribution}
            emptyLabel="No relevance distribution is available."
          />
          <p className="panel-note">
            {formatNumber(relevance.record_count)} + {formatNumber(relevanceBatch2.record_count)} rows; separate tabs; not a unique screened total.
          </p>
        </section>

        <section className="panel" aria-labelledby="confidence-title">
          <div className="panel-header">
            <div>
              <div className="kicker">Confidence</div>
              <h2 id="confidence-title">Confidence distributions where available</h2>
            </div>
            <span className="tag">Not approval</span>
          </div>
          <h3>AI Analyzer</h3>
          <DistributionBars
            title="AI Analyzer confidence"
            distribution={analyzer.confidence_distribution}
            emptyLabel="No confidence distribution is available."
          />
          <h3>Relevance Screening</h3>
          <DistributionBars
            title="Relevance Screening confidence"
            distribution={relevance.confidence_distribution}
            emptyLabel="No confidence distribution is available."
          />
          <h3>Relevance Screening - Batch 2</h3>
          <DistributionBars
            title="Relevance Screening - Batch 2 confidence"
            distribution={relevanceBatch2.confidence_distribution}
            emptyLabel="No confidence distribution is available."
          />
          <p className="panel-note">Confidence is model/workbook output, not verified accuracy or human approval.</p>
        </section>
      </div>

      <section className="panel ai-analysis-section" aria-labelledby="insights-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Customer Insights.</div>
            <h2 id="insights-title">Customer insights snapshot</h2>
          </div>
          <span className="tag">{formatNumber(customerInsights.record_count)} records</span>
        </div>
        <div className="dashboard-grid two-col">
          <div>
            <DistributionBars
              title="Service category"
              distribution={customerInsights.service_category_distribution}
              emptyLabel="No service-category distribution is available."
            />
          </div>
          <div>
            <DistributionBars
              title="Journey stage"
              distribution={customerInsights.journey_stage_distribution}
              emptyLabel="No journey-stage distribution is available."
            />
          </div>
        </div>
        <dl className="stat-list">
          <div>
            <dt>Customer problem populated</dt>
            <dd><b>{formatNumber(customerInsights.customer_problem_populated_count)}</b>; problem text withheld</dd>
          </div>
          <div>
            <dt>Evidence-from-comment populated</dt>
            <dd><b>{formatNumber(customerInsights.evidence_from_comment_populated_count)}</b>; raw evidence withheld</dd>
          </div>
          <div>
            <dt>Possible unmet need populated</dt>
            <dd><b>{formatNumber(customerInsights.possible_unmet_need_populated_count)}</b>; unmet-need text withheld</dd>
          </div>
        </dl>
      </section>

      <EvaluationMetrics data={evidenceLog} />

      <section className="panel boundary-panel ai-analysis-section" aria-label="Limitations">
        <div className="panel-header">
          <div>
            <div className="kicker">Limitations</div>
            <h2>What this does not prove</h2>
          </div>
          <Icon name="info" size={20} />
        </div>
        <ul className="check-list warning-list">
          <li><Icon name="alert" size={16} /><span>Google Play AI Analysis is an overlay, not additional reviews; do not double-count.</span></li>
          <li><Icon name="alert" size={16} /><span>Relevance Screening and Relevance Screening - Batch 2 are separate tabs; not a unique screened total.</span></li>
          <li><Icon name="alert" size={16} /><span>AI labels, confidence, topics, journey stages, and Customer Insights are not human-approved production findings.</span></li>
          <li><Icon name="alert" size={16} /><span>No verified retention, churn, repeat booking, causal finding, population estimate, or production accuracy.</span></li>
          <li><Icon name="alert" size={16} /><span>No raw customer comments, feedback IDs, private evidence, source URLs, credentials, or API keys are displayed.</span></li>
          <li><Icon name="alert" size={16} /><span>Exported workflow/configuration status does not prove live n8n execution; no live execution is claimed here.</span></li>
        </ul>
      </section>
    </div>
  )
}

function DistributionBars({
  title,
  distribution,
  emptyLabel,
}: {
  title: string
  distribution: Distribution | undefined
  emptyLabel: string
}) {
  const items = normalizeDistribution(distribution)

  if (items.length === 0) {
    return (
      <div className="distribution-chart empty-distribution" role="status">
        <span className="distribution-title">{title}</span>
        <p>{emptyLabel}</p>
      </div>
    )
  }

  const total = items.reduce((sum, item) => sum + item.count, 0)
  const max = Math.max(...items.map((item) => item.count), 1)
  const ariaLabel = `${title}. ${items.map((item) => `${item.label}: ${formatNumber(item.count)}`).join('; ')}`

  return (
    <div className="distribution-chart" role="img" aria-label={ariaLabel}>
      <div className="distribution-title">{title}</div>
      <div className="distribution-list">
        {items.map((item) => {
          const share = total > 0 ? (item.count / total) * 100 : 0
          return (
            <div className="distribution-row" key={item.label}>
              <div className="distribution-label" title={item.label}>
                {item.label || 'Unknown'}
              </div>
              <div className="distribution-track" aria-hidden="true">
                <div
                  className="distribution-fill"
                  style={{ width: `${Math.max((item.count / max) * 100, 1.5)}%` }}
                />
              </div>
              <div className="distribution-value">
                <b>{formatNumber(item.count)}</b>
                <span>{formatPercent(share, 1)}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function EvaluationMetrics({ data }: { data: AIEvidenceLog }) {
  const records = Array.isArray(data.records) ? data.records : []

  return (
    <section className="panel ai-analysis-section" aria-labelledby="evaluation-title">
      <div className="panel-header">
        <div>
          <div className="kicker">AI evidence log</div>
          <h2 id="evaluation-title">Evaluation metrics and limitations</h2>
        </div>
        <span className="badge warning">Not approved</span>
      </div>

      <dl className="stat-list evaluation-summary">
        <div>
          <dt>Records</dt>
          <dd><b>{formatNumber(data.record_count)}</b></dd>
        </div>
        <div>
          <dt>Metric/result count</dt>
          <dd><b>{formatNumber(data.evaluation_metric_result_count)}</b></dd>
        </div>
        <div>
          <dt>Metric/result pairs</dt>
          <dd><b>{formatNumber(data.metric_result_pairs)}</b></dd>
        </div>
        <div>
          <dt>Causality</dt>
          <dd>Not causal; no retention/churn verification.</dd>
        </div>
      </dl>

      {records.length === 0 ? (
        <EmptyState label="No evaluation metrics are available." />
      ) : (
        <div className="table-wrap evaluation-table-wrap">
          <table className="data-table evaluation-table">
            <caption>Safe evaluation metric summaries from `AI evidence log`; raw comments, IDs, and private evidence withheld.</caption>
            <thead>
              <tr>
                <th scope="col">Evaluation metric</th>
                <th scope="col">Result</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.record_ordinal}>
                  <th scope="row">{record.evaluation_metric ?? 'Not provided'}</th>
                  <td>{record.result ?? 'Not provided'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ul className="check-list pending-list evaluation-limitations">
        <li><Icon name="clock" size={16} /><span>Workbook-local evaluation summary; not production accuracy.</span></li>
        <li><Icon name="clock" size={16} /><span>No verified causal findings, retention, churn, or live execution.</span></li>
        <li><Icon name="clock" size={16} /><span>No raw comments, feedback IDs, private evidence, source URLs, or credentials.</span></li>
      </ul>
    </section>
  )
}

function ProvenanceNotice({
  data,
  sourceLabel,
}: {
  data: ResearchPayload
  sourceLabel: string
}) {
  const approval = data.approval_status ?? 'not_approved'
  const notApproved = data.not_approved ?? data.not_approved_analysis ?? true

  return (
    <article className="provenance-card">
      <div className="source-card-top">
        <strong>{data.dataset_name}</strong>
        <span className="badge warning">{notApproved ? 'Not approved' : approval}</span>
      </div>
      <p>{sourceLabel}</p>
      <dl className="stat-list">
        <div>
          <dt>Records</dt>
          <dd><b>{formatNumber(data.record_count)}</b></dd>
        </div>
        <div>
          <dt>Schema</dt>
          <dd>{data.schema_version}</dd>
        </div>
        <div>
          <dt>Generated</dt>
          <dd>{formatTimestamp(data.generated_at)} UTC</dd>
        </div>
        <div>
          <dt>Approval</dt>
          <dd>{approval}</dd>
        </div>
        <div>
          <dt>Live execution</dt>
          <dd>Not verified</dd>
        </div>
      </dl>
      <p className="muted-small">
        Raw comments, feedback IDs, private evidence, source URLs, and credentials withheld.
      </p>
    </article>
  )
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="state-panel" role="status">
      <span className="loading-pulse" aria-hidden="true" />
      <h2>{label}</h2>
      <p>Reading generated privacy-safe JSON.</p>
    </div>
  )
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="state-panel error" role="alert">
      <Icon name="alert" size={24} />
      <h2>Analysis data could not load</h2>
      <p>{message}</p>
      <p className="muted-small">No findings are shown when required privacy-safe data is unavailable.</p>
    </div>
  )
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="state-panel" role="status">
      <Icon name="info" size={24} />
      <h2>No data available</h2>
      <p>{label}</p>
    </div>
  )
}

function normalizeDistribution(
  distribution: Distribution | undefined,
): Array<{ label: string; count: number }> {
  if (!distribution || typeof distribution !== 'object') return []

  return Object.entries(distribution)
    .map(([label, count]) => ({
      label,
      count: typeof count === 'number' && Number.isFinite(count) && count >= 0 ? count : 0,
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

function safeCount(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function formatCount(value: number | null | undefined): string {
  return value === null || value === undefined ? 'Not available' : formatNumber(value)
}
