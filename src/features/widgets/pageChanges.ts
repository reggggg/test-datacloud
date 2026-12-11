import { publicationContent, type Page, type Widget } from './data'
import { widgetDocument } from './richText'

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

function comparableWidget(widget: Widget, publicSnapshot: boolean) {
  const normalized = {
    ...widget,
    metricFormat: widget.metricFormat ?? 'number',
    metricCurrency:
      widget.metricFormat === 'currency' ? (widget.metricCurrency ?? 'USD') : undefined,
    metricLabel: widget.metricLabel?.trim() || undefined,
  }
  if (widget.type === 'text') {
    normalized.richText = widgetDocument(widget)
    normalized.text = ''
    normalized.images = undefined
    normalized.metricFormat = 'number'
    normalized.metricCurrency = undefined
    normalized.metricLabel = undefined
  }
  if (!publicSnapshot) return normalized
  return { ...normalized, source: undefined, points: undefined }
}

type PageLayout = Pick<Page, 'title' | 'content'>

export function pageChanges(draft: PageLayout, baseline?: PageLayout, publicSnapshot = false) {
  const publishedWidgets = baseline ? publicationContent(baseline.content).widgets : []
  const previous = new Map(publishedWidgets.map((widget) => [widget.id, widget]))
  const added: Widget[] = []
  const updated: Widget[] = []

  for (const widget of publicationContent(draft.content).widgets) {
    const original = previous.get(widget.id)
    previous.delete(widget.id)
    if (!original) {
      added.push(widget)
    } else if (
      canonical(comparableWidget(original, publicSnapshot)) !==
      canonical(comparableWidget(widget, publicSnapshot))
    ) {
      updated.push(widget)
    }
  }

  return {
    oldTitle: baseline && draft.title !== baseline.title ? baseline.title : undefined,
    added,
    updated,
    removed: Array.from(previous.values()),
  }
}
