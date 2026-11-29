import { HistoricalDataset } from '../types/analytics';

export function formatMetricValue(
  value: number,
  dataset: Pick<HistoricalDataset, 'unitPrefix' | 'unitSuffix'>,
  decimals?: number
): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const autoDecimals = decimals !== undefined ? decimals : abs >= 1000 ? 0 : abs >= 100 ? 1 : 2;
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: autoDecimals,
    maximumFractionDigits: autoDecimals,
  });
  const prefix = dataset.unitPrefix ?? '';
  const suffix = dataset.unitSuffix ?? '';
  if (value < 0 && prefix) {
    return `-${prefix}${Math.abs(value).toLocaleString('en-US', {
      minimumFractionDigits: autoDecimals,
      maximumFractionDigits: autoDecimals,
    })}${suffix}`;
  }
  return `${prefix}${formatted}${suffix}`;
}

export function formatCompactAxis(
  value: number,
  dataset: Pick<HistoricalDataset, 'unitPrefix' | 'unitSuffix'>
): string {
  if (!Number.isFinite(value)) return '';
  const prefix = dataset.unitPrefix ?? '';
  const suffix = dataset.unitSuffix ?? '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${prefix}${(value / 1_000_000).toFixed(1)}M${suffix}`;
  }
  if (abs >= 10_000) {
    return `${prefix}${(value / 1_000).toFixed(1)}k${suffix}`;
  }
  const decimals = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  return `${prefix}${value.toFixed(decimals)}${suffix}`;
}

export function formatSignedPct(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatPct(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals)}%`;
}
