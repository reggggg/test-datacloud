import { LayoutDashboard, ScanLine, Target } from 'lucide-react'
import { Link, NavLink, useLocation, useMatch } from 'react-router'
import { demo } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { routes } from '../../routes'
import './psychographics.css'

export function CustomerPulseSidebar() {
  const { search } = useLocation()
  const inWidgetStudio = useMatch(routes.widgets)

  return (
    <aside className="psy-sidebar">
      <Link className="psy-brand workspace-link" to={routes.home} aria-label="Workspace home">
        <span>
          <ScanLine size={21} />
        </span>
        CustomerPulse
      </Link>
      <nav aria-label="CustomerPulse workspace">
        <span className="psy-nav-label">Workspace</span>
        <NavLink
          to={routes.psychographics}
          end
          className={({ isActive }) => cn('psy-nav-link', isActive && 'psy-nav-active')}
        >
          <Target size={17} />
          Psychographics
        </NavLink>
        <NavLink
          to={inWidgetStudio ? { pathname: routes.widgets, search } : routes.widgets}
          className={({ isActive }) => cn('psy-nav-link', isActive && 'psy-nav-active')}
        >
          <LayoutDashboard size={17} />
          Widget Studio
        </NavLink>
      </nav>
      {demo && (
        <span className="psy-demo-label">
          <i />
          Demo workspace
        </span>
      )}
    </aside>
  )
}
