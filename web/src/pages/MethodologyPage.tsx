import { useEffect, useState } from 'react'
import { Icon, type IconName } from '../components/Icon'
import { MetricCard } from '../components/MetricCard'
import { PageHeader } from '../components/PageHeader'
import { StatusBanner } from '../components/StatusBanner'
import { useResearchDataset, type ResearchState } from '../data/useResearchData'
import { formatNumber, formatTimestamp } from '../lib/format'
import './MethodologyPage.css'

interface ResearchManifest {
  schema_version: string
  generated_at: string
  workbook_tab_count: number
  workbook_tabs: string[]
  workbook_tab_summary: WorkbookTabSummary[]
  workflow_export_count: number
  generated_files: string[]
  not_approved?: boolean
  not_verified_live_execution?: boolean
  backup_separate?: boolean
  raw_customer_comments_withheld?: boolean
  feedback_ids_withheld?: boolean
  raw_source_urls_withheld?: boolean
  private_evidence_withheld?: boolean
  credentials_withheld?: boolean
}

interface WorkbookTabSummary {
  name: string
  physical_data_rows: number
  non_empty_records: number
  safe_output_file: string
}

interface ResearchSourceRegistry {
  schema_version: string
  generated_at: string
  workbook_tab_count: number
  workbook_tabs: string[]
  workflow_export_count: number
  sources: ResearchSource[]
  not_approved?: boolean
  not_verified_live_execution?: boolean
  backup_separate?: boolean
  raw_customer_comments_withheld?: boolean
  raw_source_urls_withheld?: boolean
  credentials_withheld?: boolean
}

interface ResearchSource {
  name: string
  type: string
  origin: string
  notes: string
  approval_status: string
  raw_data_private: boolean
  website_connected: boolean
}

interface N8nWorkflowsPayload {
  schema_version: string
  generated_at: string
  workflow_count: number
  workflows: N8nWorkflow[]
  live_execution_verified: boolean
  published_status: string
  not_proof_of_live_execution?: boolean
  not_human_approved?: boolean
  not_connected_to_website?: boolean
  raw_customer_comments_withheld?: boolean
  raw_source_urls_withheld?: boolean
  credentials_withheld?: boolean
  private_evidence_withheld?: boolean
}

interface N8nWorkflow {
  workflow_name: string
  node_count: number
  disabled_node_count: number
  active_in_export: boolean
  published_status: string
  live_execution_verified: boolean
  not_proof_of_live_execution?: boolean
  not_human_approved?: boolean
  not_connected_to_website?: boolean
  /** Safe inferred summary; no raw node names/types emitted. */
  purpose: string
  architecture: N8nArchitecture
  known_limitations: string[]
}

interface N8nArchitecture {
  triggers: string
  inputs: string
  processing: string
  outputs: string
}

interface RawFeedback {
  schema_version: string
  generated_at: string
  dataset_name: string
  record_count: number
  non_empty_records: number
  physical_data_rows: number
  source_breakdown: Record<string, number>
  source_breakdown_total: number
  not_approved?: boolean
  not_verified_live_execution?: boolean
  not_causal_finding?: boolean
  not_population_estimate?: boolean
  not_verified_retention_or_churn?: boolean
  raw_customer_comments_withheld?: boolean
  feedback_ids_withheld?: boolean
  raw_source_urls_withheld?: boolean
  private_evidence_withheld?: boolean
}

type PipelineStep = {
  title: string
  description: string
  status: string
}

const researchPipeline: PipelineStep[] = [
  {
    title: 'Source collection',
    description:
      'Google Play sanitised reviews, workbook Raw Feedback, official research extracts, and exported n8n collectors are separated. Not every source is connected to every downstream stage.',
    status: 'Source coverage differs; not every source has passed every stage',
  },
  {
    title: 'Data cleaning and preparation',
    description:
      'Read-only validation, duplicate checks, source separation, blank handling, schema checks, sanitisation, and backup separation. Generated safe JSON excludes raw sensitive fields.',
    status: 'Prepared outputs; not human-approved production data',
  },
  {
    title: 'Relevance screening',
    description:
      'Relevance Screening and Relevance Screening - Batch 2 are separate workbook tabs and separate outputs. Categories and confidence are workbook-local; not necessarily unique records.',
    status: 'Separate tabs; not a unique screened total',
  },
  {
    title: 'AI-assisted analysis',
    description:
      'AI Analyzer, Google Play AI Analysis, structured outputs, Customer Insights, and exported n8n AI-agent configuration. Google Play AI Analysis is an overlay, not additional reviews.',
    status: 'Workbook-local AI output; not production accuracy; not approved',
  },
  {
    title: 'Human evaluation / Golden Set',
    description:
      'Golden dataset has 20 workbook-local human-labelled records in generated JSON. Observed agreement is not verified production model accuracy or approval.',
    status: '20 local records; approval not verified',
  },
  {
    title: 'Opportunity investigation',
    description:
      'Opportunity analysis has 6 workbook-local rows. Themes are unvalidated hypotheses; incomplete fields are not filled; no causal, retention, churn, or market-size claims.',
    status: 'Exploratory; not validated product strategy',
  },
]

export function MethodologyPage() {
  const manifestState = useJsonResource<ResearchManifest>('/data/research-manifest.json')
  const registryState = useJsonResource<ResearchSourceRegistry>('/data/research-source-registry.json')
  const workflowState = useJsonResource<N8nWorkflowsPayload>('/data/n8n-workflows.json')
  const rawFeedbackState = useResearchDataset<RawFeedback>('/data/raw-feedback.json')

  const states: ResearchState<unknown>[] = [
    manifestState,
    registryState,
    workflowState,
    rawFeedbackState,
  ]

  if (states.some((state) => state.status === 'loading')) {
    return (
      <div className="dashboard-page methodology-page">
        <PageHeader
          eyebrow="Research methodology"
          title="How this research was assembled"
          description="Research process, source coverage, workflow architecture, data quality, privacy, and limitations."
        />
        <LoadingState label="Loading generated research methodology data" />
      </div>
    )
  }

  const failed = states.find((state) => state.status === 'error')
  if (failed?.status === 'error') {
    return (
      <div className="dashboard-page methodology-page">
        <PageHeader
          eyebrow="Research methodology"
          title="How this research was assembled"
          description="Research process, source coverage, workflow architecture, data quality, privacy, and limitations."
        />
        <ErrorState message={failed.message} />
      </div>
    )
  }

  const manifest = manifestState.status === 'ready' ? manifestState.data : null
  const registry = registryState.status === 'ready' ? registryState.data : null
  const workflowPayload = workflowState.status === 'ready' ? workflowState.data : null
  const rawFeedback = rawFeedbackState.status === 'ready' ? rawFeedbackState.data : null

  if (!manifest || !registry || !workflowPayload || !rawFeedback) {
    return (
      <div className="dashboard-page methodology-page">
        <PageHeader
          eyebrow="Research methodology"
          title="How this research was assembled"
          description="Research process, source coverage, workflow architecture, data quality, privacy, and limitations."
        />
        <EmptyState label="No generated methodology data is available." />
      </div>
    )
  }

  const sources = Array.isArray(registry.sources) ? registry.sources : []
  const workflows = Array.isArray(workflowPayload.workflows) ? workflowPayload.workflows : []
  const workbookSummary = Array.isArray(manifest.workbook_tab_summary) ? manifest.workbook_tab_summary : []

  if (sources.length === 0 && workflows.length === 0 && workbookSummary.length === 0) {
    return (
      <div className="dashboard-page methodology-page">
        <PageHeader
          eyebrow="Research methodology"
          title="How this research was assembled"
          description="Research process, source coverage, workflow architecture, data quality, privacy, and limitations."
        />
        <EmptyState label="Generated methodology datasets are present but contain no source, tab, or workflow entries." />
      </div>
    )
  }

  const googlePlaySource = findSource(sources, 'Google Play primary corpus')
  const companyResearchSource = findSource(sources, 'Company Research')
  const companyBackupSource = findSource(sources, 'Company Research Backup')
  const googlePlayAIAnalysisSource = findSource(sources, 'Google Play AI Analysis')

  const googlePlayCount = parsePrimaryCount(googlePlaySource?.notes ?? '')
  const youtubeCount = safeCount(rawFeedback.source_breakdown?.YouTube)
  const redditCount = safeCount(rawFeedback.source_breakdown?.Reddit)
  const rawFeedbackCount = safeCount(rawFeedback.record_count || rawFeedback.non_empty_records)
  const companyResearchCount = getManifestCount(workbookSummary, 'Company Research')
  const companyBackupCount = getManifestCount(workbookSummary, 'Company Research Backup')
  const googlePlayAIAnalysisCount = getManifestCount(workbookSummary, 'Google Play AI Analysis')
  const relevanceScreeningCount =
    getManifestCount(workbookSummary, 'Relevance Screening') +
    getManifestCount(workbookSummary, 'Relevance Screening - Batch 2')
  const goldenSetCount = getManifestCount(workbookSummary, 'Golden dataset')
  const opportunityCount = getManifestCount(workbookSummary, 'Opportunity analysis')

  return (
    <div className="dashboard-page methodology-page">
      <PageHeader
        eyebrow="Research methodology"
        title="How this research was assembled"
        description="Clear professional account of the research process, source coverage, workflow architecture, data quality, privacy, and limitations. No live execution, production accuracy, human approval, retention, churn, causality, or market-size claims."
        meta={
          <>
            <span className="pill">Generated privacy-safe data</span>
            <span className="pill subtle">Not approved</span>
            <span className="pill subtle">Not proof of live execution</span>
          </>
        }
      />

      <StatusBanner tone="info" title="Methodology is based on generated local evidence, not verified live production">
        <p>
          Source records, workbook rows, physical rows, unique records, overlays, relevance tabs, backup, and exported
          workflow configuration are distinct. Not every source has passed every stage. `not_approved` and
          `not_verified_live_execution` are preserved. No raw feedback, private evidence, IDs, URLs, credentials, or
          webhook identifiers are shown.
        </p>
      </StatusBanner>

      <section className="metrics-grid methodology-metrics" aria-label="Research coverage summary">
        <MetricCard
          accent
          icon="database"
          label="Google Play"
          value={formatCount(googlePlayCount)}
          detail={googlePlaySource?.notes ?? '5,015-record corpus fact not available in registry.'}
        />
        <MetricCard
          icon="chat"
          label="Raw Feedback"
          value={formatNumber(rawFeedbackCount)}
          detail={`YouTube ${formatNumber(youtubeCount)} + Reddit ${formatNumber(redditCount)}; workbook-local; not unique customers.`}
        />
        <MetricCard
          icon="file"
          label="Company Research"
          value={formatNumber(companyResearchCount)}
          detail={companyResearchSource?.notes ?? 'Primary company research count not available.'}
        />
        <MetricCard
          icon="layers"
          label="Backup"
          value={formatNumber(companyBackupCount)}
          detail={companyBackupSource?.notes ?? 'Separate backup; not additive.'}
        />
        <MetricCard
          icon="layers"
          label="n8n workflows"
          value={formatNumber(workflowPayload.workflow_count || workflows.length)}
          detail="Exported configuration; live execution not verified."
        />
      </section>

      <section className="panel methodology-section" id="research-pipeline" aria-labelledby="research-pipeline-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Research process</div>
            <h2 id="research-pipeline-title">Research overview</h2>
          </div>
          <Icon name="book" size={20} />
        </div>
        <p className="section-intro">
          Actual process from generated data and exported workflow structure. Source collection, cleaning, screening,
          AI-assisted analysis, human evaluation, and opportunity investigation are distinct stages. Not every source has
          passed every stage.
        </p>
        <ol className="methodology-pipeline" aria-label="Research process">
          {researchPipeline.map((step, index) => (
            <li className="methodology-step" key={step.title} role="listitem">
              <div className="methodology-step-content">
                <span className="methodology-step-number" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                  <span className="methodology-step-status">{step.status}</span>
                </div>
              </div>
              {index < researchPipeline.length - 1 ? (
                <span className="methodology-arrow" aria-hidden="true">↓</span>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <section className="panel methodology-section" id="research-sources" aria-labelledby="research-sources-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Research sources</div>
            <h2 id="research-sources-title">Source coverage</h2>
          </div>
          <Icon name="database" size={20} />
        </div>
        <p className="section-intro">
          Counts are source records, workbook rows, physical rows, unique records, or separate backups as labelled. They
          are not added together. No overlapping Google Play analysis is counted as additional reviews.
        </p>

        <div className="methodology-metrics methodology-coverage-grid" aria-label="Specific source coverage">
          <MetricCard
            icon="database"
            label="Google Play sanitised reviews"
            value={formatCount(googlePlayCount)}
            detail={googlePlaySource?.notes ?? 'Registry note not available.'}
          />
          <MetricCard
            icon="play"
            label="YouTube"
            value={formatNumber(youtubeCount)}
            detail="Workbook-local raw-feedback records; source breakdown in generated raw-feedback JSON; not unique customers."
          />
          <MetricCard
            icon="chat"
            label="Reddit"
            value={formatNumber(redditCount)}
            detail="Workbook-local raw-feedback records; source breakdown in generated raw-feedback JSON; not unique customers."
          />
          <MetricCard
            icon="file"
            label="Official company research"
            value={formatNumber(companyResearchCount)}
            detail={companyResearchSource?.notes ?? 'Primary records; source notes not available.'}
          />
          <MetricCard
            icon="layers"
            label="Company Research Backup"
            value={formatNumber(companyBackupCount)}
            detail={companyBackupSource?.notes ?? 'Separate backup; not additive.'}
          />
          <MetricCard
            icon="spark"
            label="Google Play AI Analysis"
            value={formatNumber(googlePlayAIAnalysisCount)}
            detail={googlePlayAIAnalysisSource?.notes ?? 'Overlay; not additional reviews.'}
          />
        </div>

        {sources.length === 0 ? (
          <EmptyState label="No source registry entries are available." />
        ) : (
          <div className="source-grid methodology-source-grid">
            {sources.map((source) => (
              <article className="source-card methodology-source-card" key={source.name}>
                <div className="source-card-top">
                  <div className="source-icon">
                    <Icon name={iconForSource(source.name)} size={19} />
                  </div>
                  <SourceStatusBadge source={source} />
                </div>
                <h3>{source.name}</h3>
                <p className="source-method">{source.type}</p>
                <p>{source.notes}</p>
                <p className="muted-small source-origin">Origin: {source.origin}</p>
                <dl className="stat-list">
                  <div><dt>Approval</dt><dd>{source.approval_status}</dd></div>
                  <div><dt>Raw data</dt><dd>{yesNo(source.raw_data_private)} private</dd></div>
                  {source.name === 'Google Play primary corpus' ? (
                    <>
                      <div><dt>Website dataset</dt><dd>Loaded from generated sanitised JSON</dd></div>
                      <div><dt>Live collection workflow</dt><dd>Not verified</dd></div>
                      <div><dt>Automatic website refresh</dt><dd>Not verified</dd></div>
                    </>
                  ) : (
                    <div><dt>Website dataset</dt><dd>{source.website_connected ? 'Loaded from generated sanitised JSON' : 'Not connected to website'}</dd></div>
                  )}
                  <div><dt>Live execution</dt><dd>Not verified</dd></div>
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel methodology-section" id="workbook-tabs" aria-labelledby="workbook-tabs-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Generated manifest</div>
            <h2 id="workbook-tabs-title">Workbook tabs and generated coverage</h2>
          </div>
          <span className="tag">{formatNumber(manifest.workbook_tab_count)} tabs</span>
        </div>
        <p className="section-intro">
          Source workbook: private source workbook; not published. Schema `{manifest.schema_version}`. Generated locally; internal script path not exposed.
          `physical_data_rows` are not always `non_empty_records`; blank rows are not counted as records.
        </p>

        {workbookSummary.length === 0 ? (
          <EmptyState label="No workbook tab summary is available." />
        ) : (
          <div className="table-wrap">
            <table className="data-table methodology-workbook-table">
              <caption>Workbook-local tab coverage; safe output file names only.</caption>
              <thead>
                <tr>
                  <th scope="col">Tab</th>
                  <th scope="col">Non-empty records</th>
                  <th scope="col">Physical data rows</th>
                  <th scope="col">Blank rows not counted</th>
                  <th scope="col">Safe output</th>
                </tr>
              </thead>
              <tbody>
                {workbookSummary.map((tab) => (
                  <tr key={tab.name}>
                    <th scope="row">{tab.name}</th>
                    <td>{formatNumber(safeCount(tab.non_empty_records))}</td>
                    <td>{formatNumber(safeCount(tab.physical_data_rows))}</td>
                    <td>{formatNumber(Math.max(safeCount(tab.physical_data_rows) - safeCount(tab.non_empty_records), 0))}</td>
                    <td><code>{tab.safe_output_file}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel methodology-section methodology-n8n" id="n8n-workflows" aria-labelledby="n8n-workflows-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Five exported workflows</div>
            <h2 id="n8n-workflows-title">n8n workflow architecture</h2>
          </div>
          <Icon name="layers" size={20} />
        </div>
        <p className="section-intro">
          All five exported workflows are shown from `n8n-workflows.json`. Intended purpose and architecture are inferred
          summaries only; node-level names/types, type versions, export filenames, per-workflow schema versions, and
          disabled-node names are not published. No parameters, credentials, private URLs, webhook identifiers, source
          URLs, private paths, or raw feedback are shown. `published_status=not_verified`,
          `live_execution_verified=false`, `not_proof_of_live_execution`, `not_connected_to_website`, and
          `not_human_approved` are preserved. <b>Exported workflow configuration does not prove live execution,
          scheduling, outputs, approval, automation, or website connection; `active_in_export=true` is not proof of
          current activation.</b> No production automation or live refresh is claimed.
        </p>

        {workflows.length === 0 ? (
          <EmptyState label="No exported n8n workflows are available." />
        ) : (
          <div className="methodology-workflow-grid">
            {workflows.map((workflow) => (
              <WorkflowCard key={workflow.workflow_name} workflow={workflow} />
            ))}
          </div>
        )}
      </section>

      <section className="panel methodology-section" id="data-quality" aria-labelledby="data-quality-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Data quality and privacy</div>
            <h2 id="data-quality-title">What is safe and what is not proven</h2>
          </div>
          <Icon name="shield" size={20} />
        </div>
        <div className="dashboard-grid two-col">
          <div>
            <h3>Record-type distinctions</h3>
            <ul className="check-list">
              <li><Icon name="check" size={16} /><span><b>{formatNumber(googlePlayCount ?? 0)}</b> Google Play sanitised reviews; `website_connected` source is separate.</span></li>
              <li><Icon name="check" size={16} /><span>Google Play AI Analysis <b>{formatNumber(googlePlayAIAnalysisCount)}</b> workbook rows are an overlay, not additional Google Play reviews.</span></li>
              <li><Icon name="check" size={16} /><span>Relevance Screening <b>{formatNumber(getManifestCount(workbookSummary, 'Relevance Screening'))}</b> + Relevance Screening - Batch 2 <b>{formatNumber(getManifestCount(workbookSummary, 'Relevance Screening - Batch 2'))}</b>; separate tabs; not necessarily unique records; total <b>{formatNumber(relevanceScreeningCount)}</b> workbook rows.</span></li>
              <li><Icon name="check" size={16} /><span>Golden dataset <b>{formatNumber(goldenSetCount)}</b> local records; human/AI labels; not production accuracy; approval not verified.</span></li>
              <li><Icon name="check" size={16} /><span>Opportunity analysis <b>{formatNumber(opportunityCount)}</b> local rows; not six validated opportunities.</span></li>
              <li><Icon name="check" size={16} /><span>Company Research <b>{formatNumber(companyResearchCount)}</b> primary records; Company Research Backup <b>{formatNumber(companyBackupCount)}</b> separate; backup not additive.</span></li>
            </ul>
          </div>
          <div>
            <h3>Privacy and public allowlist</h3>
            <ul className="check-list warning-list">
              <li><Icon name="alert" size={16} /><span>No real customer feedback or review text is published; Feedback Explorer uses <b>40 clearly labelled synthetic demonstration records</b> (`source=synthetic_demo`, `privacy.synthetic=true`), not genuine Google Play reviews; real 5,015-corpus stays private; aggregates remain real.</span></li>
              <li><Icon name="alert" size={16} /><span>Private evidence, `Evidence`, original comments, customer problems, unmet needs, and impact text are not shown on this page.</span></li>
              <li><Icon name="alert" size={16} /><span>No real feedback IDs, real review IDs, customer IDs, or source IDs are published; only synthetic `demo-*` IDs on Feedback Explorer; safe presence counts only.</span></li>
              <li><Icon name="alert" size={16} /><span>Source URLs, private URLs, webhook identifiers, sheet identifiers, credentials, API keys, tokens, and authentication details are withheld.</span></li>
              <li><Icon name="alert" size={16} /><span>Approval/provenance notices remain visible; not_approved / approval_status=not_approved is not removed.</span></li>
              <li><Icon name="alert" size={16} /><span>Raw private artifacts remain outside `web/public/data`; generated public JSON uses safe aggregates and safe labels.</span></li>
            </ul>
          </div>
        </div>
      </section>

      <section className="panel boundary-panel methodology-section" id="methodology-limitations" aria-labelledby="methodology-limitations-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Methodology limitations</div>
            <h2 id="methodology-limitations-title">What is not yet verified</h2>
          </div>
          <Icon name="clock" size={20} />
        </div>
        <div className="dashboard-grid two-col">
          <div>
            <h3>Not verified</h3>
            <ul className="check-list warning-list">
              <li><Icon name="alert" size={16} /><span>Live workflow execution; exported `active_in_export` is not current activation or execution proof.</span></li>
              <li><Icon name="alert" size={16} /><span>Published status; `published_status=not_verified`; no `published` field is invented.</span></li>
              <li><Icon name="alert" size={16} /><span>Production AI accuracy; workbook-local agreement is not validated production model accuracy.</span></li>
              <li><Icon name="alert" size={16} /><span>Human approval; `not_approved` / `approval_status=not_approved`; Golden Set approval not verified.</span></li>
              <li><Icon name="alert" size={16} /><span>Retention, churn, repeat booking, causality, or market-size claims.</span></li>
              <li><Icon name="alert" size={16} /><span>Representativeness of manually collected public feedback; not a random sample of all Urban Company customers.</span></li>
            </ul>
          </div>
          <div>
            <h3>Source and output gaps</h3>
            <ul className="check-list pending-list">
              <li><Icon name="clock" size={16} /><span>Original official documents are not present; source approval and document verification remain.</span></li>
              <li><Icon name="clock" size={16} /><span>Live Google Sheets outputs, sheet ownership, schemas, and refresh status are not verified.</span></li>
              <li><Icon name="clock" size={16} /><span>Disabled nodes and other `known_limitations` from `n8n-workflows.json` remain visible.</span></li>
              <li><Icon name="clock" size={16} /><span>Incomplete workbook fields are not silently filled; missing values remain missing.</span></li>
              <li><Icon name="clock" size={16} /><span>Website connection is limited to generated safe datasets; n8n outputs are not automatically connected.</span></li>
              <li><Icon name="clock" size={16} /><span>No production readiness, deployment, live output, or verified unique-customer total is claimed.</span></li>
            </ul>
          </div>
        </div>
      </section>

      <section className="panel methodology-section" id="provenance" aria-labelledby="provenance-title">
        <div className="panel-header">
          <div>
            <div className="kicker">Provenance</div>
            <h2 id="provenance-title">Generated data provenance</h2>
          </div>
          <Icon name="info" size={20} />
        </div>
        <dl className="stat-list methodology-provenance-grid">
          <div><dt>Manifest schema</dt><dd>{manifest.schema_version}</dd></div>
          <div><dt>Manifest generated</dt><dd>{formatTimestamp(manifest.generated_at)} UTC</dd></div>
          <div><dt>Registry schema</dt><dd>{registry.schema_version}</dd></div>
          <div><dt>Registry generated</dt><dd>{formatTimestamp(registry.generated_at)} UTC</dd></div>
          <div><dt>Workflows schema</dt><dd>{workflowPayload.schema_version}</dd></div>
          <div><dt>Workflows generated</dt><dd>{formatTimestamp(workflowPayload.generated_at)} UTC</dd></div>
          <div><dt>Raw feedback schema</dt><dd>{rawFeedback.schema_version}</dd></div>
          <div><dt>Raw feedback generated</dt><dd>{formatTimestamp(rawFeedback.generated_at)} UTC</dd></div>
          <div><dt>Source workbook</dt><dd>private source workbook; not published</dd></div>
          <div><dt>Workbook tabs</dt><dd>{formatNumber(manifest.workbook_tab_count)}</dd></div>
          <div><dt>Workflow exports</dt><dd>{formatNumber(workflowPayload.workflow_count || workflows.length)}</dd></div>
          <div><dt>Approval</dt><dd>not_approved / not_verified</dd></div>
          <div><dt>Live execution</dt><dd>Not verified</dd></div>
          <div><dt>Backup separate</dt><dd>{yesNo(manifest.backup_separate ?? registry.backup_separate ?? true)}</dd></div>
        </dl>
      </section>
    </div>
  )
}

function WorkflowCard({ workflow }: { workflow: N8nWorkflow }) {
  const limitations = Array.isArray(workflow.known_limitations) ? workflow.known_limitations : []
  const architecture = workflow.architecture ?? {
    triggers: 'No trigger listed',
    inputs: 'No input node type inferred',
    processing: 'No processing node inferred',
    outputs: 'No final output verified',
  }
  const disabledNodeCount = typeof workflow.disabled_node_count === 'number' ? workflow.disabled_node_count : 0

  return (
    <article className="methodology-workflow-card">
      <div className="methodology-workflow-header">
        <h3>{workflow.workflow_name}</h3>
        <span className="methodology-workflow-file">exported workflow · configuration only</span>
      </div>

      <p className="methodology-workflow-purpose">
        {workflow.purpose ?? 'Intended purpose inferred only from exported structure; not verified live behaviour.'}
      </p>

      <dl className="methodology-facts">
        <div><dt>Node count</dt><dd><b>{formatNumber(workflow.node_count)}</b></dd></div>
        <div><dt>Disabled nodes</dt><dd>{formatNumber(disabledNodeCount)}; node-level names/types not published</dd></div>
        <div><dt>Active flag in export</dt><dd>{workflow.active_in_export ? 'true in export' : 'false in export'}; not proof of live activation</dd></div>
        <div><dt>Published status</dt><dd>{workflow.published_status || 'not_verified'}</dd></div>
        <div><dt>Live execution verification</dt><dd>{yesNo(workflow.live_execution_verified)}; `not_proof_of_live_execution`</dd></div>
        <div><dt>Website connection</dt><dd>Not connected; `not_connected_to_website`</dd></div>
        <div><dt>Human approval</dt><dd>Not human-approved; `not_human_approved`</dd></div>
        <div><dt>Not live</dt><dd>Exported configuration does not prove live execution, scheduling, outputs, approval, or website connection.</dd></div>
      </dl>

      <div className="methodology-architecture" aria-label={`${workflow.workflow_name} architecture`}>
        <h4>Architecture (inferred summary; no raw node names/types or export filenames published)</h4>
        <ul className="check-list compact-list">
          <li><Icon name="check" size={14} /><span><b>Triggers:</b> {architecture.triggers}</span></li>
          <li><Icon name="check" size={14} /><span><b>Inputs:</b> {architecture.inputs}</span></li>
          <li><Icon name="check" size={14} /><span><b>Processing:</b> {architecture.processing}</span></li>
          <li><Icon name="check" size={14} /><span><b>Outputs:</b> {architecture.outputs}</span></li>
        </ul>
      </div>

      {limitations.length > 0 ? (
        <ul className="check-list warning-list methodology-limitations-list">
          {limitations.map((limitation) => (
            <li key={limitation}><Icon name="alert" size={14} /><span>{limitation}</span></li>
          ))}
        </ul>
      ) : null}
    </article>
  )
}

function SourceStatusBadge({ source }: { source: ResearchSource }) {
  const notApproved = source.approval_status === 'not_approved'
  return (
    <span className={`badge ${notApproved ? 'warning' : 'success'}`}>
      {notApproved ? 'Not approved' : source.approval_status || 'Status not provided'}
    </span>
  )
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="state-panel" role="status">
      <span className="loading-pulse" aria-hidden="true" />
      <h2>{label}</h2>
      <p>Reading generated privacy-safe methodology JSON.</p>
    </div>
  )
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="state-panel error" role="alert">
      <Icon name="alert" size={24} />
      <h2>Methodology data could not load</h2>
      <p>{message}</p>
      <p className="muted-small">No source or workflow facts are shown when required generated data is unavailable.</p>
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

function useJsonResource<T>(url: string): ResearchState<T> {
  const [state, setState] = useState<ResearchState<T>>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()

    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) throw new Error(`Requested data returned HTTP ${response.status}`)
        const json: unknown = await response.json()
        if (!isRecord(json)) throw new Error('Invalid generated JSON: expected an object.')
        if (!cancelled) setState({ status: 'ready', data: json as T })
      } catch (error: unknown) {
        if (cancelled || isAbortError(error)) return
        if (!cancelled) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : 'Could not load generated JSON.',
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

function findSource(sources: ResearchSource[], name: string): ResearchSource | undefined {
  return sources.find((source) => source.name === name)
}

function getManifestCount(tabs: WorkbookTabSummary[], name: string): number {
  return safeCount(tabs.find((tab) => tab.name === name)?.non_empty_records)
}

function parsePrimaryCount(note: string): number | null {
  const match = /Primary\s+([\d,]+)-record/i.exec(note)
  if (!match) return null
  const parsed = Number(match[1].replace(/,/g, ''))
  return Number.isFinite(parsed) ? parsed : null
}

function safeCount(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function formatCount(value: number | null): string {
  return value === null || value === undefined ? 'Not available' : formatNumber(value)
}

function yesNo(value: boolean | null | undefined): string {
  return value ? 'Yes' : 'No'
}

function iconForSource(name: string): IconName {
  const lower = name.toLowerCase()
  if (lower.includes('google play')) return 'database'
  if (lower.includes('youtube')) return 'play'
  if (lower.includes('reddit')) return 'chat'
  if (lower.includes('company research')) return 'file'
  if (lower.includes('n8n')) return 'layers'
  if (lower.includes('golden')) return 'check'
  if (lower.includes('opportunity')) return 'trend'
  if (lower.includes('customer')) return 'chat'
  if (lower.includes('relevance')) return 'filter'
  return 'book'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAbortError(error: unknown): boolean {
  return isRecord(error) && error.name === 'AbortError'
}
