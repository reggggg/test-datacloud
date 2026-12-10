import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { LoadingStatus } from '../../components/LoadingStatus'
import { errorMessage } from '../../lib/errors'
import { readPublished, type Page } from './data'
import { WidgetGrid } from './WidgetGrid'
import './widgets.css'

export default function PublishedPage() {
  const { pathname } = useLocation()
  const id = pathname.slice(3).replace(/\/$/, '')
  const [page, setPage] = useState<Page | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      setLoading(false)
      return
    }
    readPublished(id)
      .then((result) => {
        if (active) setPage(result)
      })
      .catch((failure) => {
        if (active) setError(errorMessage(failure, 'This page could not be loaded.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])
  if (loading) return <LoadingStatus label="Loading page…" />
  return (
    <main className="ws-public">
      <div className="ws-public-shell">
        {page ? (
          <>
            <span className="ws-overline">PUBLISHED PAGE</span>
            <h1>{page.title}</h1>
            <WidgetGrid widgets={page.content.widgets} />
          </>
        ) : (
          <div className="ws-public-empty">
            <h1>Page not found</h1>
            <p>{error || 'This page may have been removed or is not published.'}</p>
          </div>
        )}
      </div>
    </main>
  )
}
