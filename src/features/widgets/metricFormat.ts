import type { MetricFormat } from './data'

export const metricCurrencies = ['USD', 'PHP', 'EUR', 'GBP', 'JPY']

export function createMetricFormatter(format?: MetricFormat, currency = 'USD', signed = false) {
  const options: Intl.NumberFormatOptions = { maximumFractionDigits: 2 }
  if (signed) options.signDisplay = 'exceptZero'
  if (format === 'currency') {
    options.style = 'currency'
    options.currency = metricCurrencies.includes(currency) ? currency : 'USD'
  } else if (format === 'compact') {
    options.notation = 'compact'
  } else if (format === 'percent' && !signed) {
    options.style = 'percent'
  }

  const numberFormat = new Intl.NumberFormat(undefined, options)
  return (value: number) => {
    if (format !== 'percent') return numberFormat.format(value)
    if (signed) return `${numberFormat.format(value)} pp`
    return numberFormat.format(value / 100)
  }
}
