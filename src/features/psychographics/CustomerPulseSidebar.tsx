import { LayoutDashboard, PanelLeftClose, PanelLeftOpen, ScanLine, Target } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, useLocation, useMatch } from 'react-router'
import { Button } from '../../components/ui/button'
import { demo } from '../../lib/supabase'
import { cn } from '../../lib/utils'
import { routes } from '../../routes'
import './psychographics.css'

const sidebarStorageKey = 'customerpulse-sidebar-collapsed'

export function CustomerPulseSidebar() {
  const { search } = useLocation()
  const inWidgetStudio = useMatch(routes.widgets)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(sidebarStorageKey) === 'true'
    } catch {
      return false
    }
  })
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar'

  function toggleSidebar() {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(sidebarStorageKey, String(next))
    } catch {
      // The sidebar can still toggle when browser storage is unavailable.
    }
  }

  return (
    <aside className="psy-sidebar" data-collapsed={collapsed ? '' : undefined}>
      <Link
        className="psy-brand workspace-link"
        to={routes.home}
        aria-label="Workspace home"
        title={collapsed ? 'Workspace home' : undefined}
      >
        <span>
          <ScanLine size={21} />
        </span>
        {!collapsed && 'CustomerPulse'}
      </Link>
      <nav aria-label="CustomerPulse workspace">
        {!collapsed && <span className="psy-nav-label">Workspace</span>}
        <NavLink
          to={routes.psychographics}
          end
          aria-label="Psychographics"
          title={collapsed ? 'Psychographics' : undefined}
          className={({ isActive }) => cn('psy-nav-link', isActive && 'psy-nav-active')}
        >
          <Target size={17} />
          {!collapsed && 'Psychographics'}
        </NavLink>
        <NavLink
          to={inWidgetStudio ? { pathname: routes.widgets, search } : routes.widgets}
          aria-label="Widget Studio"
          title={collapsed ? 'Widget Studio' : undefined}
          className={({ isActive }) => cn('psy-nav-link', isActive && 'psy-nav-active')}
        >
          <LayoutDashboard size={17} />
          {!collapsed && 'Widget Studio'}
        </NavLink>
      </nav>
      {demo && !collapsed && (
        <span className="psy-demo-label">
          <i />
          Demo workspace
        </span>
      )}
      <Button
        type="button"
        variant="ghost"
        className="psy-sidebar-toggle"
        aria-label={toggleLabel}
        aria-expanded={!collapsed}
        title={collapsed ? toggleLabel : undefined}
        onClick={toggleSidebar}
      >
        {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        {!collapsed && toggleLabel}
      </Button>
    </aside>
  )
}
