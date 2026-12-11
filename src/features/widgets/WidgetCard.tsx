import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarRadiusAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowUpRight } from 'lucide-react'
import {
  Fragment,
  memo,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import type { JSONContent } from '@tiptap/react'
import { safeUrl, type ChartPoint, type Widget } from './data'
import { imageAttributes, textColor, widgetDocument } from './richText'
import { WidgetImage } from './WidgetImage'

const colors = ['#5a67e8', '#3bb8a4', '#f1b668', '#e37d8e', '#82a8e8', '#ad89da']
const chartMargin = { left: -25, top: 8, right: 6 }
const chartTick = { fill: '#66748a', fontSize: 10 }
const tooltipStyle = { border: '1px solid #e4e8f0', borderRadius: 8, fontSize: 12 }
const lineValueFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })

export const WidgetCard = memo(function WidgetCard({ widget }: { widget: Widget }) {
  const areaGradient = useId()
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
                {renderChart(widget, areaGradient)}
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

function renderChart({ type, points }: Widget, areaGradient: string) {
  switch (type) {
    case 'bar':
      return (
        <BarChart data={points} margin={chartMargin}>
          <CartesianGrid stroke="#eef1f6" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} />
          <YAxis tick={{ fontSize: 10 }} tickLine={false} />
          <Tooltip />
          <Bar dataKey="value" fill="#636ee8" radius={[5, 5, 0, 0]} />
        </BarChart>
      )
    case 'line': {
      const groups = new Map<string, { total: number; count: number }>()
      for (const { label, value } of points) {
        const key = String(label)
        const group = groups.get(key)
        if (group) {
          group.total += value
          group.count += 1
        } else {
          groups.set(key, { total: value, count: 1 })
        }
      }
      const linePoints = Array.from(groups, ([label, { total, count }]) => ({
        label,
        value: total / count,
      }))
      return (
        <LineChart data={linePoints} margin={chartMargin}>
          <CartesianGrid stroke="#eef1f6" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} />
          <YAxis tick={{ fontSize: 10 }} tickLine={false} tickFormatter={lineValueFormat.format} />
          <Tooltip
            formatter={(value) =>
              typeof value === 'number' ? lineValueFormat.format(value) : String(value ?? '')
            }
          />
          <Line
            dataKey="value"
            name={linePoints.length < points.length ? 'Average' : undefined}
            stroke="#636ee8"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      )
    }
    case 'area':
      return (
        <AreaChart data={points} margin={chartMargin}>
          <defs>
            <linearGradient id={areaGradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#636ee8" stopOpacity={0.3} />
              <stop offset="100%" stopColor="#636ee8" stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#eef1f6" vertical={false} />
          <XAxis dataKey="label" tick={chartTick} tickLine={false} axisLine={false} />
          <YAxis tick={chartTick} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Area
            type="monotone"
            dataKey="value"
            stroke="#636ee8"
            strokeWidth={2}
            fill={`url(#${areaGradient})`}
            fillOpacity={1}
          />
        </AreaChart>
      )
    case 'pie':
      return (
        <PieChart>
          <Pie data={points} dataKey="value" nameKey="label" innerRadius="48%" outerRadius="80%">
            {points.map((point, i) => (
              <Cell key={`${point.label}-${i}`} fill={colors[i % colors.length]} />
            ))}
          </Pie>
          <Tooltip />
        </PieChart>
      )
    case 'radial':
      return <RadialWidgetChart points={points} />
    case 'scatter':
      return (
        <ScatterChart margin={{ left: -16, top: 10, right: 16, bottom: 4 }}>
          <CartesianGrid stroke="#eef1f6" strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="label"
            name="X"
            domain={['auto', 'auto']}
            tick={chartTick}
            tickLine={false}
          />
          <YAxis
            type="number"
            dataKey="value"
            name="Y"
            domain={['auto', 'auto']}
            tick={chartTick}
            tickLine={false}
          />
          <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '4 3' }} />
          <Scatter data={points} fill="#636ee8" fillOpacity={0.8} stroke="#fff" />
        </ScatterChart>
      )
    default:
      return null
  }
}

function tooltipOffset(pointer: number, chartSize: number, tooltipSize: number) {
  const gap = 10
  return pointer + gap + tooltipSize <= chartSize
    ? pointer + gap
    : Math.max(0, pointer - gap - tooltipSize)
}

function RadialWidgetChart({ points }: { points: ChartPoint[] }) {
  const [position, setPosition] = useState<{ x: number; y: number }>()
  const data = useMemo(
    () => points.map((point, index) => ({ ...point, fill: colors[index % colors.length] })),
    [points],
  )

  function followPointer(_state: unknown, event: MouseEvent<SVGGraphicsElement>) {
    const chart = event.currentTarget
    const bounds = chart.getBoundingClientRect()
    const { clientWidth, clientHeight } = chart
    if (!bounds.width || !bounds.height) return

    const tooltip = chart.querySelector<HTMLElement>('.recharts-tooltip-wrapper')
    const x = ((event.clientX - bounds.left) * clientWidth) / bounds.width
    const y = ((event.clientY - bounds.top) * clientHeight) / bounds.height
    setPosition({
      x: tooltipOffset(x, clientWidth, tooltip?.offsetWidth ?? 0),
      y: tooltipOffset(y, clientHeight, tooltip?.offsetHeight ?? 0),
    })
  }

  return (
    <RadialBarChart
      data={data}
      innerRadius="30%"
      outerRadius="92%"
      startAngle={210}
      endAngle={-30}
      onMouseEnter={followPointer}
      onMouseMove={followPointer}
      onMouseLeave={() => setPosition(undefined)}
    >
      <PolarAngleAxis type="number" domain={[0, 'auto']} tick={false} axisLine={false} />
      <PolarRadiusAxis dataKey="label" type="category" tick={false} axisLine={false} />
      <RadialBar dataKey="value" cornerRadius={6} background={{ fill: '#eef1f6' }} />
      {/* Radial bars omit the anchor coordinate Recharts needs to position the tooltip. */}
      <Tooltip
        shared={false}
        isAnimationActive={false}
        contentStyle={tooltipStyle}
        wrapperStyle={
          position
            ? { transform: `translate(${position.x}px, ${position.y}px)` }
            : { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
        }
        formatter={(value, _name, item) => [value, String(item.payload?.label ?? 'Value')]}
      />
    </RadialBarChart>
  )
}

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
  const alignment: unknown = node?.attrs?.textAlign
  const style: CSSProperties | undefined =
    alignment === 'left' || alignment === 'center' || alignment === 'right' || alignment === 'justify'
      ? { textAlign: alignment }
      : undefined
  switch (node?.type) {
    case 'doc':
      return children
    case 'paragraph':
      return <p style={style}>{children}</p>
    case 'heading':
      return <h4 style={style}>{children}</h4>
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
