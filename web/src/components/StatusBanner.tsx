import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

interface StatusBannerProps {
  tone: 'progress' | 'pending' | 'complete' | 'info'
  title: string
  children: ReactNode
}

const toneIcon: Record<StatusBannerProps['tone'], IconName> = {
  progress: 'clock',
  pending: 'clock',
  complete: 'check',
  info: 'info',
}

export function StatusBanner({ tone, title, children }: StatusBannerProps) {
  return (
    <section className={`status-banner ${tone}`} role="status">
      <div className="status-banner-icon">
        <Icon name={toneIcon[tone]} size={20} />
      </div>
      <div>
        <h2>{title}</h2>
        <div className="status-banner-copy">{children}</div>
      </div>
    </section>
  )
}
