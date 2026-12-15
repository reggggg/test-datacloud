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
import { createMetricFormatter } from './metricFormat'

const colors = ['#5a67e8', '#3bb8a4', '#f1b668', '#e37d8e', '#82a8e8', '#ad89da']
const chartMargin = { left: 0, top: 8, right: 6 }
const chartTick = { fill: '#66748a', fontSize: 10 }
const tooltipStyle = { border: '1px solid #e4e8f0', borderRadius: 8, fontSize: 12 }
const formatNumber = createMetricFormatter()

export const WidgetCard = memo(function WidgetCard({
  widget,
  actions,
}: {
  widget: Widget
  actions?: ReactNode
}) {
  const areaGradient = useId()
  const href = widget.ctaUrl ? safeUrl(widget.ctaUrl) : undefined
  const title = widget.title || 'Untitled widget'
  const points = useMemo(
    () => (widget.type === 'line' ? averageLinePoints(widget.points) : widget.points),
    [widget.points, widget.type],
  )
  const averaged = points.length < widget.points.length
  const { formatValue, formatChange } = useMemo(
    () => ({
      formatValue: createMetricFormatter(widget.metricFormat, widget.metricCurrency),
      formatChange: createMetricFormatter(widget.metricFormat, widget.metricCurrency, true),
    }),
    [widget.metricFormat, widget.metricCurrency],
  )
  const metricLabel = widget.metricLabel?.trim()
  return (
    <div className="ws-card-content">
      <div className="ws-card-body">
        <div className={actions ? 'ws-card-detail relative' : 'ws-card-detail'}>
          <h3 className={actions ? 'pe-9 break-words' : undefined}>{title}</h3>
          {actions && <div className="absolute -top-1 end-0">{actions}</div>}
          {widget.type === 'text' ? (
            <div className="ws-rich-text">{renderTextNode(widgetDocument(widget))}</div>
          ) : widget.text ? (
            <p>{widget.text}</p>
          ) : null}
        </div>
        {widget.type !== 'text' && (
          <div className="ws-chart">
            {!points.length ? (
              <div className="ws-chart-empty">
                Choose a data source to preview {widget.type === 'kpi' ? 'your KPI' : 'your chart'}.
              </div>
            ) : widget.type === 'kpi' ? (
              <KpiWidget
                points={points}
                formatValue={formatValue}
                formatChange={formatChange}
                label={metricLabel}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {renderChart(widget.type, points, areaGradient, formatValue, metricLabel, averaged)}
              </ResponsiveContainer>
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

type FormatValue = (value: number) => string

function displayValue(value: unknown, format: FormatValue) {
  return typeof value === 'number' ? format(value) : String(value ?? '')
}

function KpiWidget({
  points,
  formatValue,
  formatChange,
  label,
}: {
  points: ChartPoint[]
  formatValue: FormatValue
  formatChange: FormatValue
  label?: string
}) {
  const latest = points[points.length - 1]
  const previous = points[points.length - 2]
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="text-xs font-medium break-words text-slate-500">
        {label ? `${label} · ${latest.label}` : latest.label}
      </div>
      <strong className="text-3xl leading-none font-semibold break-words text-slate-900 tabular-nums">
        {formatValue(latest.value)}
      </strong>
      {previous && (
        <>
          <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
            <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700 tabular-nums">
              {formatChange(latest.value - previous.value)}
            </span>
            <span className="break-words text-slate-500">vs. {previous.label}</span>
          </div>
          <div className="min-h-12 flex-1" aria-label="KPI trend">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
                <XAxis hide dataKey="label" />
                <YAxis hide domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value) => displayValue(value, formatValue)}
                />
                <Line
                  dataKey="value"
                  name={label || 'Value'}
                  stroke="#636ee8"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}

function averageLinePoints(points: ChartPoint[]): ChartPoint[] {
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
  return Array.from(groups, ([label, { total, count }]) => ({ label, value: total / count }))
}

function renderChart(
  type: Widget['type'],
  points: ChartPoint[],
  areaGradient: string,
  formatValue: FormatValue,
  label: string | undefined,
  averaged: boolean,
) {
  const tooltipValue = (value: unknown) => displayValue(value, formatValue)
  switch (type) {
    case 'bar':
      return (
        <BarChart data={points} margin={chartMargin}>
          <CartesianGrid stroke="#eef1f6" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} />
          <YAxis
            width="auto"
            tick={{ fontSize: 10 }}
            tickLine={false}
            tickFormatter={formatValue}
          />
          <Tooltip formatter={tooltipValue} />
          <Bar dataKey="value" name={label || 'Value'} fill="#636ee8" radius={[5, 5, 0, 0]} />
        </BarChart>
      )
    case 'line':
      return (
        <LineChart data={points} margin={chartMargin}>
          <CartesianGrid stroke="#eef1f6" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} />
          <YAxis
            width="auto"
            tick={{ fontSize: 10 }}
            tickLine={false}
            tickFormatter={formatValue}
          />
          <Tooltip formatter={tooltipValue} />
          <Line
            dataKey="value"
            name={averaged ? (label ? `Average ${label}` : 'Average') : label || 'Value'}
            stroke="#636ee8"
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      )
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
          <YAxis
            width="auto"
            tick={chartTick}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatValue}
          />
          <Tooltip contentStyle={tooltipStyle} formatter={tooltipValue} />
          <Area
            type="monotone"
            dataKey="value"
            name={label || 'Value'}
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
          <Tooltip
            formatter={(value, name) => [tooltipValue(value), label ? `${name} · ${label}` : name]}
          />
        </PieChart>
      )
    case 'radial':
      return <RadialWidgetChart points={points} formatValue={formatValue} label={label} />
    case 'scatter':
      return (
        <ScatterChart margin={{ left: 0, top: 10, right: 16, bottom: 4 }}>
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
            width="auto"
            type="number"
            dataKey="value"
            name={label || 'Y'}
            domain={['auto', 'auto']}
            tick={chartTick}
            tickLine={false}
            tickFormatter={formatValue}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            cursor={{ strokeDasharray: '4 3' }}
            formatter={(value, _name, item) =>
              displayValue(value, item.dataKey === 'label' ? formatNumber : formatValue)
            }
          />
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

function RadialWidgetChart({
  points,
  formatValue,
  label,
}: {
  points: ChartPoint[]
  formatValue: FormatValue
  label?: string
}) {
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
        formatter={(value, _name, item) => {
          const name = String(item.payload?.label ?? 'Value')
          return [displayValue(value, formatValue), label ? `${name} · ${label}` : name]
        }}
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
