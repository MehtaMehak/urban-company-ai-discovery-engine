import { Icon } from './Icon'
import { PageHeader } from './PageHeader'
import { StatusBanner } from './StatusBanner'

interface PlannedSection {
  title: string
  description: string
}

interface ComingSoonProps {
  eyebrow: string
  title: string
  description: string
  statusTone: 'progress' | 'pending' | 'info'
  statusTitle: string
  statusCopy: string
  planned: PlannedSection[]
  ready: string[]
  needed: string[]
}

export function ComingSoon({
  eyebrow,
  title,
  description,
  statusTone,
  statusTitle,
  statusCopy,
  planned,
  ready,
  needed,
}: ComingSoonProps) {
  return (
    <>
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
        meta={
          <>
            <span className="pill">Step 2</span>
            <span className="pill subtle">Not yet populated</span>
          </>
        }
      />

      <StatusBanner tone={statusTone} title={statusTitle}>
        <p>{statusCopy}</p>
      </StatusBanner>

      <section className="panel">
        <div className="panel-header">
          <div>
            <div className="kicker">Planned experience</div>
            <h2>What this page will contain</h2>
          </div>
          <Icon name="layers" size={20} />
        </div>
        <div className="planned-grid">
          {planned.map((item, index) => (
            <article className="planned-card" key={item.title}>
              <span className="planned-index">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <div className="dashboard-grid two-col">
        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="kicker">Ready now</div>
              <h2>Foundation in place</h2>
            </div>
            <span className="badge success">Step 1</span>
          </div>
          <ul className="check-list">
            {ready.map((item) => (
              <li key={item}>
                <Icon name="check" size={16} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <div className="kicker">Dependency</div>
              <h2>Needed before launch</h2>
            </div>
            <span className="badge warning">Pending</span>
          </div>
          <ul className="check-list pending-list">
            {needed.map((item) => (
              <li key={item}>
                <Icon name="clock" size={16} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  )
}
