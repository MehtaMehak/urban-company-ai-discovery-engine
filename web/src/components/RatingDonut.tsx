import type { RatingBucket } from '../types'
import { formatNumber, formatPercent } from '../lib/format'

const colors: Record<number, string> = {
  5: '#a4e9c2',
  4: '#79c7a0',
  3: '#d7c68f',
  2: '#e2a07d',
  1: '#e37f72',
}

interface RatingDonutProps {
  distribution: RatingBucket[]
  average: number
}

export function RatingDonut({ distribution, average }: RatingDonutProps) {
  const segments = distribution.map((bucket, index) => {
    const start = distribution
      .slice(0, index)
      .reduce((total, item) => total + item.percentage, 0)
    const end = start + bucket.percentage
    return `${colors[bucket.stars]} ${start}% ${end}%`
  })
  const gradient = `conic-gradient(${segments.join(', ')})`
  const label = distribution
    .map(
      (bucket) =>
        `${bucket.stars} stars: ${formatNumber(bucket.count)} (${formatPercent(bucket.percentage)})`,
    )
    .join('; ')

  return (
    <div className="rating-layout">
      <div
        className="donut"
        style={{ background: gradient }}
        role="img"
        aria-label={`Rating distribution. ${label}`}
      >
        <div className="donut-center">
          <strong>{average.toFixed(2)}</strong>
          <span>mean rating</span>
        </div>
      </div>

      <div className="rating-legend">
        {distribution.map((bucket) => (
          <div className="legend-row" key={bucket.stars}>
            <i
              className="legend-swatch"
              style={{ background: colors[bucket.stars] }}
            />
            <span className="legend-stars">
              {bucket.stars} star{bucket.stars === 1 ? '' : 's'}
            </span>
            <span className="legend-count">{formatNumber(bucket.count)}</span>
            <b>{formatPercent(bucket.percentage)}</b>
          </div>
        ))}
      </div>
    </div>
  )
}
