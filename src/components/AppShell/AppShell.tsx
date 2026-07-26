import { useEffect } from 'react'
import type { PropsWithChildren } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { getResumeCandidate, track } from '../../lib/analytics'
import { Button } from '../ui/Button/Button'
import './appShell.css'

export function AppShell({ children }: PropsWithChildren) {
  const location = useLocation()
  const resume = getResumeCandidate()

  useEffect(() => {
    track('app_page_view', { path: location.pathname + location.search })
  }, [location.pathname, location.search])

  return (
    <div className="app">
      <header className="appHeader">
        <div className="container appHeaderInner">
          <Link to="/" className="brand focus-ring" aria-label="Ocean home">
            <span className="brandMark" aria-hidden="true" />
            <span className="brandText">Ocean</span>
          </Link>

          <nav className="nav">
            <NavLink
              to="/"
              className={({ isActive }) =>
                ['navLink', isActive ? 'navLinkActive' : ''].join(' ')
              }
            >
              Catalog
            </NavLink>
            <NavLink
              to="/demo"
              className={({ isActive }) =>
                ['navLink', isActive ? 'navLinkActive' : ''].join(' ')
              }
            >
              Demo
            </NavLink>
          </nav>

          <div className="headerActions">
            <Button
              to="/quick-pick"
              variant="primary"
              size="md"
              onClick={() => track('qp_entrypoint_clicked', { source: 'header' })}
            >
              Quick Pick
            </Button>
          </div>
        </div>
      </header>

      {resume && location.pathname === '/' ? (
        <div className="resumeBar">
          <div className="container resumeBarInner">
            <div className="resumeText">
              Resume Quick Pick — <span className="resumeMeta">{resume.meta}</span>
            </div>
            <Button to={resume.href} variant="ghost" size="sm">
              Resume
            </Button>
          </div>
        </div>
      ) : null}

      <main className="appMain">{children}</main>
      <footer className="appFooter">
        <div className="container appFooterInner">
          <div className="footerMuted">Local MVP — no external APIs.</div>
          <div className="footerMuted">
            Keyboard: <span className="kbd">←</span> <span className="kbd">→</span>{' '}
            <span className="kbd">↑</span> <span className="kbd">Enter</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

