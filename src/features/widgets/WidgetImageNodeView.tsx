import { NodeViewWrapper, type ReactNodeViewProps } from '@tiptap/react'
import { useRef, type MouseEvent } from 'react'
import { Maximize2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { WidgetImage } from './WidgetImage'
import { imageAttributes } from './richText'

function imageSize(handle: HTMLButtonElement) {
  const frame = handle.parentElement
  if (!frame?.parentElement) return
  const cardWidth = parseFloat(getComputedStyle(frame).getPropertyValue('--ws-card-image-width'))
  const max = Math.floor(Math.min(frame.parentElement.clientWidth, cardWidth || 2048))
  return { width: frame.offsetWidth, max, min: Math.min(40, max) }
}

export function WidgetImageNodeView({
  node,
  selected,
  editor,
  getPos,
  updateAttributes,
}: ReactNodeViewProps) {
  const drag = useRef<{ startX: number; width: number; max: number; min: number } | null>(null)
  const image = imageAttributes(node.attrs)
  if (!image) return <NodeViewWrapper contentEditable={false}>Invalid image</NodeViewWrapper>

  const leftHandle = image.align === 'right'
  function resize(width: number, min: number, max: number) {
    const widthPx = Math.round(Math.min(max, Math.max(min, width)))
    if (widthPx > 0 && widthPx !== image?.widthPx) updateAttributes({ widthPx })
  }

  const resizeHandle = selected && editor.isEditable && (
    <button
      type="button"
      className={cn(
        'ws-image-resize absolute bottom-1 grid size-6 touch-none place-items-center rounded-md border border-indigo-200 bg-white text-indigo-700 shadow-sm',
        leftHandle ? 'left-1 cursor-nesw-resize' : 'right-1 cursor-nwse-resize',
      )}
      aria-label="Resize image"
      title="Drag or use the arrow keys to resize image"
      draggable={false}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        const size = imageSize(event.currentTarget)
        if (!size) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { ...size, startX: event.clientX }
      }}
      onPointerMove={(event) => {
        if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
        const { startX, width, min, max } = drag.current
        const multiplier = image.align === 'center' ? 2 : leftHandle ? -1 : 1
        resize(width + (event.clientX - startX) * multiplier, min, max)
      }}
      onLostPointerCapture={() => {
        drag.current = null
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        const size = imageSize(event.currentTarget)
        if (!size) return
        event.preventDefault()
        resize(size.width + (event.key === 'ArrowRight' ? 10 : -10), size.min, size.max)
      }}
    >
      <Maximize2 size={13} />
    </button>
  )

  return (
    <NodeViewWrapper
      as="figure"
      contentEditable={false}
      data-widget-image=""
      data-drag-handle
      className={cn('my-2 cursor-grab rounded-md', selected && 'ring-2 ring-indigo-400')}
      onClick={(event: MouseEvent<HTMLElement>) => {
        if (
          !editor.isEditable ||
          (event.target instanceof Element && event.target.closest('button'))
        )
          return
        const position = getPos()
        if (typeof position === 'number') editor.chain().focus().setNodeSelection(position).run()
      }}
    >
      <WidgetImage key={image.path} image={image} canRetry resizeHandle={resizeHandle} />
    </NodeViewWrapper>
  )
}
