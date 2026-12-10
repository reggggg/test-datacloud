import { useContext, useEffect, useState, type ReactNode } from 'react'
import { ImageOff } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { downloadWidgetImage, PendingWidgetImages } from './images'
import type { ImageAttributes } from './richText'

export function WidgetImage({
  image,
  canRetry = false,
  resizeHandle,
}: {
  image: ImageAttributes
  canRetry?: boolean
  resizeHandle?: ReactNode
}) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const localFile = useContext(PendingWidgetImages)?.get(image.path)

  useEffect(() => {
    const controller = new AbortController()
    let url = ''
    const file = localFile
      ? Promise.resolve(localFile)
      : downloadWidgetImage(image.path, controller.signal)
    file
      .then((file) => {
        if (controller.signal.aborted) return
        url = URL.createObjectURL(file)
        setSrc(url)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [image.path, attempt, localFile])

  if (failed)
    return (
      <div
        className="flex flex-wrap items-center gap-2 rounded-md bg-slate-50 px-2.5 py-2 text-xs text-slate-600"
        role="status"
      >
        <ImageOff size={15} />
        Image unavailable
        {canRetry && (
          <Button
            type="button"
            size="default"
            variant="ghost"
            className="min-h-0 px-1 py-0.5 text-xs text-indigo-700"
            onClick={() => {
              setSrc('')
              setFailed(false)
              setAttempt((current) => current + 1)
            }}
          >
            Retry
          </Button>
        )}
      </div>
    )

  if (!src)
    return (
      <div className="rounded-md bg-slate-50 px-2.5 py-2 text-xs text-slate-600">
        Loading image…
      </div>
    )
  return (
    <div
      className="relative my-2"
      style={{
        width: image.widthPx
          ? `${image.widthPx}px`
          : `calc(var(--ws-card-image-width, 100%) * ${image.width / 100})`,
        maxWidth: 'min(100%, var(--ws-card-image-width, 100%))',
        marginLeft: image.align === 'left' ? 0 : 'auto',
        marginRight: image.align === 'right' ? 0 : 'auto',
      }}
    >
      <img
        src={src}
        alt={image.alt}
        draggable={false}
        className="block h-auto w-full rounded-md"
        onError={() => setFailed(true)}
      />
      {resizeHandle}
    </div>
  )
}
