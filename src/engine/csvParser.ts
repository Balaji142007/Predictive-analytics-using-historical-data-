import { DataPoint, ForecastOutput, Frequency, HistoricalDataset } from '../types/analytics';

export interface ParsedTablePreview {
  headers: string[];
  rows: string[][];
  numericColumns: number[];
  suggestedDateCol: number;
  suggestedValueCol: number;
  suggestedFrequency: Frequency;
  error?: string;
}

function cleanNumericString(raw: string): number {
  const cleaned = raw.trim().replace(/^["']|["']$/g, '').replace(/[$,€£%\s,]/g, '');
  if (!cleaned) return NaN;
  return Number(cleaned);
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectFrequencyFromLabels(labels: string[]): Frequency {
  const sample = labels.slice(0, 6);
  if (sample.some((s) => /Q[1-4]/i.test(s))) return 'quarterly';
  if (sample.some((s) => /W\d{1,2}/i.test(s))) return 'weekly';
  if (sample.every((s) => /^\d{4}-\d{2}-\d{2}/.test(s))) {
    const d0 = Date.parse(sample[0]);
    const d1 = Date.parse(sample[1] ?? '');
    if (!Number.isNaN(d0) && !Number.isNaN(d1)) {
      const diffDays = Math.abs(d1 - d0) / 86_400_000;
      if (diffDays <= 2) return 'daily';
      if (diffDays <= 10) return 'weekly';
      if (diffDays >= 75) return 'quarterly';
    }
  }
  return 'monthly';
}

export function parseCsvOrJson(rawText: string): ParsedTablePreview {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      headers: [],
      rows: [],
      numericColumns: [],
      suggestedDateCol: 0,
      suggestedValueCol: 1,
      suggestedFrequency: 'monthly',
      error: 'Input is empty. Paste CSV rows or upload a file.',
    };
  }

  // Try JSON array of objects first
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed) && parsed.length >= 4 && typeof parsed[0] === 'object') {
        const headers = Object.keys(parsed[0]);
        const rows = parsed.map((obj: Record<string, unknown>) =>
          headers.map((h) => String(obj[h] ?? ''))
        );
        return analyzeTabularData(headers, rows);
      }
    } catch {
      return {
        headers: [],
        rows: [],
        numericColumns: [],
        suggestedDateCol: 0,
        suggestedValueCol: 1,
        suggestedFrequency: 'monthly',
        error: 'Invalid JSON format. Provide a JSON array of objects with date and numeric fields.',
      };
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 5) {
    return {
      headers: [],
      rows: [],
      numericColumns: [],
      suggestedDateCol: 0,
      suggestedValueCol: 1,
      suggestedFrequency: 'monthly',
      error: 'Provide at least 1 header row and 4 historical data rows for forecasting.',
    };
  }

  // Detect delimiter (comma, tab, or semicolon)
  const firstLine = lines[0];
  const delimiter =
    firstLine.includes('\t')
      ? '\t'
      : firstLine.split(';').length > firstLine.split(',').length
        ? ';'
        : ',';

  const parsedLines = lines.map((l) => splitCsvLine(l, delimiter));
  const firstRowNumericRatio =
    parsedLines[0].filter((c) => !Number.isNaN(cleanNumericString(c))).length /
    Math.max(1, parsedLines[0].length);

  const hasHeader = firstRowNumericRatio < 0.6;
  const headers = hasHeader
    ? parsedLines[0].map((h, i) => h || `Column ${i + 1}`)
    : parsedLines[0].map((_, i) => (i === 0 ? 'Period' : `Metric ${i}`));

  const rows = hasHeader ? parsedLines.slice(1) : parsedLines;
  return analyzeTabularData(headers, rows);
}

function analyzeTabularData(headers: string[], rows: string[][]): ParsedTablePreview {
  const numericColumns: number[] = [];

  for (let col = 0; col < headers.length; col++) {
    let validCount = 0;
    for (const row of rows) {
      const val = cleanNumericString(row[col] ?? '');
      if (Number.isFinite(val)) validCount++;
    }
    if (validCount >= Math.max(4, rows.length * 0.7)) {
      numericColumns.push(col);
    }
  }

  if (numericColumns.length === 0) {
    return {
      headers,
      rows,
      numericColumns: [],
      suggestedDateCol: 0,
      suggestedValueCol: 0,
      suggestedFrequency: 'monthly',
      error: 'No numeric series column detected. Ensure at least one column contains numbers.',
    };
  }

  const dateColHint = headers.findIndex((h) =>
    /date|period|month|quarter|week|time|year/i.test(h)
  );
  const suggestedDateCol = dateColHint >= 0 ? dateColHint : 0;
  const suggestedValueCol =
    numericColumns.find((c) => c !== suggestedDateCol) ?? numericColumns[0];

  const dateLabels = rows.map((r) => r[suggestedDateCol] ?? '');
  const suggestedFrequency = detectFrequencyFromLabels(dateLabels);

  return {
    headers,
    rows,
    numericColumns,
    suggestedDateCol,
    suggestedValueCol,
    suggestedFrequency,
  };
}

export function buildDatasetFromPreview(
  preview: ParsedTablePreview,
  options: {
    name: string;
    dateCol: number;
    valueCol: number;
    frequency: Frequency;
    unitPrefix?: string;
    unitSuffix?: string;
  }
): HistoricalDataset {
  const points: DataPoint[] = [];

  preview.rows.forEach((row, idx) => {
    const rawDate = (row[options.dateCol] ?? `P${idx + 1}`).trim();
    const val = cleanNumericString(row[options.valueCol] ?? '');
    if (Number.isFinite(val)) {
      points.push({
        id: `custom-${idx}-${Date.now()}`,
        date: rawDate,
        label: rawDate.length > 10 ? rawDate.slice(0, 10) : rawDate,
        value: val,
      });
    }
  });

  const seasonLength =
    options.frequency === 'monthly'
      ? 12
      : options.frequency === 'quarterly'
        ? 4
        : options.frequency === 'weekly'
          ? 13
          : 7;

  return {
    id: `custom-${Date.now()}`,
    name: options.name.trim() || preview.headers[options.valueCol] || 'Imported Series',
    category: 'Imported Dataset',
    description: `${points.length} ${options.frequency} observations imported for "${preview.headers[options.valueCol] ?? 'Metric'}".`,
    unit: preview.headers[options.valueCol] ?? 'Value',
    unitPrefix: options.unitPrefix || undefined,
    unitSuffix: options.unitSuffix || undefined,
    frequency: options.frequency,
    seasonLength,
    isCustom: true,
    points,
  };
}

export function exportForecastCsv(
  dataset: HistoricalDataset,
  output: ForecastOutput,
  confidenceLevel: number
): void {
  const lines: string[] = [
    `Period,Type,Actual,Fitted_or_Forecast,Lower_${confidenceLevel}CI,Upper_${confidenceLevel}CI,Residual,Anomaly_ZScore`,
  ];

  dataset.points.forEach((pt, idx) => {
    const fitted = output.fitted[idx];
    const decomp = output.decomposition[idx];
    const residual = decomp?.residual ?? pt.value - fitted;
    const zScore = decomp?.zScore ?? 0;
    lines.push(
      [
        `"${pt.date}"`,
        'Historical',
        pt.value.toFixed(4),
        fitted.toFixed(4),
        '',
        '',
        residual.toFixed(4),
        zScore.toFixed(2),
      ].join(',')
    );
  });

  output.forecast.forEach((fp) => {
    lines.push(
      [
        `"${fp.date}"`,
        'Forecast',
        '',
        fp.value.toFixed(4),
        fp.lower.toFixed(4),
        fp.upper.toFixed(4),
        '',
        '',
      ].join(',')
    );
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${dataset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-forecast.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const SAMPLE_CSV_TEMPLATE = `Date,Revenue_USD_k,Orders
2024-01,182.4,1420
2024-02,190.8,1485
2024-03,214.2,1650
2024-04,225.6,1740
2024-05,238.1,1825
2024-06,246.5,1910
2024-07,239.0,1850
2024-08,252.4,1960
2024-09,264.8,2045
2024-10,278.5,2160
2024-11,318.2,2480
2024-12,374.6,2910
2025-01,212.5,1630
2025-02,224.0,1720
2025-03,249.4,1920
2025-04,262.8,2010
2025-05,277.3,2130
2025-06,289.2,2225
2025-07,281.6,2165
2025-08,298.4,2290
2025-09,312.0,2405
2025-10,329.6,2540
2025-11,376.4,2910
2025-12,442.8,3420`;
