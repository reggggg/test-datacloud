import type { JSONContent } from '@tiptap/react'
import { demo, supabase } from '../../lib/supabase'
import { uploadPendingWidgetImages, type WidgetImage } from './images'
import { imageReferences, widgetDocument } from './richText'

export const widgetTypes = ['text', 'bar', 'line', 'area', 'pie', 'radial', 'scatter'] as const
export type ChartPoint = { label: string | number; value: number }
export type Source = { table: string; jsonColumn: string; label: string; value: string }
export type Widget = {
  id: string
  title: string
  text: string
  richText?: JSONContent
  images?: WidgetImage[]
  ctaLabel: string
  ctaUrl: string
  type: (typeof widgetTypes)[number]
  source: Source
  points: ChartPoint[]
  x: number
  y: number
  w: number
  h: number
}
export type Page = {
  id: string
  title: string
  content: { widgets: Widget[] }
  created_at?: string | null
  updated_at?: string
  published_snapshot?: {
    title: string
    content: { widgets: Widget[] }
    published_at: string
  } | null
}
export type Column = { table_name: string; column_name: string; data_type: string }

export class ChartDataError extends Error {
  constructor(
    public field: 'table' | 'jsonColumn' | 'label' | 'value',
    message: string,
  ) {
    super(message)
  }
}

export class WidgetDataError extends ChartDataError {
  constructor(
    public widgetId: string,
    field: ChartDataError['field'],
    message: string,
  ) {
    super(field, message)
  }
}

export function newWidget(): Widget {
  return {
    id: crypto.randomUUID(),
    title: 'New widget',
    text: 'Add a description for your audience.',
    ctaLabel: '',
    ctaUrl: '',
    type: 'text',
    source: { table: '', jsonColumn: '', label: '', value: '' },
    points: [],
    x: 0,
    y: 9999,
    w: 2,
    h: 2,
  }
}

export function safeUrl(value: string) {
  try {
    const url = new URL(value, window.location.origin)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

export async function sourceColumns(signal?: AbortSignal): Promise<Column[]> {
  if (demo)
    return [
      { table_name: 'sample_data', column_name: 'month', data_type: 'text' },
      { table_name: 'sample_data', column_name: 'month_number', data_type: 'integer' },
      { table_name: 'sample_data', column_name: 'value', data_type: 'numeric' },
      { table_name: 'sample_data', column_name: 'series', data_type: 'jsonb' },
    ]
  if (!supabase) return []
  let request = supabase.rpc('widget_studio_source_columns')
  if (signal) request = request.abortSignal(signal)
  const { data, error } = await request
  if (error) throw error
  return data as Column[]
}

export async function sourceRows(source: Source): Promise<Record<string, unknown>[]> {
  if (!source.table) return []
  let rows: Record<string, unknown>[]
  if (demo && source.table === 'sample_data') {
    const sample = [
      { month: 'Jan', month_number: 1, value: 24 },
      { month: 'Feb', month_number: 2, value: 38 },
      { month: 'Mar', month_number: 3, value: 31 },
      { month: 'Apr', month_number: 4, value: 52 },
    ]
    rows = source.jsonColumn ? [{ series: sample }] : sample
  } else {
    if (!supabase) return []
    const selected =
      source.jsonColumn || [...new Set([source.label, source.value].filter(Boolean))].join(',')
    if (!selected) return []
    const { data, error } = await supabase.from(source.table).select(selected).limit(200)
    if (error) throw error
    rows = data as unknown as Record<string, unknown>[]
  }
  if (!source.jsonColumn) return rows
  return rows.flatMap((row) => {
    const value = row[source.jsonColumn]
    return Array.isArray(value)
      ? value.filter((item) => item && typeof item === 'object' && !Array.isArray(item))
      : value && typeof value === 'object'
        ? [value]
        : []
  }) as Record<string, unknown>[]
}

export function chartNumber(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim()) return Number(value)
  return NaN
}

export async function loadPoints({
  source,
  type,
}: Pick<Widget, 'source' | 'type'>): Promise<ChartPoint[]> {
  if (type === 'text') return []
  if (!source.table) throw new ChartDataError('table', 'Choose a table.')
  if (!source.label)
    throw new ChartDataError(
      'label',
      type === 'scatter' ? 'Choose an X-axis field.' : 'Choose a label field.',
    )
  if (!source.value)
    throw new ChartDataError(
      'value',
      type === 'scatter' ? 'Choose a Y-axis field.' : 'Choose a numeric value field.',
    )

  const rows = await sourceRows(source)
  const points = rows.flatMap((row) => {
    const rawLabel = row[source.label]
    const value = chartNumber(row[source.value])
    if (rawLabel == null || !Number.isFinite(value)) return []
    const label = type === 'scatter' ? chartNumber(rawLabel) : String(rawLabel)
    return typeof label === 'number' && !Number.isFinite(label) ? [] : [{ label, value }]
  })
  if (!points.length) {
    if (type === 'scatter') {
      if (!rows.some((row) => Number.isFinite(chartNumber(row[source.label]))))
        throw new ChartDataError('label', 'The selected X-axis field has no numeric values.')
      throw new ChartDataError('value', 'No rows have numeric values for both axes.')
    }
    throw new ChartDataError('value', 'The selected data has no numeric values to chart.')
  }
  if ((type === 'pie' || type === 'radial') && points.some((point) => point.value < 0)) {
    throw new ChartDataError(
      'value',
      `${type === 'pie' ? 'Pie' : 'Radial'} charts require non-negative values.`,
    )
  }
  return points
}

const demoKey = 'widget-studio-demo-pages'
export async function listPages(signal?: AbortSignal): Promise<Page[]> {
  if (demo) {
    const pages = JSON.parse(localStorage.getItem(demoKey) || '[]') as Page[]
    return pages.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))
  }
  if (!supabase) throw new Error('Supabase is not configured.')
  let request = supabase
    .from('widget_studio_pages')
    .select('id,title,content,created_at,updated_at,published_snapshot')
    .order('created_at', { ascending: false, nullsFirst: false })
    .order('updated_at', { ascending: false })
  if (signal) request = request.abortSignal(signal)
  const { data, error } = await request
  if (error) throw error
  return data as Page[]
}

export async function savePage(
  page: Page,
  userId?: string,
  pendingImages?: Map<string, Blob>,
): Promise<void> {
  if (demo) {
    const pages = await listPages()
    const existing = pages.find((item) => item.id === page.id)
    const now = new Date().toISOString()
    const saved = {
      ...page,
      created_at: existing ? (existing.created_at ?? null) : now,
      updated_at: now,
    }
    localStorage.setItem(
      demoKey,
      JSON.stringify([saved, ...pages.filter((item) => item.id !== page.id)]),
    )
    return
  }
  if (!supabase || !userId) throw new Error('Sign in to save this page.')
  if (pendingImages?.size) {
    const paths = page.content.widgets.flatMap((widget) =>
      imageReferences(widgetDocument(widget)).map(({ path }) => path),
    )
    await uploadPendingWidgetImages(paths, pendingImages)
  }
  const { error } = await supabase.from('widget_studio_pages').upsert({
    id: page.id,
    title: page.title,
    content: page.content,
    owner_id: userId,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function deletePage(pageId: string, userId?: string): Promise<void> {
  if (demo) {
    const pages = await listPages()
    localStorage.setItem(demoKey, JSON.stringify(pages.filter((page) => page.id !== pageId)))
    return
  }
  if (!supabase || !userId) throw new Error('Sign in to delete this page.')

  const { data, error } = await supabase
    .from('widget_studio_pages')
    .delete()
    .eq('id', pageId)
    .eq('owner_id', userId)
    .select('id')
    .maybeSingle()
  if (error) throw error
  if (data) return

  const { data: existing, error: lookupError } = await supabase
    .from('widget_studio_pages')
    .select('id')
    .eq('id', pageId)
    .maybeSingle()
  if (lookupError) throw lookupError
  if (existing) throw new Error('You do not have permission to delete this page.')
}

export async function publishPage(page: Page, userId?: string): Promise<string> {
  if (!supabase || !userId) throw new Error('Sign in to publish this page.')
  const widgets = await Promise.all(
    page.content.widgets.map(async (widget) => {
      let points: ChartPoint[]
      try {
        points = await loadPoints(widget)
      } catch (failure) {
        if (failure instanceof ChartDataError)
          throw new WidgetDataError(widget.id, failure.field, failure.message)
        throw new WidgetDataError(
          widget.id,
          'table',
          failure instanceof Error ? failure.message : 'Could not load chart data.',
        )
      }
      const richText = widget.type === 'text' ? widgetDocument(widget) : undefined
      return {
        ...widget,
        richText,
        images: richText ? imageReferences(richText) : undefined,
        points,
        source: { table: '', jsonColumn: '', label: '', value: '' },
      }
    }),
  )
  const publishedAt = new Date().toISOString()
  const { error } = await supabase.from('widget_studio_published').upsert({
    id: page.id,
    owner_id: userId,
    title: page.title,
    content: { widgets },
    published_at: publishedAt,
  })
  if (error) throw error
  return publishedAt
}

export async function recordPublishedSnapshot(page: Page, publishedAt: string) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { error } = await supabase
    .from('widget_studio_pages')
    .update({
      published_snapshot: { title: page.title, content: page.content, published_at: publishedAt },
    })
    .eq('id', page.id)
  if (error) throw error
}

export async function readPublished(id: string): Promise<Page | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('widget_studio_published')
    .select('id,title,content')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data as Page | null
}
