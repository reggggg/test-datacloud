import { z } from 'zod'
import { safeUrl, widgetTypes, type Widget } from './data'

export type WidgetField =
  'title' | 'ctaLabel' | 'ctaUrl' | 'table' | 'jsonColumn' | 'label' | 'value'
export type WidgetErrors = Partial<Record<WidgetField, string>>

const widgetSchema = z
  .object({
    title: z.string().trim().min(1, 'Enter a header for this widget.'),
    ctaLabel: z.string(),
    ctaUrl: z.string(),
    type: z.enum(widgetTypes),
    source: z.object({
      table: z.string(),
      jsonColumn: z.string(),
      label: z.string(),
      value: z.string(),
    }),
  })
  .superRefine((widget, context) => {
    if (widget.ctaUrl.trim() && !widget.ctaLabel.trim())
      context.addIssue({ code: 'custom', path: ['ctaLabel'], message: 'Enter a button label.' })
    if (widget.ctaLabel.trim() && !widget.ctaUrl.trim())
      context.addIssue({ code: 'custom', path: ['ctaUrl'], message: 'Enter a button link.' })
    if (widget.ctaUrl.trim() && !safeUrl(widget.ctaUrl.trim()))
      context.addIssue({
        code: 'custom',
        path: ['ctaUrl'],
        message: 'Enter a valid HTTP or HTTPS link.',
      })
    if (widget.type !== 'text') {
      if (!widget.source.table)
        context.addIssue({ code: 'custom', path: ['source', 'table'], message: 'Choose a table.' })
      if (!widget.source.label)
        context.addIssue({
          code: 'custom',
          path: ['source', 'label'],
          message:
            widget.type === 'kpi'
              ? 'Choose a period field.'
              : widget.type === 'scatter'
                ? 'Choose an X-axis field.'
                : 'Choose a label field.',
        })
      if (!widget.source.value)
        context.addIssue({
          code: 'custom',
          path: ['source', 'value'],
          message: widget.type === 'scatter' ? 'Choose a Y-axis field.' : 'Choose a numeric value field.',
        })
    }
  })

export function validateWidget(widget: Widget): WidgetErrors {
  const result = widgetSchema.safeParse(widget)
  if (result.success) return {}
  const errors: WidgetErrors = {}
  for (const issue of result.error.issues) {
    const field = (issue.path[0] === 'source' ? issue.path[1] : issue.path[0]) as WidgetField
    if (!errors[field]) errors[field] = issue.message
  }
  return errors
}
