import { Icon, type IconName } from './Icon'

interface MetricCardProps {
  label: string
  value: string
  detail: string
  icon: IconName
  accent?: boolean
}

export function MetricCard({
  label,
  value,
  detail,
  icon,
  accent = false,
}: MetricCardProps) {
  return (
    <article className={accent ? 'metric-card accent' : 'metric-card'}>
      <div className="metric-label">
        <Icon name={icon} size={17} />
        <span>{label}</span>
      </div>
      <div className="metric-value">{value}</div>
      <p>{detail}</p>
    </article>
  )
}
