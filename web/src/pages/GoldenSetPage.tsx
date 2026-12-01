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
import './GoldenSetPage.css'

interface GoldenRecord {
  record_ordinal: number
  human_label: string | null
  ai_label: string | null
  ai_agreement: string | null
  human_label_present: boolean
  ai_label_present: boolean
  reason_for_label_present: boolean
  original_comment_withheld: boolean
  feedback_id_withheld: boolean
}

interface GoldenSet extends ResearchPayload {
  sheet_name: string
  physical_data_rows: number
  non_empty_records: number
  records: GoldenRecord[]
  human_label_distribution: Distribution
  ai_label_distribution: Distribution
  ai_agreement_distribution: Distribution
  agreement_total: number
  agree_count: number
  disagree_count: number
  agreement_rate: number | null
  original_comment_withheld?: boolean
  reason_for_label_withheld?: boolean
  feedback_id_withheld?: boolean
  not_production_accuracy?: boolean
  not_verified_inter_coder_reliability?: boolean
  not_approved?: boolean
}

export function GoldenSetPage() {
  const goldenState = useResearchDataset<GoldenSet>('/data/golden-set.json')
  const evidenceState = useResearchDataset<AIEvidenceLog>('/data/ai-evidence-log.json')

  const states: ResearchState<unknown>[] = [goldenState, evidenceState]

  if (states.some((state) => state.status === 'loading')) {
    return (
      <div className="dashboard-page golden-set-page">
        <PageHeader
          eyebrow="Human evaluation"
          title="Golden Set"
          description="Privacy-safe workbook-local human/AI agreement summary."
        />
        <LoadingState label="Loading Golden Set and AI evidence log" />
      </div>
    )
  }

  const failed = states.find((state) => state.status === 'error')
  if (failed?.status === 'error') {
    return (
      <div className="dashboard-page golden-set-page">
        <PageHeader
          eyebrow="Human evaluation"
          title="Golden Set"
          description="Privacy-safe workbook-local human/AI agreement summary."
        />
        <ErrorState message={failed.message} />
      </div>
    )
  }

  const golden = goldenState.status === 'ready' ? goldenState.data : null
  const evidenceLog = evidenceState.status === 'ready' ? evidenceState.data : null

  if (!golden || !evidenceLog) {
    return (
      <div className="dashboard-page golden-set-page">
        <PageHeader
          eyebrow="Human evaluation"
          title="Golden Set"
          description="Privacy-safe workbook-local human/AI agreement summary."
        />
        <EmptyState label="No privacy-safe Golden Set or AI evidence log data is available." />
      </div>
    )
  }

  const records = Array.isArray(golden.records) ? golden.records : []
  const agreementPercent =
    typeof golden.agreement_rate === 'number' && Number.isFinite(golden.agreement_rate)
      ? formatPercent(golden.agreement_rate * 100, 1)
      : 'Not available'

  return (
    <div className="dashboard-page golden-set-page">
      <PageHeader
        eyebrow="Human evaluation"
        title="Golden Set"
        description="A small workbook-local human-labelled sample compared with AI labels. No raw comments, feedback IDs, private evidence, source URLs, or credentials are shown."
        meta={
          <>
            <span className="pill">20-record workbook sample</span>
            <span className="pill subtle">Not approved</span>
            <span className="pill subtle">Not production accuracy</span>
          </>
        }
      />

      <StatusBanner tone="info" title="75% observed agreement in a small workbook-local sample">
        <p>
          {formatNumber(golden.agree_count)} agreements and {formatNumber(golden.disagree_count)} disagreements out of{' '}
          {formatNumber(golden.agreement_total)}. This is observed agreement in {formatNumber(golden.record_count)} local
          records, not validated production model accuracy, not population accuracy, and not verified human adjudication.
        </p>
      </StatusBanner>

      <section className="metrics-grid golden-set-metrics" aria-label="Golden Set metrics">
        <MetricCard
          accent
          icon="layers"
          label="Human-labelled records"
          value={formatNumber(golden.record_count)}
          detail={`${formatNumber(golden.non_empty_records)} non-empty workbook-local records; no raw comments.`}
        />
        <MetricCard
          icon="check"
          label="Agreements"
          value={formatNumber(golden.agree_count)}
          detail="`Agree` count; not production accuracy."
        />
        <MetricCard
          icon="alert"
          label="Disagreements"
          value={formatNumber(golden.disagree_count)}
          detail="`Disagree` count; raw reasons withheld."
        />
        <MetricCard
          icon="trend"
          label="Observed agreement"
          value={agreementPercent}
          detail={`${formatNumber(golden.agree_count)} / ${formatNumber(golden.agreement_total)}; small sample; not validated production accuracy.`}
        />
        <MetricCard
          icon="file"
          label="AI evidence log"
          value={formatNumber(evidenceLog.record_count)}
          detail={`${formatNumber(evidenceLog.metric_result_pairs)} metric/result pairs; safe summaries only.`}
        />
      </section>

      <section className="panel provenance-panel">
        <div className="panel-header">
          <div>
            <div className="kicker">Data provenance &amp; approval</div>
            <h2>Golden dataset status</h2>
          </div>
          <Icon name="shield" size={20} />
        </div>
        <dl className="stat-list golden-provenance-grid">
          <div>
            <dt>Source tab</dt>
            <dd>{golden.sheet_name}</dd>
          </div>
          <div>
            <dt>Records</dt>
            <dd><b>{formatNumber(golden.record_count)}</b> actual; {formatNumber(golden.physical_data_rows)} physical rows; {formatNumber(golden.physical_data_rows - golden.non_empty_records)} blank rows not counted</dd>
          </div>
          <div>
            <dt>Approval</dt>
            <dd>{golden.approval_status ?? 'not_approved'}; not verified approved Golden Set</dd>
          </div>
          <div>
            <dt>Schema</dt>
            <dd>{golden.schema_version}</dd>
          </div>
          <div>
            <dt>Generated</dt>
            <dd>{formatTimestamp(golden.generated_at)} UTC</dd>
          </div>
          <div>
            <dt>Production accuracy</dt>
            <dd>Not claimed; no verified inter-coder reliability or adjudication</dd>
          </div>
          <div>
            <dt>Privacy</dt>
            <dd>No raw comments, feedback IDs, reasons, source URLs, or credentials</dd>
          </div>
          <div>
            <dt>Live execution</dt>
            <dd>Not verified; exported configuration is not live execution</dd>
          </div>
        </dl>
      </section>

      <div className="dashboard-grid two-col golden-set-section">
        <section className="panel" aria-labelledby="human-label-title">
          <div className="panel-header">
            <div>
              <div className="kicker">Human labels</div>
              <h2 id="human-label-title">Human-label distribution</h2>
            </div>
            <span className="tag">Safe labels</span>
          </div>
          <DistributionBars
            title="Human label"
            distribution={golden.human_label_distribution}
            emptyLabel="No human-label distribution is available."
          />
        </section>

        <section className="panel" aria-labelledby="ai-label-title">
          <div className="panel-header">
            <div>
              <div className="kicker">AI labels</div>
              <h2 id="ai-label-title">AI-label distribution</h2>
            </div>
            <span className="tag">Not approved</span>
          </div>
          <DistributionBars
            title="AI label"
            distribution={golden.ai_label_distribution}
            emptyLabel="No AI-label distribution is available."
          />
        </section>
      </div>

      <section className="panel golden-set-section" aria-labelledby="agreement-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Agreement</div>
            <h2 id="agreement-title">Human/AI agreement</h2>
          </div>
          <span className="badge success">{agreementPercent} observed</span>
        </div>
        <DistributionBars
          title="AI agreement"
          distribution={golden.ai_agreement_distribution}
          emptyLabel="No agreement distribution is available."
        />
        <p className="panel-note">
          {formatNumber(golden.agree_count)} `Agree` + {formatNumber(golden.disagree_count)} `Disagree` ={' '}
          {formatNumber(golden.agreement_total)}. {agreementPercent} observed agreement in this small workbook-local sample;
          not validated production model accuracy.
        </p>
      </section>

      <section className="panel golden-set-section" aria-labelledby="golden-records-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Privacy-safe records</div>
            <h2 id="golden-records-title">20 human-labelled records</h2>
          </div>
          <span className="tag">No raw comments</span>
        </div>

        {records.length === 0 ? (
          <EmptyState label="No privacy-safe Golden Set records are available." />
        ) : (
          <div className="table-wrap golden-records-table-wrap">
            <table className="data-table golden-records-table">
              <caption>
                {records.length} workbook-local records. Only safe labels and agreement are shown; original comments,
                feedback IDs, label reasons, private evidence, source URLs, and credentials are withheld.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Record</th>
                  <th scope="col">Human label</th>
                  <th scope="col">AI label</th>
                  <th scope="col">Agreement</th>
                  <th scope="col">Reason present</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.record_ordinal}>
                    <th scope="row">{record.record_ordinal}</th>
                    <td>{record.human_label ?? 'Not provided'}</td>
                    <td>{record.ai_label ?? 'Not provided'}</td>
                    <td>{record.ai_agreement ?? 'Not provided'}</td>
                    <td>{yesNo(record.reason_for_label_present)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <EvaluationMetrics data={evidenceLog} />

      <section className="panel boundary-panel golden-set-section" aria-label="Limitations">
        <div className="panel-header">
          <div>
            <div className="kicker">Limitations</div>
            <h2>What Golden Set agreement does not prove</h2>
          </div>
          <Icon name="info" size={20} />
        </div>
        <ul className="check-list warning-list">
          <li><Icon name="alert" size={16} /><span>Small workbook-local sample; not validated production model accuracy.</span></li>
          <li><Icon name="alert" size={16} /><span>Not verified inter-coder reliability, adjudication, population accuracy, or approval.</span></li>
          <li><Icon name="alert" size={16} /><span>No verified retention, churn, causal findings, or live n8n execution.</span></li>
          <li><Icon name="alert" size={16} /><span>No raw customer comments, feedback IDs, private evidence, source URLs, credentials, or API keys.</span></li>
          <li><Icon name="alert" size={16} /><span>AI evidence log is evaluation summary, not proof of causality or production readiness.</span></li>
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
    <section className="panel golden-set-section" aria-labelledby="evidence-log-title">
      <div className="panel-header">
        <div>
          <div className="kicker">AI evidence log</div>
          <h2 id="evidence-log-title">Evaluation metrics and limitations</h2>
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
          <dt>Provenance</dt>
          <dd>{data.schema_version}; generated {formatTimestamp(data.generated_at)} UTC</dd>
        </div>
      </dl>

      {records.length === 0 ? (
        <EmptyState label="No evaluation metrics are available." />
      ) : (
        <div className="table-wrap evaluation-table-wrap">
          <table className="data-table evaluation-table">
            <caption>Safe metric summaries; no raw comments, feedback IDs, private evidence, or source URLs.</caption>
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
        <li><Icon name="clock" size={16} /><span>Workbook-local evaluation; not production accuracy or population estimate.</span></li>
        <li><Icon name="clock" size={16} /><span>No verified retention, churn, causality, approval, or live execution.</span></li>
        <li><Icon name="clock" size={16} /><span>No raw comments, feedback IDs, private evidence, source URLs, or credentials.</span></li>
      </ul>
    </section>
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
      <h2>Golden Set data could not load</h2>
      <p>{message}</p>
      <p className="muted-small">No agreement figure is shown when required privacy-safe data is unavailable.</p>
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

function yesNo(value: boolean): string {
  return value ? 'Yes' : 'No'
}
