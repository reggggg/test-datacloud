import type { JSONContent } from '@tiptap/react'
import type { Widget } from './data'
import type { WidgetImage } from './images'

export type ImageAlignment = 'left' | 'center' | 'right'
export type ImageWidth = 50 | 75 | 100
export type ImageAttributes = WidgetImage & {
  align: ImageAlignment
  width: ImageWidth
  widthPx?: number
}
export const defaultTextColor = '#000000'

export function imageAttributes(attributes: Record<string, unknown> = {}): ImageAttributes | null {
  const { path, alt, align, width, widthPx } = attributes ?? {}
  if (
    typeof path !== 'string' ||
    !/^[a-f0-9-]{36}\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(?:jpg|png)$/.test(path)
  )
    return null
  return {
    path,
    alt: typeof alt === 'string' ? alt : '',
    align: align === 'left' || align === 'right' ? align : 'center',
    width: width === 50 || width === 75 ? width : 100,
    widthPx:
      typeof widthPx === 'number' && Number.isFinite(widthPx) && widthPx > 0
        ? Math.min(2048, Math.round(widthPx))
        : undefined,
  }
}

export function imageNode(image: WidgetImage): JSONContent {
  return { type: 'widgetImage', attrs: image }
}

export function imageReferences(document: JSONContent): WidgetImage[] {
  const found: WidgetImage[] = []
  function visit(node: JSONContent) {
    if (node?.type === 'widgetImage') {
      const image = imageAttributes(node.attrs)
      if (image) found.push({ path: image.path, alt: image.alt })
    }
    if (Array.isArray(node?.content)) node.content.forEach(visit)
  }
  visit(document)
  return found
}

export function widgetDocument(widget: Widget): JSONContent {
  const richText =
    widget.richText?.type === 'doc'
      ? widget.richText
      : {
          type: 'doc',
          content: widget.text.split('\n').map((line) => ({
            type: 'paragraph',
            content: line ? [{ type: 'text', text: line }] : undefined,
          })),
        }
  if (!widget.images?.length) return richText
  const paths = new Set(imageReferences(richText).map(({ path }) => path))
  const legacyImages = widget.images.filter(
    (image) => imageAttributes(image) && !paths.has(image.path),
  )
  if (!legacyImages.length) return richText
  const content = Array.isArray(richText.content) ? richText.content : []
  return { ...richText, content: [...content, ...legacyImages.map(imageNode)] }
}

export function textColor(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : undefined
}
