import type { Layout, LayoutItem } from 'react-grid-layout'
import type { Page, Widget } from './data'

export const GRID_COLUMNS = 6
const LEGACY_GRID_COLUMNS = 4

export function normalizeGridContent(content: Page['content']): Page['content'] {
  if (content.gridColumns === GRID_COLUMNS) return content
  const scaleEdge = (edge: number) => Math.round((edge * GRID_COLUMNS) / LEGACY_GRID_COLUMNS)
  return {
    ...content,
    gridColumns: GRID_COLUMNS,
    widgets: content.widgets.map((widget) => {
      const x = scaleEdge(widget.x)
      return { ...widget, x, w: scaleEdge(widget.x + widget.w) - x }
    }),
  }
}

function overlap(a: LayoutItem, b: LayoutItem) {
  const width = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  return width * height
}

export function hitsLockedWidget(item: LayoutItem, layout: Layout) {
  return layout.some((other) => other.i !== item.i && other.static && overlap(item, other) > 0)
}

type GridPoint = Pick<LayoutItem, 'x' | 'y'>

export function containsGridPoint(item: LayoutItem, point: GridPoint) {
  return (
    point.x >= item.x && point.x < item.x + item.w && point.y >= item.y && point.y < item.y + item.h
  )
}

export function dragCollision(dragged: LayoutItem, layout: Layout, pointer?: GridPoint) {
  const shorter =
    pointer &&
    layout.find(
      (item) => item.i !== dragged.i && item.h < dragged.h && containsGridPoint(item, pointer),
    )
  if (shorter) {
    return {
      colliding: true,
      target: shorter.static || hitsLockedWidget(dragged, layout) ? null : shorter.i,
    }
  }

  const collisions = layout
    .filter((item) => item.i !== dragged.i)
    .map((item) => ({ item, area: overlap(dragged, item) }))
    .filter((entry) => entry.area > 0)
    .sort((a, b) => b.area - a.area)
  const target = collisions[0]
  return {
    colliding: Boolean(target),
    target:
      target &&
      !collisions.some(({ item }) => item.static) &&
      target.area >= Math.min(dragged.w * dragged.h, target.item.w * target.item.h) / 2
        ? target.item.i
        : null,
  }
}

function fits(item: LayoutItem, others: Layout, columns: number) {
  return (
    item.x >= 0 &&
    item.y >= 0 &&
    item.x + item.w <= columns &&
    others.every((other) => !overlap(item, other))
  )
}

function nearestFree(item: LayoutItem, others: Layout, columns: number): LayoutItem {
  if (fits(item, others, columns)) return item
  const bottom = Math.max(item.y + item.h, ...others.map((other) => other.y + other.h), 0)
  let best: LayoutItem | undefined
  let bestDistance = Infinity
  for (let y = 0; y <= bottom; y++) {
    const verticalDistance = Math.abs(y - item.y)
    if (verticalDistance > bestDistance) continue
    for (let x = 0; x <= columns - item.w; x++) {
      const distance = Math.abs(x - item.x) + verticalDistance
      if (distance >= bestDistance) continue
      const candidate = { ...item, x, y }
      if (fits(candidate, others, columns)) {
        best = candidate
        bestDistance = distance
      }
    }
  }
  return best ?? { ...item, x: 0, y: bottom }
}

export function moveOrSwap(
  proposed: Layout,
  previous: Layout,
  id: string,
  origin: { x: number; y: number },
  columns: number,
  targetId?: string,
): Layout {
  const dragged = proposed.find((item) => item.i === id)
  const original = previous.find((item) => item.i === id)
  if (!dragged || !original || original.static) return previous
  if (!targetId) {
    if (dragged.x === original.x && dragged.y === original.y) return previous
    if (dragCollision(dragged, previous).colliding) return previous
    return previous.map((item) => (item.i === id ? { ...item, x: dragged.x, y: dragged.y } : item))
  }

  const target = previous.find((item) => item.i === targetId)
  if (!target || target.static || target.i === id) return previous

  const remaining = previous.filter((item) => item.i !== id && item.i !== target.i)
  const destination = nearestFree(
    { ...original, x: Math.min(target.x, columns - original.w), y: target.y },
    remaining,
    columns,
  )
  const displaced = nearestFree({ ...target, ...origin }, [...remaining, destination], columns)
  return previous.map((item) =>
    item.i === id ? destination : item.i === target.i ? displaced : item,
  )
}

export function moveAwayFromResize(layout: Layout, id: string, columns: number): Layout {
  const resized = layout.find((item) => item.i === id)
  if (!resized) return layout
  const others = layout.filter((item) => item.i !== id)
  const stationary = others.filter((item) => item.static || !overlap(item, resized))
  if (stationary.length === others.length) return layout
  const displaced = others.filter((item) => !item.static && overlap(item, resized))
  const placed = [resized, ...stationary]
  for (const item of displaced) placed.push(nearestFree(item, placed, columns))
  return layout.map((item) => placed.find((position) => position.i === item.i) ?? item)
}

export function restoreWidget(widgets: Widget[], saved: Widget): Widget[] {
  const locked = widgets
    .filter((widget) => widget.positionLocked && widget.id !== saved.id)
    .map(widgetPosition)
  const layout = widgets.map((widget) => {
    if (widget.id !== saved.id || widget.positionLocked) return widgetPosition(widget)
    return nearestFree(widgetPosition(saved), locked, GRID_COLUMNS)
  })
  const positions = moveAwayFromResize(layout, saved.id, GRID_COLUMNS)
  return widgets.map((widget) => {
    const position = positions.find((item) => item.i === widget.id)!
    const content = widget.id === saved.id ? saved : widget
    return { ...content, x: position.x, y: position.y, w: position.w, h: position.h }
  })
}

function widgetPosition(widget: Widget): LayoutItem {
  return {
    i: widget.id,
    x: widget.x,
    y: widget.y,
    w: widget.w,
    h: widget.h,
    static: widget.positionLocked,
  }
}

export function restoreWidgetPositions(widgets: Widget[], saved: Widget[]): Widget[] {
  const savedById = new Map(saved.map((widget) => [widget.id, widget]))
  const locked = widgets.filter((widget) => widget.positionLocked)
  const placed = locked.map(widgetPosition)
  const movable = widgets.filter((widget) => !widget.positionLocked)
  const ordered = [
    ...movable.filter((widget) => savedById.has(widget.id)),
    ...movable.filter((widget) => !savedById.has(widget.id)),
  ]
  for (const widget of ordered) {
    const position = nearestFree(
      widgetPosition(savedById.get(widget.id) ?? widget),
      placed,
      GRID_COLUMNS,
    )
    placed.push(position)
  }
  const byId = new Map(placed.map((position) => [position.i, position]))
  return widgets.map((widget) => {
    const position = byId.get(widget.id)!
    return { ...widget, x: position.x, y: position.y, w: position.w, h: position.h }
  })
}
