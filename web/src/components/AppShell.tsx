import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Icon, type IconName } from './Icon'

interface NavItem {
  to: string
  label: string
  shortLabel: string
  icon: IconName
}

const navItems: NavItem[] = [
  { to: '/', label: 'Dashboard', shortLabel: 'Dashboard', icon: 'grid' },
  {
    to: '/feedback',
    label: 'Feedback Explorer',
    shortLabel: 'Feedback',
    icon: 'chat',
  },
  {
    to: '/ai-analysis',
    label: 'AI Analysis',
    shortLabel: 'AI Analysis',
    icon: 'spark',
  },
  {
    to: '/golden-set',
    label: 'Golden Set',
    shortLabel: 'Golden Set',
    icon: 'layers',
  },
  {
    to: '/investigation',
    label: 'Opportunity Investigation',
    shortLabel: 'Investigation',
    icon: 'search',
  },
  {
    to: '/methodology',
    label: 'Research Methodology',
    shortLabel: 'Methodology',
    icon: 'book',
  },
]

export function AppShell() {
  const location = useLocation()
  const current =
    navItems.find((item) => item.to === location.pathname) ?? navItems[0]

  useEffect(() => {
    document.title = `${current.label} · Urban Company AI Discovery Engine`
  }, [current.label])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            uc
          </div>
          <div className="brand-copy">
            <strong>Urban Company</strong>
            <span>AI Discovery Engine</span>
          </div>
        </div>

        <div className="workspace-label">Research workspace</div>

        <nav className="primary-nav" aria-label="Primary navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                isActive ? 'nav-link active' : 'nav-link'
              }
            >
              <Icon name={item.icon} size={18} />
              <span className="nav-label">{item.label}</span>
              <span className="nav-label-short">{item.shortLabel}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-status">
            <span className="status-dot" aria-hidden="true" />
            <span>Step 1 · Foundation</span>
          </div>
          <p>Google Play · 5,015 raw reviews</p>
          <p className="muted-small">Not deployed · local build only</p>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Research workspace</span>
            <b>/</b>
            <strong>{current.label}</strong>
          </div>
          <div className="topbar-meta">
            <span className="pill">
              <span className="status-dot" aria-hidden="true" />
              Research snapshot
            </span>
            <span className="pill subtle">AI analysis in progress</span>
          </div>
        </header>

        <main id="main-content" className="page">
          <Outlet />
        </main>

        <footer className="site-footer">
          <span>Urban Company · AI Discovery Engine</span>
          <span>
            Google Play research sample · 11 Sep–28 Nov 2026 · Not population
            estimates
          </span>
        </footer>
      </div>
    </div>
  )
}
