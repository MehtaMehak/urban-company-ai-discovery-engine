import type { MonthVolume } from '../types'
import { formatNumber } from '../lib/format'

interface MonthlyBarsProps {
  months: MonthVolume[]
}

export function MonthlyBars({ months }: MonthlyBarsProps) {
  const max = Math.max(...months.map((month) => month.count), 1)
  const label = months
    .map((month) => `${month.label}: ${formatNumber(month.count)} reviews`)
    .join('; ')

  return (
    <div className="month-chart" role="img" aria-label={`Monthly volume. ${label}`}>
      {months.map((month) => (
        <div className="month-column" key={month.month}>
          <div className="month-value">{formatNumber(month.count)}</div>
          <div className="month-track">
            <div
              className="month-fill"
              style={{ height: `${Math.max((month.count / max) * 100, 4)}%` }}
              title={`${month.label}: ${formatNumber(month.count)} reviews`}
            />
          </div>
          <div className="month-label">{month.label}</div>
        </div>
      ))}
    </div>
  )
}
