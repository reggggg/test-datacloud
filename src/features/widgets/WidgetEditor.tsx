import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  BarChart3,
  ChartArea,
  ChartNoAxesCombined,
  ChartScatter,
  CircleGauge,
  EyeOff,
  FileText,
  LineChart,
  LocateFixed,
  MousePointerClick,
  PieChart,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select'
import { Textarea } from '../../components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../../components/ui/tooltip'
import { errorMessage } from '../../lib/errors'
import { LoadingStatus } from '../../components/LoadingStatus'
import {
  ChartDataError,
  chartNumber,
  loadPoints,
  metricFormats,
  numericColumnTypes,
  periodOrder,
  sourceRows,
  type Column,
  type Widget,
} from './data'
import { validateWidget, type WidgetErrors, type WidgetField } from './validation'
import { metricCurrencies } from './metricFormat'

const WidgetTextEditor = lazy(() => import('./WidgetTextEditor'))
const formatLabels = {
  number: 'Number',
  compact: 'Compact number',
  currency: 'Currency',
  percent: 'Percentage',
}

const contentTypes = [
  { value: 'text', label: 'Text', icon: FileText },
  { value: 'bar', label: 'Bar chart', icon: BarChart3 },
  { value: 'line', label: 'Line chart', icon: LineChart },
  { value: 'area', label: 'Area chart', icon: ChartArea },
  { value: 'pie', label: 'Pie chart', icon: PieChart },
  { value: 'radial', label: 'Radial bar chart', icon: CircleGauge },
  { value: 'scatter', label: 'Scatter plot', icon: ChartScatter },
  { value: 'kpi', label: 'KPI with sparkline', icon: ChartNoAxesCombined },
] as const

const periodColumnTypes = [
  ...numericColumnTypes,
  'date',
  'timestamp without time zone',
  'timestamp with time zone',
]

export function WidgetEditor({
  widget,
  pageId,
  userId,
  columns,
  sourcesLoading,
  sourceError,
  onRetrySources,
  validationRevision,
  externalErrors,
  onChange,
  onShowWidget,
  onClose,
}: {
  widget: Widget
  pageId: string
  userId?: string
  columns: Column[]
  sourcesLoading: boolean
  sourceError: string
  onRetrySources: () => void
  validationRevision: number
  externalErrors: WidgetErrors
  onChange: (update: Widget | ((current: Widget) => Widget)) => void
  onShowWidget: () => void
  onClose: () => void
}) {
  const [jsonFields, setJsonFields] = useState<{ all: string[]; numeric: string[]; period: string[] }>({
    all: [],
    numeric: [],
    period: [],
  })
  const [touched, setTouched] = useState<Partial<Record<WidgetField, boolean>>>({})
  const [requestErrors, setRequestErrors] = useState<WidgetErrors>({})
  const [loading, setLoading] = useState(false)
  const [tab, setTab] = useState('content')
  const editorRef = useRef<HTMLElement>(null)
  const externalErrorField = Object.keys(externalErrors)[0]
  const validationErrors = validateWidget(widget)
  const validateAll = validationRevision > 0
  function fieldError(field: WidgetField) {
    return (
      requestErrors[field] ||
      externalErrors[field] ||
      (field === 'table' ? sourceError : '') ||
      (validateAll || touched[field] ? validationErrors[field] : undefined)
    )
  }
  function touch(...fields: WidgetField[]) {
    setTouched((current) => ({
      ...current,
      ...Object.fromEntries(fields.map((field) => [field, true])),
    }))
  }
  const tables = [...new Set(columns.map((column) => column.table_name))]
  const tableColumns = columns.filter((column) => column.table_name === widget.source.table)
  const jsonColumns = tableColumns.filter((column) => ['json', 'jsonb'].includes(column.data_type))
  const allFields = widget.source.jsonColumn
    ? jsonFields.all
    : tableColumns
        .filter((column) => !['json', 'jsonb'].includes(column.data_type))
        .map((column) => column.column_name)
  const numericFields = widget.source.jsonColumn
    ? jsonFields.numeric
    : tableColumns
        .filter((column) => numericColumnTypes.includes(column.data_type))
        .map((column) => column.column_name)
  const isScatter = widget.type === 'scatter'
  const isKpi = widget.type === 'kpi'
  const periodFields = widget.source.jsonColumn
    ? jsonFields.period
    : tableColumns
        .filter((column) => periodColumnTypes.includes(column.data_type))
        .map((column) => column.column_name)
  const labelFields = isKpi ? periodFields : isScatter ? numericFields : allFields
  const valueFields = isKpi || isScatter ? numericFields : allFields
  const showValidationTab = useEffectEvent(() => {
    const firstError =
      externalErrorField ||
      (['title', 'table', 'jsonColumn', 'label', 'value', 'ctaLabel', 'ctaUrl'] as const).find(
        (field) => validationErrors[field],
      )
    setTab(firstError === 'ctaLabel' || firstError === 'ctaUrl' ? 'action' : 'content')
  })
  useEffect(() => {
    if (!validationRevision && !externalErrorField) return
    showValidationTab()
    const frame = requestAnimationFrame(() =>
      editorRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
    )
    return () => cancelAnimationFrame(frame)
  }, [validationRevision, externalErrorField])
  const { table, jsonColumn } = widget.source
  useEffect(() => {
    let active = true
    setJsonFields({ all: [], numeric: [], period: [] })
    if (!table || !jsonColumn) return
    sourceRows({ table, jsonColumn, label: '', value: '' })
      .then((rows) => {
        if (!active) return
        const entries = rows.flatMap((row) => Object.entries(row))
        setJsonFields({
          all: [...new Set(entries.map(([key]) => key))],
          numeric: [
            ...new Set(
              entries.filter(([, value]) => Number.isFinite(chartNumber(value))).map(([key]) => key),
            ),
          ],
          period: [
            ...new Set(
              entries.filter(([, value]) => Number.isFinite(periodOrder(value))).map(([key]) => key),
            ),
          ],
        })
      })
      .catch((failure) => {
        if (active)
          setRequestErrors({ jsonColumn: errorMessage(failure, 'Could not read JSON data.') })
      })
    return () => {
      active = false
    }
  }, [table, jsonColumn])

  function updateSource(values: Partial<Widget['source']>) {
    setRequestErrors({})
    onChange({ ...widget, source: { ...widget.source, ...values }, points: [] })
  }
  function changeType(type: Widget['type']) {
    if (widget.type === type) return
    setRequestErrors({})
    const source = widget.source
    const applicableLabels = type === 'kpi' ? periodFields : numericFields
    onChange({
      ...widget,
      type,
      points: [],
      source:
        type === 'scatter' || type === 'kpi'
          ? {
              ...source,
              label: applicableLabels.includes(source.label) ? source.label : '',
              value: numericFields.includes(source.value) ? source.value : '',
            }
          : source,
    })
  }
  async function preview() {
    touch('table', 'label', 'value')
    setRequestErrors({})
    if (validationErrors.table || validationErrors.label || validationErrors.value) return
    setLoading(true)
    try {
      const points = await loadPoints(widget)
      onChange((current) =>
        current.type === widget.type && current.source === widget.source
          ? { ...current, points }
          : current,
      )
    } catch (failure) {
      setRequestErrors({
        [failure instanceof ChartDataError ? failure.field : 'table']: errorMessage(
          failure,
          'Could not load chart data.',
        ),
      })
    } finally {
      setLoading(false)
    }
  }
  return (
    <aside ref={editorRef} className="ws-editor" aria-label="Widget settings">
      <div className="ws-editor-head gap-2">
        <div>
          <span>WIDGET SETTINGS</span>
          <h2>{widget.title.trim() || 'Untitled widget'}</h2>
          <Button variant="ghost" className="ws-show-widget" onClick={onShowWidget}>
            <LocateFixed size={14} />
            Show widget
          </Button>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="ws-draft-only min-h-6 gap-1 rounded-md px-1.5 py-0 text-slate-500 aria-pressed:bg-yellow-100 aria-pressed:text-yellow-900"
                  aria-pressed={Boolean(widget.draftOnly)}
                  onClick={() =>
                    onChange((current) => ({
                      ...current,
                      draftOnly: current.draftOnly ? undefined : true,
                    }))
                  }
                >
                  <EyeOff size={12} aria-hidden="true" />
                  Draft only
                </Button>
              </TooltipTrigger>
              <TooltipContent>Keep this widget in Studio when the page is published.</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <Button
            variant="ghost"
            size="icon"
            className="ws-icon"
            onClick={onClose}
            aria-label="Close widget settings"
          >
            <X size={17} />
          </Button>
        </div>
      </div>
      <div className="ws-editor-body">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="ws-settings-tabs" aria-label="Widget settings sections">
            <TabsTrigger value="content">
              <SlidersHorizontal size={14} /> Content
            </TabsTrigger>
            <TabsTrigger value="action">
              <MousePointerClick size={14} /> Button{' '}
              {(fieldError('ctaLabel') || fieldError('ctaUrl')) && (
                <span className="ws-tab-error" aria-label="Has errors" />
              )}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="content">
            <p className="ws-editor-intro">Choose what appears in this widget.</p>
            <label htmlFor="ws-widget-title">Header text</label>
            <Input
              id="ws-widget-title"
              value={widget.title}
              maxLength={100}
              onBlur={() => touch('title')}
              onChange={(e) => onChange({ ...widget, title: e.target.value })}
              placeholder="Widget title"
              aria-invalid={Boolean(fieldError('title'))}
              aria-describedby={fieldError('title') ? 'ws-title-error' : undefined}
            />
            <FieldError id="ws-title-error" message={fieldError('title')} />
            <div className="ws-field-label" id="ws-content-type-label">
              Content type
            </div>
            <TooltipProvider delayDuration={150}>
              <div
                className="ws-content-types"
                role="group"
                aria-labelledby="ws-content-type-label"
              >
                {contentTypes.map(({ value, label, icon: Icon }) => (
                  <Tooltip key={value}>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="ws-content-type"
                        aria-label={label}
                        aria-pressed={widget.type === value}
                        disabled={loading}
                        onClick={() => changeType(value)}
                      >
                        <Icon size={19} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{label}</TooltipContent>
                  </Tooltip>
                ))}
              </div>
            </TooltipProvider>
            <p className="ws-content-type-current">
              {contentTypes.find((item) => item.value === widget.type)?.label}
            </p>
            {widget.type === 'text' ? (
              <Suspense
                fallback={<LoadingStatus className="ws-hint" label="Loading text editor…" />}
              >
                <WidgetTextEditor
                  widget={widget}
                  pageId={pageId}
                  userId={userId}
                  onChange={onChange}
                />
              </Suspense>
            ) : (
              <>
                <label htmlFor="ws-widget-body">{isKpi ? 'KPI description' : 'Chart description'}</label>
                <Textarea
                  id="ws-widget-body"
                  value={widget.text}
                  maxLength={1000}
                  onChange={(e) => onChange({ ...widget, text: e.target.value })}
                  rows={3}
                  placeholder="Add a short description"
                />
              </>
            )}
            {widget.type !== 'text' && (
              <div className="ws-source">
                <div className="ws-section-title">METRIC DISPLAY</div>
                <label htmlFor="ws-metric-format">
                  {widget.type === 'scatter' ? 'Y-axis format' : 'Value format'}
                </label>
                <Select
                  value={widget.metricFormat ?? 'number'}
                  onValueChange={(value) => {
                    const metricFormat = metricFormats.find((format) => format === value)
                    if (metricFormat)
                      onChange({
                        ...widget,
                        metricFormat: metricFormat === 'number' ? undefined : metricFormat,
                      })
                  }}
                >
                  <SelectTrigger id="ws-metric-format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="ws-settings-select">
                    {metricFormats.map((format) => (
                      <SelectItem key={format} value={format}>
                        {formatLabels[format]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {widget.metricFormat === 'currency' && (
                  <>
                    <label htmlFor="ws-metric-currency">Currency</label>
                    <Select
                      value={widget.metricCurrency ?? 'USD'}
                      onValueChange={(metricCurrency) => onChange({ ...widget, metricCurrency })}
                    >
                      <SelectTrigger id="ws-metric-currency">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="ws-settings-select">
                        {metricCurrencies.map((currency) => (
                          <SelectItem key={currency} value={currency}>
                            {currency}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </>
                )}
                {widget.metricFormat === 'percent' && (
                  <p className="ws-hint">A source value of 12 displays as 12%.</p>
                )}
                <label htmlFor="ws-metric-label">Metric label</label>
                <Input
                  id="ws-metric-label"
                  value={widget.metricLabel ?? ''}
                  maxLength={60}
                  placeholder="Optional, e.g. Revenue"
                  onChange={(event) =>
                    onChange({ ...widget, metricLabel: event.target.value || undefined })
                  }
                />
                <div className="ws-section-title">CHART DATA</div>
                <label htmlFor="ws-source-table">Supabase table</label>
                <Select
                  value={widget.source.table}
                  disabled={sourcesLoading || loading}
                  onValueChange={(value) =>
                    updateSource({ table: value, jsonColumn: '', label: '', value: '' })
                  }
                >
                  <SelectTrigger
                    id="ws-source-table"
                    onBlur={() => touch('table')}
                    aria-invalid={Boolean(fieldError('table'))}
                    aria-describedby={fieldError('table') ? 'ws-table-error' : undefined}
                  >
                    <SelectValue
                      placeholder={sourcesLoading ? 'Loading tables…' : 'Select a table'}
                    />
                  </SelectTrigger>
                  <SelectContent className="ws-settings-select">
                    {tables.map((table) => (
                      <SelectItem key={table} value={table}>
                        {table}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError id="ws-table-error" message={fieldError('table')} />
                {sourceError && (
                  <button type="button" className="ws-retry" onClick={onRetrySources}>
                    Retry loading tables
                  </button>
                )}
                {widget.source.table && (
                  <>
                    <label htmlFor="ws-source-format">Data format</label>
                    <Select
                      disabled={loading}
                      value={
                        widget.source.jsonColumn ? `json:${widget.source.jsonColumn}` : 'columns'
                      }
                      onValueChange={(value) =>
                        updateSource({
                          jsonColumn: value === 'columns' ? '' : value.slice(5),
                          label: '',
                          value: '',
                        })
                      }
                    >
                      <SelectTrigger
                        id="ws-source-format"
                        aria-invalid={Boolean(fieldError('jsonColumn'))}
                        aria-describedby={fieldError('jsonColumn') ? 'ws-format-error' : undefined}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="ws-settings-select">
                        <SelectItem value="columns">Table columns</SelectItem>
                        {jsonColumns.map((column) => (
                          <SelectItem key={column.column_name} value={`json:${column.column_name}`}>
                            JSON: {column.column_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError id="ws-format-error" message={fieldError('jsonColumn')} />
                    <label htmlFor="ws-source-label">
                      {isKpi ? 'Period field' : isScatter ? 'X-axis field' : 'Label field'}
                    </label>
                    <Select
                      value={widget.source.label}
                      disabled={loading}
                      onValueChange={(value) => updateSource({ label: value })}
                    >
                      <SelectTrigger
                        id="ws-source-label"
                        onBlur={() => touch('label')}
                        aria-invalid={Boolean(fieldError('label'))}
                        aria-describedby={fieldError('label') ? 'ws-label-error' : undefined}
                      >
                        <SelectValue
                          placeholder={
                            isKpi
                              ? 'Select date or number'
                              : isScatter
                                ? 'Select numeric field'
                                : 'Select field'
                          }
                        />
                      </SelectTrigger>
                      <SelectContent className="ws-settings-select">
                        {labelFields.map((field) => (
                          <SelectItem key={field} value={field}>
                            {field}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError id="ws-label-error" message={fieldError('label')} />
                    <label htmlFor="ws-source-value">
                      {isScatter ? 'Y-axis field' : 'Value field'}
                    </label>
                    <Select
                      value={widget.source.value}
                      disabled={loading}
                      onValueChange={(value) => updateSource({ value })}
                    >
                      <SelectTrigger
                        id="ws-source-value"
                        onBlur={() => touch('value')}
                        aria-invalid={Boolean(fieldError('value'))}
                        aria-describedby={fieldError('value') ? 'ws-value-error' : undefined}
                      >
                        <SelectValue placeholder="Select numeric field" />
                      </SelectTrigger>
                      <SelectContent className="ws-settings-select">
                        {valueFields.map((field) => (
                          <SelectItem key={field} value={field}>
                            {field}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError id="ws-value-error" message={fieldError('value')} />
                    <Button
                      variant="outline"
                      className="ws-preview"
                      onClick={() => void preview()}
                      loading={loading}
                    >
                      {loading ? 'Loading…' : isKpi ? 'Load KPI preview' : 'Load chart preview'}
                    </Button>
                    <p className="ws-hint">
                      {widget.type === 'line' && 'Values with the same label are averaged. '}
                      {isKpi && 'Repeated periods are averaged. '}
                      Uses up to 200 source rows. Publishing saves a snapshot of these values.
                    </p>
                  </>
                )}
              </div>
            )}
          </TabsContent>
          <TabsContent value="action">
            <p className="ws-editor-intro">Add an optional button to the widget footer.</p>
            <label htmlFor="ws-cta-label">Button label</label>
            <Input
              id="ws-cta-label"
              value={widget.ctaLabel}
              maxLength={80}
              onBlur={() => touch('ctaLabel', 'ctaUrl')}
              onChange={(e) => onChange({ ...widget, ctaLabel: e.target.value })}
              placeholder="Learn more"
              aria-invalid={Boolean(fieldError('ctaLabel'))}
              aria-describedby={fieldError('ctaLabel') ? 'ws-cta-label-error' : undefined}
            />
            <FieldError id="ws-cta-label-error" message={fieldError('ctaLabel')} />
            <label htmlFor="ws-cta-link">Button link</label>
            <Input
              id="ws-cta-link"
              value={widget.ctaUrl}
              onBlur={() => touch('ctaLabel', 'ctaUrl')}
              onChange={(e) => onChange({ ...widget, ctaUrl: e.target.value })}
              placeholder="https://example.com"
              aria-invalid={Boolean(fieldError('ctaUrl'))}
              aria-describedby={fieldError('ctaUrl') ? 'ws-cta-link-error' : undefined}
            />
            <FieldError id="ws-cta-link-error" message={fieldError('ctaUrl')} />
          </TabsContent>
        </Tabs>
      </div>
    </aside>
  )
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="ws-field-error" role="alert">
      {message}
    </p>
  ) : null
}
