import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { LoadingStatus } from './components/LoadingStatus'
import { Login } from './features/auth/Login'
import { useAuth } from './features/auth/useAuth'
import Psychographics from './features/psychographics/Psychographics'
import { WorkspaceHome } from './features/workspace/WorkspaceHome'
import { demo } from './lib/supabase'
import { rememberSignInDestination, routes, takeSignInDestination } from './routes'

const Dashboard = lazy(() => import('./features/dashboard/Dashboard'))
const WidgetStudio = lazy(() => import('./features/widgets/WidgetStudio'))
const PublishedPage = lazy(() => import('./features/widgets/PublishedPage'))

export default function App() {
  const {
    session,
    initializing,
    authError,
    canSignIn,
    signInPending,
    signOutPending,
    signIn,
    signOut,
  } = useAuth()
  const [inDemo, setInDemo] = useState(false)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const signedIn = Boolean(session)
  const inCustomerPulse =
    pathname === routes.customerPulse || pathname.startsWith(`${routes.customerPulse}/`)

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  useEffect(() => {
    if (authError && inCustomerPulse && (signedIn || inDemo)) {
      toast.error(authError, { id: 'customer-pulse-auth' })
    }
  }, [authError, inCustomerPulse, inDemo, signedIn])

  useEffect(() => {
    if (!signedIn || initializing) return
    const destination = takeSignInDestination()
    if (pathname === routes.home && destination) void navigate(destination, { replace: true })
  }, [signedIn, initializing, pathname, navigate])

  if (pathname.startsWith('/p/'))
    return (
      <Suspense fallback={<LoadingStatus label="Loading page…" />}>
        <PublishedPage />
      </Suspense>
    )
  if (initializing) return <LoadingStatus label="Restoring your session…" />

  if (!session && !inDemo) {
    return (
      <Login
        error={authError}
        onSignIn={() => {
          rememberSignInDestination(pathname)
          void signIn()
        }}
        pending={signInPending}
        canSignIn={canSignIn}
        onDemo={demo ? () => setInDemo(true) : undefined}
      />
    )
  }

  const workspaceProps = {
    email: session?.user.email,
    onExit: inDemo ? () => setInDemo(false) : signOut,
    signOutPending,
    authError,
  }

  return (
    <Routes key={session?.user.id ?? 'demo'}>
      <Route path={routes.home} element={<WorkspaceHome {...workspaceProps} />} />
      <Route
        path={routes.cloud}
        element={
          <Suspense fallback={<LoadingStatus label="Loading CloudLedger…" />}>
            <Dashboard {...workspaceProps} />
          </Suspense>
        }
      />
      <Route
        path={routes.customerPulse}
        element={<Navigate to={routes.psychographics} replace />}
      />
      <Route path={routes.psychographics} element={<Psychographics {...workspaceProps} />} />
      <Route path="/psychographics" element={<Navigate to={routes.psychographics} replace />} />
      <Route path="/widget-studio" element={<Navigate to={routes.widgets} replace />} />
      <Route
        path={routes.widgets}
        element={
          <Suspense fallback={<LoadingStatus label="Loading Widget Studio…" />}>
            <WidgetStudio {...workspaceProps} userId={session?.user.id} />
          </Suspense>
        }
      />
      <Route path="*" element={<WorkspaceHome {...workspaceProps} notFound />} />
    </Routes>
  )
}
