import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowUpRight } from 'lucide-react'
import { Fragment, memo, type ReactNode } from 'react'
import type { JSONContent } from '@tiptap/react'
import { safeUrl, type Widget } from './data'
import { imageAttributes, textColor, widgetDocument } from './richText'
import { WidgetImage } from './WidgetImage'

const colors = ['#5a67e8', '#3bb8a4', '#f1b668', '#e37d8e', '#82a8e8', '#ad89da']

export const WidgetCard = memo(function WidgetCard({ widget }: { widget: Widget }) {
  const href = widget.ctaUrl ? safeUrl(widget.ctaUrl) : undefined
  return (
    <div className="ws-card-content">
      <div className="ws-card-body">
        <div className="ws-card-detail">
          <h3>{widget.title || 'Untitled widget'}</h3>
          {widget.type === 'text' ? (
            <div className="ws-rich-text">{renderTextNode(widgetDocument(widget))}</div>
          ) : widget.text ? (
            <p>{widget.text}</p>
          ) : null}
        </div>
        {widget.type !== 'text' && (
          <div className="ws-chart">
            {widget.points.length ? (
              <ResponsiveContainer width="100%" height="100%">
                {widget.type === 'bar' ? (
                  <BarChart data={widget.points} margin={{ left: -25, top: 8, right: 6 }}>
                    <CartesianGrid stroke="#eef1f6" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} />
                    <YAxis tick={{ fontSize: 10 }} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#636ee8" radius={[5, 5, 0, 0]} />
                  </BarChart>
                ) : widget.type === 'line' ? (
                  <LineChart data={widget.points} margin={{ left: -25, top: 8, right: 6 }}>
                    <CartesianGrid stroke="#eef1f6" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} />
                    <YAxis tick={{ fontSize: 10 }} tickLine={false} />
                    <Tooltip />
                    <Line dataKey="value" stroke="#636ee8" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                ) : (
                  <PieChart>
                    <Pie
                      data={widget.points}
                      dataKey="value"
                      nameKey="label"
                      innerRadius="48%"
                      outerRadius="80%"
                    >
                      {widget.points.map((point, i) => (
                        <Cell key={`${point.label}-${i}`} fill={colors[i % colors.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div className="ws-chart-empty">Choose a data source to preview your chart.</div>
            )}
          </div>
        )}
      </div>
      {widget.ctaLabel && href && (
        <footer className="ws-card-footer">
          <a href={href} target="_blank" rel="noreferrer" className="ws-card-link">
            {widget.ctaLabel}
            <ArrowUpRight size={14} />
          </a>
        </footer>
      )}
    </div>
  )
})

function renderTextNode(node: JSONContent): ReactNode {
  if (node?.type === 'text') {
    const text = typeof node.text === 'string' ? node.text : ''
    const marks = Array.isArray(node.marks) ? node.marks : []
    return marks.reduce<ReactNode>((value, mark) => {
      if (mark?.type === 'bold') return <strong>{value}</strong>
      if (mark?.type === 'italic') return <em>{value}</em>
      if (mark?.type === 'textStyle') {
        const color = textColor(mark.attrs?.color)
        if (color) return <span style={{ color }}>{value}</span>
      }
      return value
    }, text)
  }

  const children = Array.isArray(node?.content)
    ? node.content.map((child, i) => <Fragment key={i}>{renderTextNode(child)}</Fragment>)
    : null
  switch (node?.type) {
    case 'doc':
      return children
    case 'paragraph':
      return <p>{children}</p>
    case 'heading':
      return <h4>{children}</h4>
    case 'bulletList':
      return <ul>{children}</ul>
    case 'orderedList':
      return (
        <ol start={Number.isSafeInteger(node.attrs?.start) ? node.attrs?.start : undefined}>
          {children}
        </ol>
      )
    case 'listItem':
      return <li>{children}</li>
    case 'hardBreak':
      return <br />
    case 'widgetImage': {
      const image = imageAttributes(node.attrs)
      return image ? <WidgetImage key={image.path} image={image} /> : null
    }
    default:
      return null
  }
}
