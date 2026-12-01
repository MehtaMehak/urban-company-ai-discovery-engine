import { Icon } from '../components/Icon'
import { MetricCard } from '../components/MetricCard'
import { PageHeader } from '../components/PageHeader'
import { StatusBanner } from '../components/StatusBanner'
import {
  useResearchDataset,
  type Distribution,
  type ResearchPayload,
  type ResearchState,
} from '../data/useResearchData'
import { formatNumber, formatPercent, formatTimestamp } from '../lib/format'
import './InvestigationPage.css'

interface CustomerInsightRecord {
  service_category: string | null
  journey_stage: string | null
  customer_problem_present: boolean
  evidence_from_comment_present: boolean
  possible_unmet_need_present: boolean
  evidence_withheld: boolean
  feedback_id_withheld: boolean
}

interface CustomerInsights extends ResearchPayload {
  sheet_name: string
  records: CustomerInsightRecord[]
  service_category_distribution: Distribution
  journey_stage_distribution: Distribution
  customer_problem_populated_count: number
  evidence_from_comment_populated_count: number
  possible_unmet_need_populated_count: number
  feedback_id_populated_count: number
  not_approved_analysis?: boolean
}

interface OpportunityRecord {
  record_ordinal: number
  opportunity_theme: string | null
  opportunity_theme_present: boolean
  customer_problem_present: boolean
  customer_problem_withheld: boolean
  evidence_present: boolean
  evidence_withheld: boolean
  potential_user_impact_present: boolean
  potential_user_impact_withheld: boolean
  validation_needed_present: boolean
  validation_needed_withheld: boolean
}

interface OpportunityAnalysis extends ResearchPayload {
  sheet_name: string
  actual_record_count: number
  records: OpportunityRecord[]
  opportunity_theme_populated_count: number
  customer_problem_populated_count: number
  evidence_populated_count: number
  potential_user_impact_populated_count: number
  validation_needed_populated_count: number
  note?: string
  not_approved_analysis?: boolean
}

export function InvestigationPage() {
  const customerInsightsState = useResearchDataset<CustomerInsights>(
    '/data/customer-insights.json',
  )
  const opportunityState = useResearchDataset<OpportunityAnalysis>(
    '/data/opportunity-analysis.json',
  )

  const states: ResearchState<unknown>[] = [customerInsightsState, opportunityState]

  if (states.some((state) => state.status === 'loading')) {
    return (
      <div className="dashboard-page investigation-page">
        <PageHeader
          eyebrow="Opportunity investigation"
          title="Opportunity Investigation"
          description="Exploratory research, not validated product strategy."
        />
        <LoadingState label="Loading privacy-safe opportunity investigation data" />
      </div>
    )
  }

  const failed = states.find((state) => state.status === 'error')
  if (failed?.status === 'error') {
    return (
      <div className="dashboard-page investigation-page">
        <PageHeader
          eyebrow="Opportunity investigation"
          title="Opportunity Investigation"
          description="Exploratory research, not validated product strategy."
        />
        <ErrorState message={failed.message} />
      </div>
    )
  }

  const customerInsights =
    customerInsightsState.status === 'ready' ? customerInsightsState.data : null
  const opportunity =
    opportunityState.status === 'ready' ? opportunityState.data : null

  if (!customerInsights || !opportunity) {
    return (
      <div className="dashboard-page investigation-page">
        <PageHeader
          eyebrow="Opportunity investigation"
          title="Opportunity Investigation"
          description="Exploratory research, not validated product strategy."
        />
        <EmptyState label="No privacy-safe Customer Insights or Opportunity analysis data is available." />
      </div>
    )
  }

  const insightRecords = Array.isArray(customerInsights.records) ? customerInsights.records : []
  const opportunityRecords = Array.isArray(opportunity.records) ? opportunity.records : []
  const opportunityTotal = safeCount(opportunity.record_count || opportunity.actual_record_count)

  if (customerInsights.record_count === 0 && opportunity.record_count === 0) {
    return (
      <div className="dashboard-page investigation-page">
        <PageHeader
          eyebrow="Opportunity investigation"
          title="Opportunity Investigation"
          description="Exploratory research, not validated product strategy."
        />
        <EmptyState label="Both source datasets are present but contain no records." />
      </div>
    )
  }

  return (
    <div className="dashboard-page investigation-page">
      <PageHeader
        eyebrow="Opportunity investigation"
        title="Opportunity Investigation"
        description="Explore privacy-safe workbook-local customer-insight categories and unvalidated opportunity hypotheses. This is exploratory research, not validated product strategy."
        meta={
          <>
            <span className="pill">Workbook-local research</span>
            <span className="pill subtle">Not approved</span>
            <span className="pill subtle">Not production ready</span>
          </>
        }
      />

      <StatusBanner tone="info" title="Exploratory research, not validated product strategy">
        <p>
          Customer Insights contains {formatNumber(customerInsights.record_count)} workbook-local records.
          Opportunity analysis contains {formatNumber(opportunityTotal)} workbook-local rows. These are not six validated
          opportunities, not verified customer demand, not causal findings, not population estimates, and not human-approved
          production recommendations.
        </p>
      </StatusBanner>

      <section className="metrics-grid investigation-metrics" aria-label="Opportunity investigation coverage">
        <MetricCard
          accent
          icon="chat"
          label="Customer Insights"
          value={formatNumber(customerInsights.record_count)}
          detail="Workbook-local records; not unique customers; no raw comments."
        />
        <MetricCard
          icon="layers"
          label="Opportunity rows"
          value={formatNumber(opportunityTotal)}
          detail="Workbook-local rows; not six validated opportunities."
        />
        <MetricCard
          icon="info"
          label="Customer problem populated"
          value={formatNumber(customerInsights.customer_problem_populated_count)}
          detail={`${formatNumber(customerInsights.record_count)} Customer Insights records; problem text withheld.`}
        />
        <MetricCard
          icon="shield"
          label="Opportunity theme populated"
          value={formatNumber(opportunity.opportunity_theme_populated_count)}
          detail={`${formatNumber(opportunityTotal)} rows; unvalidated hypothesis/label.`}
        />
        <MetricCard
          icon="filter"
          label="Validation-needed populated"
          value={formatNumber(opportunity.validation_needed_populated_count)}
          detail={`${formatNumber(opportunityTotal)} rows; validation text withheld; no validation status.`}
        />
      </section>

      <section className="panel investigation-section" aria-labelledby="observed-vs-unvalidated-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Distinction</div>
            <h2 id="observed-vs-unvalidated-title">Observed categories vs. unvalidated hypotheses</h2>
          </div>
          <Icon name="info" size={20} />
        </div>
        <div className="distinction-grid">
          <article className="distinction-card observed">
            <span className="badge success">Observed workbook category</span>
            <h3>Observed customer-insight categories</h3>
            <p>
              Service-category and journey-stage values are safe aggregate labels from `Customer Insights.`. They describe
              workbook-local records, not verified unique customers, not causal effects, and not production prevalence.
            </p>
          </article>
          <article className="distinction-card unvalidated">
            <span className="badge warning">Unvalidated hypothesis</span>
            <h3>Opportunity analysis rows</h3>
            <p>
              `opportunity_theme` values are workbook-local opportunity labels or research-limitation notes. They are not
              validated strategy, not approved priorities, not evidence links, and not verified repeat-booking, retention,
              churn, or market-size claims.
            </p>
          </article>
        </div>
      </section>

      <section className="panel investigation-section" aria-labelledby="customer-insights-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Customer Insights.</div>
            <h2 id="customer-insights-title">Customer Insights coverage</h2>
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

        <dl className="stat-list insight-completeness">
          <div>
            <dt>Customer problem populated</dt>
            <dd><b>{formatNumber(customerInsights.customer_problem_populated_count)}</b> of {formatNumber(customerInsights.record_count)}; problem text not in generated public JSON</dd>
          </div>
          <div>
            <dt>Evidence-from-comment populated</dt>
            <dd><b>{formatNumber(customerInsights.evidence_from_comment_populated_count)}</b> of {formatNumber(customerInsights.record_count)}; raw evidence withheld</dd>
          </div>
          <div>
            <dt>Possible unmet need populated</dt>
            <dd><b>{formatNumber(customerInsights.possible_unmet_need_populated_count)}</b> of {formatNumber(customerInsights.record_count)}; unmet-need text withheld</dd>
          </div>
          <div>
            <dt>Feedback IDs populated in source</dt>
            <dd><b>{formatNumber(customerInsights.feedback_id_populated_count)}</b>; IDs withheld from generated public JSON</dd>
          </div>
        </dl>

        <p className="panel-note">
          Safe aggregate distributions only. Service-category and journey-stage labels are workbook text, not raw customer
          comments. No feedback IDs, evidence text, source URLs, or personal information are shown.
        </p>

        <SafeInsightCoverage records={insightRecords} />
      </section>

      <section className="panel investigation-section" aria-labelledby="opportunity-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Opportunity analysis</div>
            <h2 id="opportunity-title">Opportunity Analysis coverage</h2>
          </div>
          <span className="badge warning">Not approved</span>
        </div>

        <dl className="stat-list opportunity-completeness">
          <div>
            <dt>Records</dt>
            <dd><b>{formatNumber(opportunityTotal)}</b> workbook-local rows; not six validated opportunities</dd>
          </div>
          <div>
            <dt>Opportunity theme populated</dt>
            <dd><b>{formatNumber(opportunity.opportunity_theme_populated_count)}</b> of {formatNumber(opportunityTotal)}</dd>
          </div>
          <div>
            <dt>Customer problem populated</dt>
            <dd><b>{formatNumber(opportunity.customer_problem_populated_count)}</b> of {formatNumber(opportunityTotal)}; text withheld</dd>
          </div>
          <div>
            <dt>Evidence populated</dt>
            <dd><b>{formatNumber(opportunity.evidence_populated_count)}</b> of {formatNumber(opportunityTotal)}; evidence withheld</dd>
          </div>
          <div>
            <dt>Potential user impact populated</dt>
            <dd><b>{formatNumber(opportunity.potential_user_impact_populated_count)}</b> of {formatNumber(opportunityTotal)}; text withheld</dd>
          </div>
          <div>
            <dt>Validation-needed populated</dt>
            <dd><b>{formatNumber(opportunity.validation_needed_populated_count)}</b> of {formatNumber(opportunityTotal)}; text withheld; no validation status</dd>
          </div>
        </dl>

        {opportunity.note ? <p className="panel-note">{opportunity.note}</p> : null}
      </section>

      <section className="panel investigation-section" aria-labelledby="hypotheses-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Unvalidated hypotheses</div>
            <h2 id="hypotheses-title">Individual opportunity summaries</h2>
          </div>
          <span className="tag">Safe labels only</span>
        </div>

        {opportunityRecords.length === 0 ? (
          <EmptyState label="No privacy-safe opportunity records are available." />
        ) : (
          <OpportunityRecords records={opportunityRecords} />
        )}

        <p className="panel-note">
          Only `opportunity_theme`, `record_ordinal`, presence booleans, and withheld flags are displayed. `customer_problem`,
          `evidence`, `potential_user_impact`, and `validation_needed` text are not in generated public JSON and are not shown.
          These {formatNumber(opportunityRecords.length)} rows are not validated opportunities.
        </p>
      </section>

      <OpportunityCompleteness data={opportunity} />

      <section className="panel boundary-panel investigation-section" aria-labelledby="research-limitations-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Research limitations / next validation</div>
            <h2 id="research-limitations-title">What needs further evidence and human review</h2>
          </div>
          <Icon name="clock" size={20} />
        </div>
        <div className="dashboard-grid two-col">
          <div>
            <h3>Current limitations</h3>
            <ul className="check-list warning-list">
              <li><Icon name="alert" size={16} /><span>Workbook-local records are not unique customers, not population estimates, and not verified production findings.</span></li>
              <li><Icon name="alert" size={16} /><span>Not approved analysis; `not_approved_analysis` / `approval_status=not_approved`; no human approval or production readiness is claimed.</span></li>
              <li><Icon name="alert" size={16} /><span>No verified retention, churn, repeat booking, causal finding, market size, verified customer demand, or live n8n execution.</span></li>
              <li><Icon name="alert" size={16} /><span>Incomplete fields remain incomplete; no missing values are silently filled; no raw evidence is shown.</span></li>
              <li><Icon name="alert" size={16} /><span>No verified four-theme approval; six Opportunity analysis rows are not six validated opportunities.</span></li>
            </ul>
          </div>
          <div>
            <h3>Next validation</h3>
            <ul className="check-list pending-list">
              <li><Icon name="clock" size={16} /><span>Human review of workbook labels, service categories, journey stages, opportunity themes, and missing fields.</span></li>
              <li><Icon name="clock" size={16} /><span>Validate customer problems, evidence, counter-evidence, potential impact, and validation-needed items in private source material.</span></li>
              <li><Icon name="clock" size={16} /><span>Test unvalidated hypotheses with customer research; separate observed evidence from hypothesis.</span></li>
              <li><Icon name="clock" size={16} /><span>Verify retention, churn, repeat booking, causality, market size only with appropriate independent evidence.</span></li>
              <li><Icon name="clock" size={16} /><span>Apply privacy review before showing any raw evidence or production recommendations.</span></li>
            </ul>
          </div>
        </div>
      </section>

      <ProvenanceNotice customerInsights={customerInsights} opportunity={opportunity} />
    </div>
  )
}

function SafeInsightCoverage({ records }: { records: CustomerInsightRecord[] }) {
  if (records.length === 0) return <EmptyState label="No safe Customer Insights records are available." />

  const serviceCategoryCount = records.filter((record) => nonEmpty(record.service_category)).length
  const journeyStageCount = records.filter((record) => nonEmpty(record.journey_stage)).length
  const customerProblemPresent = records.filter((record) => record.customer_problem_present).length
  const evidencePresent = records.filter((record) => record.evidence_from_comment_present).length
  const unmetNeedPresent = records.filter((record) => record.possible_unmet_need_present).length

  return (
    <dl className="stat-list safe-coverage-grid">
      <div>
        <dt>Safe records loaded</dt>
        <dd><b>{formatNumber(records.length)}</b></dd>
      </div>
      <div>
        <dt>Service category present</dt>
        <dd><b>{formatNumber(serviceCategoryCount)}</b> of {formatNumber(records.length)}</dd>
      </div>
      <div>
        <dt>Journey stage present</dt>
        <dd><b>{formatNumber(journeyStageCount)}</b> of {formatNumber(records.length)}</dd>
      </div>
      <div>
        <dt>Customer problem present</dt>
        <dd><b>{formatNumber(customerProblemPresent)}</b>; text not shown</dd>
      </div>
      <div>
        <dt>Evidence present</dt>
        <dd><b>{formatNumber(evidencePresent)}</b>; raw evidence not shown</dd>
      </div>
      <div>
        <dt>Unmet need present</dt>
        <dd><b>{formatNumber(unmetNeedPresent)}</b>; text not shown</dd>
      </div>
    </dl>
  )
}

function OpportunityRecords({ records }: { records: OpportunityRecord[] }) {
  return (
    <div className="table-wrap opportunity-table-wrap">
      <table className="data-table opportunity-table">
        <caption>
          {records.length} workbook-local rows; only safe `opportunity_theme` label and presence booleans are shown.
        </caption>
        <thead>
          <tr>
            <th scope="col">Record</th>
            <th scope="col">Opportunity theme / label</th>
            <th scope="col">Customer problem</th>
            <th scope="col">Evidence</th>
            <th scope="col">Impact</th>
            <th scope="col">Validation</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={record.record_ordinal}>
              <th scope="row">{record.record_ordinal}</th>
              <td>
                <span className="opportunity-theme">{record.opportunity_theme ?? 'Not provided'}</span>
                <span className="badge warning">Unvalidated hypothesis</span>
              </td>
              <td>{yesNo(record.customer_problem_present)}; text withheld</td>
              <td>{yesNo(record.evidence_present)}; evidence withheld</td>
              <td>{yesNo(record.potential_user_impact_present)}; text withheld</td>
              <td>{yesNo(record.validation_needed_present)}; text withheld; no validation status</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function OpportunityCompleteness({ data }: { data: OpportunityAnalysis }) {
  const total = safeCount(data.record_count || data.actual_record_count)
  const rows = [
    { label: 'Opportunity Theme', present: data.opportunity_theme_populated_count, note: 'safe label shown' },
    { label: 'Customer Problem', present: data.customer_problem_populated_count, note: 'text withheld; missing not filled' },
    { label: 'Evidence', present: data.evidence_populated_count, note: 'evidence withheld; missing not filled' },
    { label: 'Potential User Impact', present: data.potential_user_impact_populated_count, note: 'text withheld; missing not filled' },
    { label: 'Validation Needed', present: data.validation_needed_populated_count, note: 'text withheld; no validation status' },
  ]

  return (
    <section className="panel investigation-section" aria-labelledby="completeness-title">
      <div className="panel-header">
        <div>
          <div className="kicker">Data quality</div>
          <h2 id="completeness-title">Missing or incomplete fields</h2>
        </div>
        <span className="tag">No silent filling</span>
      </div>
      <div className="table-wrap">
        <table className="data-table completeness-table">
          <caption>Presence counts from generated JSON; not a claim that source evidence is verified.</caption>
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">Populated</th>
              <th scope="col">Total rows</th>
              <th scope="col">Missing in generated safe output</th>
              <th scope="col">Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td>{formatNumber(safeCount(row.present))}</td>
                <td>{formatNumber(total)}</td>
                <td>{formatNumber(Math.max(total - safeCount(row.present), 0))}</td>
                <td>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="panel-note">
        `customer_problem_withheld`, `evidence_withheld`, `potential_user_impact_withheld`, and `validation_needed_withheld`
        indicate privacy withholding; `*_present` indicates source presence. Neither is proof of validation.
      </p>
    </section>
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

function ProvenanceNotice({
  customerInsights,
  opportunity,
}: {
  customerInsights: CustomerInsights
  opportunity: OpportunityAnalysis
}) {
  return (
    <section className="panel investigation-section provenance-panel" aria-labelledby="provenance-title">
      <div className="panel-header">
        <div>
          <div className="kicker">Provenance, approval &amp; data quality</div>
          <h2 id="provenance-title">Source status</h2>
        </div>
        <Icon name="shield" size={20} />
      </div>
      <div className="provenance-grid">
        <ProvenanceCard data={customerInsights} sourceLabel={customerInsights.sheet_name} />
        <ProvenanceCard data={opportunity} sourceLabel={opportunity.sheet_name} />
      </div>
    </section>
  )
}

function ProvenanceCard({ data, sourceLabel }: { data: ResearchPayload; sourceLabel: string }) {
  const approval = data.approval_status ?? 'not_approved'
  const notApproved = data.not_approved_analysis ?? true

  return (
    <article className="provenance-card">
      <div className="source-card-top">
        <strong>{data.dataset_name}</strong>
        <span className="badge warning">{notApproved ? 'Not approved' : approval}</span>
      </div>
      <p>{sourceLabel}</p>
      <dl className="stat-list">
        <div><dt>Records</dt><dd><b>{formatNumber(data.record_count)}</b></dd></div>
        <div><dt>Schema</dt><dd>{data.schema_version}</dd></div>
        <div><dt>Generated</dt><dd>{formatTimestamp(data.generated_at)} UTC</dd></div>
        <div><dt>Approval</dt><dd>{approval}</dd></div>
        <div><dt>Not approved analysis</dt><dd>{yesNo(notApproved)}</dd></div>
        <div><dt>Causal finding</dt><dd>Not verified / not claimed</dd></div>
        <div><dt>Population estimate</dt><dd>Not claimed</dd></div>
        <div><dt>Retention / churn</dt><dd>Not verified</dd></div>
        <div><dt>Live execution</dt><dd>Not verified</dd></div>
        <div><dt>Privacy</dt><dd>Raw comments, feedback IDs, evidence, source URLs, credentials withheld</dd></div>
      </dl>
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
      <h2>Opportunity investigation data could not load</h2>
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

function nonEmpty(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim() !== ''
}

function yesNo(value: boolean): string {
  return value ? 'Yes' : 'No'
}
