import { useDeferredValue, useMemo, useState } from 'react'
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
} from '@tanstack/react-table'
import * as Popover from '@radix-ui/react-popover'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import moment from 'moment'
import { Button } from '../../components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../components/ui/dialog'
import { Input } from '../../components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table'
import { chartNumber, type SourceTable } from './data'

const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 })
const isoDate = /^\d{4}-\d{2}-\d{2}(?:$|[T ]\d{2}:\d{2})/

function cellText(value: unknown) {
  if (value == null) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

function tableDate(value: unknown) {
  if (typeof value !== 'string' || !isoDate.test(value)) return
  const date = moment(value, moment.ISO_8601, true)
  return date.isValid() ? date : undefined
}

function formatCell(value: unknown, numeric: boolean) {
  const date = tableDate(value)
  if (date) {
    return date.format(String(value).length === 10 ? 'MM/DD/YYYY' : 'MM/DD/YYYY, HH:mm')
  }
  if (numeric) {
    if (typeof value === 'string' && /^[+-]?\d+$/.test(value.trim())) {
      return numberFormat.format(BigInt(value))
    }
    const number = chartNumber(value)
    if (Number.isFinite(number)) return numberFormat.format(number)
  }
  return cellText(value)
}

function matchesText(raw: unknown, value: string, numeric: boolean) {
  const term = value.toLowerCase().trim()
  return (
    cellText(raw).toLowerCase().includes(term) ||
    formatCell(raw, numeric).toLowerCase().includes(term)
  )
}

export default function WidgetDataDialog({
  title,
  table,
  onClose,
  restoreFocus,
}: {
  title: string
  table: SourceTable
  onClose: () => void
  restoreFocus: () => void
}) {
  const [rangeOpen, setRangeOpen] = useState(false)
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        className="max-w-5xl"
        onEscapeKeyDown={(event) => {
          if (!rangeOpen) return
          event.preventDefault()
          setRangeOpen(false)
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          restoreFocus()
        }}
      >
        <DialogTitle className="pr-9 text-lg font-semibold break-words">{title}</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-slate-600">
          Up to 200 source rows. Fields used by the chart are highlighted.
        </DialogDescription>
        <WidgetDataTable sourceTable={table} rangeOpen={rangeOpen} onRangeOpenChange={setRangeOpen} />
      </DialogContent>
    </Dialog>
  )
}

function WidgetDataTable({
  sourceTable,
  rangeOpen,
  onRangeOpenChange,
}: {
  sourceTable: SourceTable
  rangeOpen: boolean
  onRangeOpenChange: (open: boolean) => void
}) {
  const [search, setSearch] = useState('')
  const [selectedColumn, setSelectedColumn] = useState(
    sourceTable.valueKey ?? sourceTable.columns[0]?.key ?? '',
  )
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
  const query = useDeferredValue(search.trim())
  const columns = useMemo<ColumnDef<Record<string, unknown>>[]>(
    () => sourceTable.columns.map(({ key, label, numeric }) => {
      const dateColumn =
        !numeric &&
        sourceTable.rows.some((row) => tableDate(row[key])) &&
        sourceTable.rows.every((row) => row[key] == null || row[key] === '' || tableDate(row[key]))
      return {
        id: key,
        header: label,
        accessorFn: (row) => {
          if (dateColumn) return tableDate(row[key])?.valueOf()
          if (!numeric) return cellText(row[key])
          const value = chartNumber(row[key])
          return Number.isFinite(value) ? value : undefined
        },
        cell: ({ row }) => {
          const text = formatCell(row.original[key], numeric)
          return (
            <div className="ws-data-cell" title={text || undefined}>
              {text || '—'}
            </div>
          )
        },
        sortingFn: numeric || dateColumn ? 'basic' : 'alphanumeric',
        filterFn: numeric
          ? 'inNumberRange'
          : (row, id, value: string) => matchesText(row.original[id], value, false),
      }
    }),
    [sourceTable.columns, sourceTable.rows],
  )
  const numericFields = useMemo(
    () => new Set(sourceTable.columns.filter((column) => column.numeric).map((column) => column.key)),
    [sourceTable.columns],
  )
  const filterColumn = sourceTable.columns.find((column) => column.key === selectedColumn)
  const highlighted = useMemo(
    () => new Set(sourceTable.columns.filter((column) => column.highlighted).map((column) => column.key)),
    [sourceTable.columns],
  )
  const table = useReactTable({
    data: sourceTable.rows,
    columns,
    state: { globalFilter: query, columnFilters },
    onColumnFiltersChange: setColumnFilters,
    initialState: { pagination: { pageSize: 10 } },
    enableMultiSort: false,
    globalFilterFn: (row, columnId, value: string) =>
      matchesText(row.original[columnId], value, numericFields.has(columnId)),
    getColumnCanGlobalFilter: () => true,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })
  const rows = table.getRowModel().rows
  const rowCount = table.getFilteredRowModel().rows.length
  const { pageIndex, pageSize } = table.getState().pagination
  const hasFilters = Boolean(search || columnFilters.length)
  const activeColumn = table.getColumn(selectedColumn)
  const filterValue = activeColumn?.getFilterValue()
  const [minimum = '', maximum = ''] = Array.isArray(filterValue) ? filterValue : []

  return (
    <div className="mt-4 grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-40 flex-1">
          <span className="sr-only">Search rows</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <Input
            type="search"
            className="pl-9"
            placeholder="Search rows…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        {filterColumn && (
          <Popover.Root open={rangeOpen} onOpenChange={onRangeOpenChange}>
            <Popover.Trigger asChild>
              <Button
                type="button"
                variant="outline"
                className="ws-data-filter max-w-full border-slate-200 px-3 data-active:border-indigo-200 data-active:bg-indigo-50 data-active:text-indigo-700"
                data-active={columnFilters.length ? '' : undefined}
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                Filters
                {columnFilters.length > 0 && (
                  <span className="rounded-full bg-indigo-100 px-1.5 text-[10px] tabular-nums">
                    {columnFilters.length}
                  </span>
                )}
              </Button>
            </Popover.Trigger>
            <Popover.Content
              align="end"
              sideOffset={6}
              collisionPadding={12}
              aria-label="Column filters"
              className="z-[60] grid w-64 gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-lg"
            >
              <label className="grid gap-1 text-xs font-semibold text-slate-700">
                Column
                <span className="relative">
                  <select
                    className="h-10 w-full appearance-none truncate rounded-md border border-slate-200 bg-white px-3 pr-8 text-sm font-normal text-slate-800 focus-visible:border-indigo-400 focus-visible:ring-[3px] focus-visible:ring-indigo-100 focus-visible:outline-none"
                    value={selectedColumn}
                    onChange={(event) => setSelectedColumn(event.target.value)}
                  >
                    {sourceTable.columns.map(({ key, label }) => (
                      <option key={key} value={key}>{label}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                </span>
              </label>
              {filterColumn.numeric ? (
                <div className="grid grid-cols-2 gap-2">
                  <label className="grid gap-1 text-xs text-slate-600">
                    Min
                    <Input
                      type="number"
                      step="any"
                      value={minimum}
                      onChange={(event) => activeColumn?.setFilterValue([event.target.value, maximum])}
                    />
                  </label>
                  <label className="grid gap-1 text-xs text-slate-600">
                    Max
                    <Input
                      type="number"
                      step="any"
                      value={maximum}
                      onChange={(event) => activeColumn?.setFilterValue([minimum, event.target.value])}
                    />
                  </label>
                </div>
              ) : (
                <label className="grid gap-1 text-xs text-slate-600">
                  Contains
                  <Input
                    type="text"
                    value={typeof filterValue === 'string' ? filterValue : ''}
                    onChange={(event) => activeColumn?.setFilterValue(event.target.value || undefined)}
                  />
                </label>
              )}
            </Popover.Content>
          </Popover.Root>
        )}
      </div>
      {columnFilters.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Active column filters">
          {columnFilters.map(({ id }) => {
            const label = sourceTable.columns.find((column) => column.key === id)?.label ?? id
            return (
              <Button
                key={id}
                type="button"
                variant="ghost"
                className="ws-data-filter-chip min-h-6 gap-1 rounded-full bg-indigo-50 px-2 text-indigo-700 hover:bg-indigo-100"
                aria-label={`Remove filter for ${label}`}
                onClick={() => table.getColumn(id)?.setFilterValue(undefined)}
              >
                {label} <X size={12} aria-hidden="true" />
              </Button>
            )
          })}
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <Table className="ws-data-table" aria-label="Chart data">
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted()
                  const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown
                  return (
                    <TableHead
                      key={header.id}
                      scope="col"
                      data-chart-field={highlighted.has(header.column.id) || undefined}
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                    >
                      <Button
                        type="button"
                        variant="link"
                        className="ws-data-sort"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {highlighted.has(header.column.id) && <span className="sr-only"> (chart field)</span>}
                        <Icon size={13} aria-hidden="true" />
                      </Button>
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length ? (
              rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id} data-chart-field={highlighted.has(cell.column.id) || undefined}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length}>
                  <div className="mx-auto grid max-w-xs justify-items-center gap-2 px-4 py-9 text-center">
                    <Search className="size-5 text-slate-400" aria-hidden="true" />
                    <span className="font-semibold text-slate-800">No matching rows</span>
                    <span className="text-xs text-slate-500">
                      {hasFilters ? 'Try a different search or adjust your filters.' : 'This source returned no rows.'}
                    </span>
                  </div>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-600" role="status">
          {rowCount
            ? `${pageIndex * pageSize + 1}–${Math.min((pageIndex + 1) * pageSize, rowCount)} of ${rowCount} rows`
            : '0 rows'}
        </span>
        <div className="flex items-center gap-1.5">
          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              className="ws-data-clear"
              onClick={() => {
                setSearch('')
                table.resetColumnFilters()
              }}
            >
              Clear filters
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Previous page"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-8"
            aria-label="Next page"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  )
}
