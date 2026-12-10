import type { Layout, LayoutItem } from 'react-grid-layout'
import type { Widget } from './data'

function overlap(a: LayoutItem, b: LayoutItem) {
  const width = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const height = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  return width * height
}

export function dragCollision(dragged: LayoutItem, layout: Layout) {
  const collisions = layout
    .filter((item) => item.i !== dragged.i)
    .map((item) => ({ item, area: overlap(dragged, item) }))
    .filter((entry) => entry.area > 0)
    .sort((a, b) => b.area - a.area)
  const target = collisions[0]
  return {
    colliding: Boolean(target),
    target:
      target && target.area >= Math.min(dragged.w * dragged.h, target.item.w * target.item.h) / 2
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
): Layout {
  const dragged = proposed.find((item) => item.i === id)
  const original = previous.find((item) => item.i === id)
  if (!dragged || !original) return previous
  if (dragged.x === original.x && dragged.y === original.y) return previous
  const others = previous.filter((item) => item.i !== id)
  const collision = dragCollision(dragged, previous)
  if (!collision.colliding)
    return previous.map((item) => (item.i === id ? { ...item, x: dragged.x, y: dragged.y } : item))
  const target = others.find((item) => item.i === collision.target)
  if (!target) return previous

  const remaining = others.filter((item) => item.i !== target.i)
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
  const stationary = others.filter((item) => !overlap(item, resized))
  if (stationary.length === others.length) return layout
  const displaced = others.filter((item) => overlap(item, resized))
  const placed = [resized, ...stationary]
  for (const item of displaced) placed.push(nearestFree(item, placed, columns))
  return layout.map((item) => placed.find((position) => position.i === item.i) ?? item)
}

export function restoreWidget(widgets: Widget[], saved: Widget): Widget[] {
  const layout = widgets.map((widget) => {
    const position = widget.id === saved.id ? saved : widget
    return { i: widget.id, x: position.x, y: position.y, w: position.w, h: position.h }
  })
  const positions = moveAwayFromResize(layout, saved.id, 4)
  return widgets.map((widget) => {
    const position = positions.find((item) => item.i === widget.id)!
    const content = widget.id === saved.id ? saved : widget
    return { ...content, x: position.x, y: position.y, w: position.w, h: position.h }
  })
}

export function restoreWidgetPositions(widgets: Widget[], saved: Widget[]): Widget[] {
  const savedById = new Map(saved.map((widget) => [widget.id, widget]))
  const restored = widgets
    .filter((widget) => savedById.has(widget.id))
    .map((widget) => {
      const position = savedById.get(widget.id)!
      return { ...widget, x: position.x, y: position.y, w: position.w, h: position.h }
    })
  const placed: LayoutItem[] = restored.map((widget) => ({
    i: widget.id,
    x: widget.x,
    y: widget.y,
    w: widget.w,
    h: widget.h,
  }))
  for (const widget of widgets.filter((item) => !savedById.has(item.id))) {
    const position = nearestFree(
      { i: widget.id, x: widget.x, y: widget.y, w: widget.w, h: widget.h },
      placed,
      4,
    )
    placed.push(position)
    restored.push({ ...widget, x: position.x, y: position.y })
  }
  const byId = new Map(restored.map((widget) => [widget.id, widget]))
  return widgets.map((widget) => byId.get(widget.id)!)
}
