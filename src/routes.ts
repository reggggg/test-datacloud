export const routes = {
  home: '/',
  cloud: '/cloudledger',
  customerPulse: '/customer_pulse',
  psychographics: '/customer_pulse/psychographics',
  widgets: '/customer_pulse/widget-studio',
} as const

const returnKey = 'cloudledger-sign-in-destination'

function normalizeDestination(pathname: string) {
  const path = pathname.toLowerCase().replace(/\/+$/, '')
  if (path === '/psychographics') return routes.psychographics
  if (path === '/widget-studio') return routes.widgets
  return path
}

export function rememberSignInDestination(pathname: string) {
  const destination = normalizeDestination(pathname)
  try {
    if (
      destination === routes.cloud ||
      destination === routes.customerPulse ||
      destination === routes.psychographics ||
      destination === routes.widgets
    ) {
      sessionStorage.setItem(returnKey, destination)
    } else {
      sessionStorage.removeItem(returnKey)
    }
  } catch {
    // Sign-in can still return to the home page when browser storage is unavailable.
  }
}

export function takeSignInDestination() {
  try {
    const stored = sessionStorage.getItem(returnKey)
    const destination = normalizeDestination(stored ?? '')
    sessionStorage.removeItem(returnKey)
    if (
      destination === routes.cloud ||
      destination === routes.customerPulse ||
      destination === routes.psychographics ||
      destination === routes.widgets
    )
      return destination
  } catch {
    // The home page remains the fallback.
  }
}
