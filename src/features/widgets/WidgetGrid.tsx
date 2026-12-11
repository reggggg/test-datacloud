import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import GridLayout, { useContainerWidth, type Layout } from 'react-grid-layout'
import type { Compactor } from 'react-grid-layout/core'
import { GripVertical, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { motion } from 'motion/react'
import { WidgetCard } from './WidgetCard'
import { dragCollision, moveAwayFromResize, moveOrSwap } from './layout'
import type { Widget } from './data'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'

const SWAP_DELAY = 500

type Drag = {
  id: string
  pointerId: number
  element: HTMLDivElement
  origin: { x: number; y: number }
  startX: number
  startY: number
  gridTop: number
  columnStep: number
  layout: Layout
  proposed: Layout
  target: string | null
  displacedId: string | null
  timer: ReturnType<typeof setTimeout> | null
}

export function WidgetGrid({
  widgets,
  editing,
  selected,
  scrollRequest,
  onSelect,
  onDelete,
  onReset,
  changedWidgets,
  onLayout,
}: {
  widgets: Widget[]
  editing?: boolean
  selected?: string
  scrollRequest?: { widgetId: string } | null
  onSelect?: (id: string) => void
  onDelete?: (id: string) => void
  onReset?: (id: string) => void
  changedWidgets?: Set<string>
  onLayout?: (layout: Layout) => void
}) {
  const { width, containerRef, mounted } = useContainerWidth()
  const drag = useRef<Drag | null>(null)
  const [dragLayout, setDragLayout] = useState<Layout | null>(null)
  const resizing = useRef<string | null>(null)
  useEffect(() => {
    if (!mounted || !scrollRequest) return
    const frame = requestAnimationFrame(() => {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth'
      document
        .getElementById(`ws-widget-${scrollRequest.widgetId}`)
        ?.scrollIntoView({ behavior, block: 'center', inline: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [mounted, scrollRequest])
  useEffect(
    () => () => {
      if (drag.current?.timer) clearTimeout(drag.current.timer)
    },
    [],
  )
  const compactor = useMemo<Compactor>(
    () => ({
      type: null,
      // Resolve attempted overlaps before they become a saved layout.
      get allowOverlap() {
        return resizing.current !== null
      },
      get preventCollision() {
        return resizing.current === null
      },
      compact(next, columns) {
        if (resizing.current) return moveAwayFromResize(next, resizing.current, columns)
        return next.map((item) => ({ ...item }))
      },
    }),
    [],
  )
  const mobile = width < 650
  let mobileRow = 0
  const layout = widgets.map((widget) => {
    const y = mobile ? mobileRow : widget.y
    mobileRow += widget.h
    return {
      i: widget.id,
      x: mobile ? 0 : widget.x,
      y,
      w: mobile ? 1 : widget.w,
      h: widget.h,
      minW: 1,
      minH: 2,
      maxW: 4,
    }
  })
  function startDrag(event: PointerEvent<HTMLSpanElement>, id: string) {
    if (!editing || mobile || event.button !== 0 || drag.current) return
    const item = layout.find((position) => position.i === id)
    const element = event.currentTarget.closest<HTMLDivElement>('.ws-widget')
    if (!item || !element) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const initial = layout.map((position) => ({ ...position }))
    const columnStep = (width + 14) / 4
    element.style.setProperty('--ws-drag-x', `${item.x * columnStep}px`)
    element.style.setProperty('--ws-drag-y', `${item.y * 134}px`)
    drag.current = {
      id,
      pointerId: event.pointerId,
      element,
      origin: { x: item.x, y: item.y },
      startX: event.clientX,
      startY: event.clientY,
      gridTop: containerRef.current?.getBoundingClientRect().top ?? 0,
      columnStep,
      layout: initial,
      proposed: initial,
      target: null,
      displacedId: null,
      timer: null,
    }
    setDragLayout(initial)
  }

  function moveDrag(event: PointerEvent<HTMLSpanElement>) {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    const item = current.layout.find((position) => position.i === current.id)
    if (!item) return
    const gridTop = containerRef.current?.getBoundingClientRect().top ?? current.gridTop
    const left = Math.max(
      0,
      Math.min(
        (4 - item.w) * current.columnStep,
        current.origin.x * current.columnStep + event.clientX - current.startX,
      ),
    )
    const top = Math.max(
      0,
      current.origin.y * 134 + event.clientY - current.startY + current.gridTop - gridTop,
    )
    // Follow every pointer movement; only the layout swap waits for the timer.
    current.element.style.setProperty('--ws-drag-x', `${left}px`)
    current.element.style.setProperty('--ws-drag-y', `${top}px`)
    const x = Math.round(left / current.columnStep)
    const y = Math.round(top / 134)
    current.proposed = current.layout.map((position) =>
      position.i === current.id ? { ...position, x, y } : position,
    )
    const position = { ...item, x, y }
    const collision = dragCollision(position, current.layout)
    const displaced = current.layout.find((entry) => entry.i === current.displacedId)
    // A swap can move the other widget under the pointer. Wait until the dragged widget clears it.
    if (displaced && !dragCollision(position, [displaced]).colliding) current.displacedId = null
    const target = collision.target === current.displacedId ? null : collision.target
    if (target !== current.target) {
      if (current.timer) clearTimeout(current.timer)
      current.target = target
      current.timer = target
        ? setTimeout(() => {
            if (drag.current !== current || current.target !== target) return
            const next = moveOrSwap(
              current.proposed,
              current.layout,
              current.id,
              current.origin,
              4,
            )
            current.timer = null
            current.target = null
            if (next === current.layout) return
            current.layout = next
            current.displacedId = target
            setDragLayout(next)
          }, SWAP_DELAY)
        : null
    }
    if (!collision.colliding) {
      const next = moveOrSwap(current.proposed, current.layout, current.id, current.origin, 4)
      if (next !== current.layout) {
        current.layout = next
        setDragLayout(next)
      }
    }
  }

  function endDrag(event: PointerEvent<HTMLSpanElement>, cancelled = false) {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    if (current.timer) clearTimeout(current.timer)
    current.element.style.removeProperty('--ws-drag-x')
    current.element.style.removeProperty('--ws-drag-y')
    drag.current = null
    setDragLayout(null)
    if (!cancelled) onLayout?.(current.layout)
  }

  const draggedPosition = dragLayout?.find((position) => position.i === drag.current?.id)
  const columnStep = (width + 14) / 4
  return (
    <div ref={containerRef} className={`ws-grid-wrap ${editing ? 'ws-grid-edit' : ''}`}>
      {mounted && widgets.length > 0 && (
        <GridLayout
          width={width}
          layout={dragLayout ?? layout}
          gridConfig={{
            cols: mobile ? 1 : 4,
            rowHeight: 120,
            margin: [14, 14],
            containerPadding: [0, 0],
          }}
          dragConfig={{ enabled: false }}
          resizeConfig={{
            enabled: Boolean(editing && !mobile),
            handles: ['nw', 'ne', 'sw', 'se'],
            enableUserSelectHack: false,
          }}
          compactor={compactor}
          onResizeStart={(_current, item) => {
            resizing.current = item?.i ?? null
          }}
          onResizeStop={(next) => {
            resizing.current = null
            onLayout?.(next)
          }}
        >
          {widgets.map((widget) => (
            <div
              key={widget.id}
              id={editing ? `ws-widget-${widget.id}` : undefined}
              className={`ws-widget ${selected === widget.id ? 'ws-selected' : ''} ${dragLayout && drag.current?.id === widget.id ? 'ws-dragging' : ''}`}
            >
              <motion.div
                className="ws-widget-inner"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
              >
                {editing && (
                  <div className="ws-widget-tools">
                    <span
                      className="ws-drag"
                      title="Drag widget"
                      onPointerDown={(event) => startDrag(event, widget.id)}
                      onPointerMove={moveDrag}
                      onPointerUp={(event) => endDrag(event)}
                      onPointerCancel={(event) => endDrag(event, true)}
                      onLostPointerCapture={(event) => endDrag(event, true)}
                    >
                      <GripVertical size={16} />
                    </span>
                    <span className="ws-widget-label">WIDGET</span>
                    {changedWidgets?.has(widget.id) && (
                      <button
                        aria-label={`Reset ${widget.title}`}
                        title="Reset widget"
                        onClick={() => onReset?.(widget.id)}
                      >
                        <RotateCcw size={14} />
                      </button>
                    )}
                    <button
                      aria-label={`Edit ${widget.title}`}
                      onClick={() => onSelect?.(widget.id)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      aria-label={`Delete ${widget.title}`}
                      onClick={() => onDelete?.(widget.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )}
                <WidgetCard widget={widget} />
              </motion.div>
            </div>
          ))}
        </GridLayout>
      )}
      {draggedPosition && (
        <div
          className="ws-drop-placeholder"
          aria-hidden="true"
          style={{
            left: draggedPosition.x * columnStep,
            top: draggedPosition.y * 134,
            width: draggedPosition.w * columnStep - 14,
            height: draggedPosition.h * 134 - 14,
          }}
        >
          Move widget here
        </div>
      )}
      {editing && mobile && (
        <p className="ws-mobile-note">Open on a wider screen to move or resize widgets.</p>
      )}
    </div>
  )
}
