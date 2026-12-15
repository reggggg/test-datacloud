import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import GridLayout, { useContainerWidth, type Layout, type LayoutItem } from 'react-grid-layout'
import type { Compactor } from 'react-grid-layout/core'
import { GripVertical, Lock, LockOpen, Pencil } from 'lucide-react'
import { motion } from 'motion/react'
import { Button } from '../../components/ui/button'
import { WidgetCard } from './WidgetCard'
import { WidgetActions } from './WidgetActions'
import {
  containsGridPoint,
  dragCollision,
  GRID_COLUMNS,
  hitsLockedWidget,
  moveAwayFromResize,
  moveOrSwap,
} from './layout'
import type { Widget } from './data'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'

const SWAP_DELAY = 500
const GRID_GAP = 14
const ROW_HEIGHT = 120
const ROW_STEP = ROW_HEIGHT + GRID_GAP
const RESTORE_ORIGIN = Symbol('restore original layout')

type Drag = {
  id: string
  pointerId: number
  element: HTMLDivElement
  origin: { x: number; y: number }
  startX: number
  startY: number
  gridTop: number
  columnStep: number
  initialLayout: Layout
  layout: Layout
  proposed: Layout
  target: string | typeof RESTORE_ORIGIN | null
  displacedId: string | null
  shorterSlot: LayoutItem | null
  hasSwapped: boolean
  timer: ReturnType<typeof setTimeout> | null
}

function gridPointer(event: PointerEvent<HTMLDivElement>, bounds: DOMRect, columnStep: number) {
  return {
    x: (event.clientX - bounds.left) / columnStep,
    y: (event.clientY - bounds.top) / ROW_STEP,
  }
}

function layoutForTarget(drag: Drag, target: NonNullable<Drag['target']>) {
  return target === RESTORE_ORIGIN
    ? drag.initialLayout
    : moveOrSwap(drag.proposed, drag.layout, drag.id, drag.origin, GRID_COLUMNS, target)
}

function clearLanding(landing: { element: HTMLElement; animation: Animation }) {
  landing.animation.cancel()
  landing.element.style.removeProperty('transition')
  landing.element.style.removeProperty('z-index')
}

export function WidgetGrid({
  widgets,
  editing,
  selected,
  scrollRequest,
  onSelect,
  onDelete,
  onDuplicate,
  onReset,
  onToggleLock,
  changedWidgets,
  onLayout,
}: {
  widgets: Widget[]
  editing?: boolean
  selected?: string
  scrollRequest?: { widgetId: string } | null
  onSelect?: (id: string) => void
  onDelete?: (id: string, trigger: HTMLButtonElement | null) => void
  onDuplicate?: (id: string) => void
  onReset?: (id: string, trigger: HTMLButtonElement | null) => void
  onToggleLock?: (id: string) => void
  changedWidgets?: Set<string>
  onLayout?: (layout: Layout) => void
}) {
  const { width, containerRef, mounted } = useContainerWidth()
  const drag = useRef<Drag | null>(null)
  const landing = useRef<{ element: HTMLElement; animation: Animation } | null>(null)
  const [dragLayout, setDragLayout] = useState<Layout | null>(null)
  const resizing = useRef<{ id: string; layout: Layout } | null>(null)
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
      if (landing.current) clearLanding(landing.current)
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
        const current = resizing.current
        if (current) {
          const resized = next.find((item) => item.i === current.id)
          if (resized && hitsLockedWidget(resized, next)) {
            // The grid reapplies the candidate's y after compaction for north handles.
            resized.y = current.layout.find((item) => item.i === current.id)?.y ?? resized.y
            return current.layout.map((item) => ({ ...item }))
          }
          current.layout = moveAwayFromResize(next, current.id, columns)
          return current.layout
        }
        return next.map((item) => ({ ...item }))
      },
    }),
    [],
  )
  const mobile = width < 650
  const columns = mobile ? 1 : GRID_COLUMNS
  const columnStep = (width + GRID_GAP) / columns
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
      maxW: columns,
      static: Boolean(editing && widget.positionLocked),
    }
  })
  function startDrag(event: PointerEvent<HTMLSpanElement>, id: string) {
    if (!editing || mobile || event.button !== 0 || drag.current) return
    const item = layout.find((position) => position.i === id)
    const element = event.currentTarget.closest<HTMLDivElement>('.ws-widget')
    const container = containerRef.current
    if (!item || item.static || !element || !container) return
    if (landing.current) {
      clearLanding(landing.current)
      landing.current = null
    }
    event.preventDefault()
    container.setPointerCapture(event.pointerId)
    const initial = layout.map((position) => ({ ...position }))
    element.style.setProperty('--ws-drag-x', `${item.x * columnStep}px`)
    element.style.setProperty('--ws-drag-y', `${item.y * ROW_STEP}px`)
    drag.current = {
      id,
      pointerId: event.pointerId,
      element,
      origin: { x: item.x, y: item.y },
      startX: event.clientX,
      startY: event.clientY,
      gridTop: container.getBoundingClientRect().top,
      columnStep,
      initialLayout: initial,
      layout: initial,
      proposed: initial,
      target: null,
      displacedId: null,
      shorterSlot: null,
      hasSwapped: false,
      timer: null,
    }
    setDragLayout(initial)
  }

  function readDragPosition(event: PointerEvent<HTMLDivElement>, current: Drag) {
    const item = current.layout.find((position) => position.i === current.id)
    if (!item) return
    const gridBounds = containerRef.current?.getBoundingClientRect()
    const gridTop = gridBounds?.top ?? current.gridTop
    const left = Math.max(
      0,
      Math.min(
        (GRID_COLUMNS - item.w) * current.columnStep,
        current.origin.x * current.columnStep + event.clientX - current.startX,
      ),
    )
    const top = Math.max(
      0,
      current.origin.y * ROW_STEP + event.clientY - current.startY + current.gridTop - gridTop,
    )
    const x = Math.round(left / current.columnStep)
    const y = Math.round(top / ROW_STEP)
    current.proposed = current.layout.map((position) =>
      position.i === current.id ? { ...position, x, y } : position,
    )
    const position = { ...item, x, y }
    const visiblePosition = { ...position, x: left / current.columnStep, y: top / ROW_STEP }
    const pointer = gridBounds && gridPointer(event, gridBounds, current.columnStep)
    if (current.shorterSlot && (!pointer || !containsGridPoint(current.shorterSlot, pointer))) {
      current.shorterSlot = null
    }
    const collision = dragCollision(position, current.layout)
    const visibleCollision = dragCollision(visiblePosition, current.layout, pointer)
    const displaced = current.layout.find((entry) => entry.i === current.displacedId)
    // Suppress repeat swaps while crossing the widget that just moved under the pointer.
    if (displaced && !dragCollision(visiblePosition, [displaced]).colliding) {
      current.displacedId = null
    }
    const backAtOrigin = current.hasSwapped && x === current.origin.x && y === current.origin.y
    const candidate =
      hitsLockedWidget(position, current.layout) || hitsLockedWidget(visiblePosition, current.layout)
        ? null
        : (visibleCollision.target ?? collision.target)
    const swapTarget =
      current.shorterSlot || candidate === current.displacedId ? null : candidate
    const target = backAtOrigin ? RESTORE_ORIGIN : swapTarget
    return { left, top, target, colliding: collision.colliding, item } as const
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    const position = readDragPosition(event, current)
    if (!position) return
    const { left, top, target, colliding, item } = position
    // Follow every pointer movement; only the layout swap waits for the timer.
    current.element.style.setProperty('--ws-drag-x', `${left}px`)
    current.element.style.setProperty('--ws-drag-y', `${top}px`)
    if (target !== current.target) {
      if (current.timer) clearTimeout(current.timer)
      current.target = target
      current.timer = target
        ? setTimeout(() => {
            if (drag.current !== current || current.target !== target) return
            const next = layoutForTarget(current, target)
            current.timer = null
            current.target = null
            if (next === current.layout) return
            const previousTarget = current.layout.find((item) => item.i === target)
            // Hold the destination while the pointer is still inside the shorter card's old slot.
            current.shorterSlot = previousTarget && previousTarget.h < item.h ? previousTarget : null
            current.layout = next
            current.hasSwapped = target !== RESTORE_ORIGIN
            current.displacedId = target === RESTORE_ORIGIN ? null : target
            setDragLayout(next)
          }, SWAP_DELAY)
        : null
    }
    if (!target && !colliding && !current.shorterSlot) {
      const next = moveOrSwap(
        current.proposed,
        current.layout,
        current.id,
        current.origin,
        GRID_COLUMNS,
      )
      if (next !== current.layout) {
        current.layout = next
        setDragLayout(next)
      }
    }
  }

  function endDrag(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    if (current.timer) clearTimeout(current.timer)
    const position = cancelled ? undefined : readDragPosition(event, current)
    let finalLayout = cancelled ? current.initialLayout : current.layout
    if (position?.target) {
      finalLayout = layoutForTarget(current, position.target)
    } else if (position && !position.colliding && !current.shorterSlot) {
      finalLayout = moveOrSwap(
        current.proposed,
        current.layout,
        current.id,
        current.origin,
        GRID_COLUMNS,
      )
    }

    const slot = finalLayout.find((item) => item.i === current.id)
    if (slot && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const { element } = current
      const from = getComputedStyle(element).transform
      const to = `translate3d(${Math.round(slot.x * current.columnStep)}px, ${slot.y * ROW_STEP}px, 0)`
      element.style.transition = 'none'
      element.style.zIndex = '10'
      const animation = element.animate([{ transform: from }, { transform: to }], {
        duration: 200,
        easing: 'ease-out',
      })
      landing.current = { element, animation }
      animation.onfinish = () => {
        if (landing.current?.animation !== animation) return
        clearLanding(landing.current)
        landing.current = null
      }
    }
    current.element.style.removeProperty('--ws-drag-x')
    current.element.style.removeProperty('--ws-drag-y')
    drag.current = null
    setDragLayout(null)
    if (!cancelled) onLayout?.(finalLayout)
  }

  const draggedPosition = dragLayout?.find((position) => position.i === drag.current?.id)
  return (
    <div
      ref={containerRef}
      className={`ws-grid-wrap ${editing ? 'ws-grid-edit' : ''}`}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={(event) => endDrag(event, true)}
      onLostPointerCapture={(event) => endDrag(event, true)}
    >
      {mounted && widgets.length > 0 && (
        <GridLayout
          width={width}
          layout={dragLayout ?? layout}
          gridConfig={{
            cols: columns,
            rowHeight: ROW_HEIGHT,
            margin: [GRID_GAP, GRID_GAP],
            containerPadding: [0, 0],
          }}
          dragConfig={{ enabled: false }}
          resizeConfig={{
            enabled: Boolean(editing && !mobile),
            handles: ['nw', 'ne', 'sw', 'se'],
            enableUserSelectHack: false,
          }}
          compactor={compactor}
          onResizeStart={(current, item) => {
            resizing.current = item ? { id: item.i, layout: current } : null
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
                      title={widget.positionLocked ? 'Widget position is locked' : 'Drag widget'}
                      aria-disabled={widget.positionLocked || undefined}
                      onPointerDown={(event) => startDrag(event, widget.id)}
                    >
                      <GripVertical size={16} />
                    </span>
                    <div className="ml-auto flex items-center gap-1">
                      {widget.draftOnly && (
                        <span className="rounded bg-yellow-100 px-1.5 py-0.5 text-[10px] font-medium text-yellow-900">
                          Draft only
                        </span>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 min-h-0"
                        aria-label={`Edit ${widget.title}`}
                        title="Edit widget"
                        onClick={() => onSelect?.(widget.id)}
                      >
                        <Pencil size={14} aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="ws-lock-widget h-7 w-7 min-h-0"
                        aria-label={`Lock position for ${widget.title}`}
                        aria-pressed={Boolean(widget.positionLocked)}
                        title={
                          widget.positionLocked ? 'Unlock position and size' : 'Lock position and size'
                        }
                        onClick={() => onToggleLock?.(widget.id)}
                      >
                        {widget.positionLocked ? (
                          <Lock size={14} aria-hidden="true" />
                        ) : (
                          <LockOpen size={14} aria-hidden="true" />
                        )}
                      </Button>
                      <WidgetActions
                        widget={widget}
                        onDuplicate={onDuplicate && (() => onDuplicate(widget.id))}
                        onDelete={onDelete && ((trigger) => onDelete(widget.id, trigger))}
                        onReset={
                          onReset && changedWidgets?.has(widget.id)
                            ? (trigger) => onReset(widget.id, trigger)
                            : undefined
                        }
                      />
                    </div>
                  </div>
                )}
                <WidgetCard
                  widget={widget}
                  actions={!editing && <WidgetActions widget={widget} fullscreenOnly />}
                />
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
            top: draggedPosition.y * ROW_STEP,
            width: draggedPosition.w * columnStep - GRID_GAP,
            height: draggedPosition.h * ROW_STEP - GRID_GAP,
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
