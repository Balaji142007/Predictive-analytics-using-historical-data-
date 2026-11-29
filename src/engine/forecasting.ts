import {
  AccuracyMetrics,
  AnomalyRecord,
  ConfidenceLevel,
  DataPoint,
  DecompositionPoint,
  ForecastOutput,
  ForecastPoint,
  Frequency,
  HistoricalDataset,
  HoldoutPoint,
  ModelComparisonRow,
  ModelParameters,
  ModelType,
  ScenarioConfig,
  ScenarioPoint,
} from '../types/analytics';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const MODEL_METADATA: Record<
  ModelType,
  { name: string; shortName: string; summary: string; usesSeasonality: boolean }
> = {
  'holt-winters-additive': {
    name: 'Holt-Winters (Additive)',
    shortName: 'HW Additive',
    summary: 'Triple exponential smoothing for series with trend and constant-amplitude seasonal cycles.',
    usesSeasonality: true,
  },
  'holt-winters-multiplicative': {
    name: 'Holt-Winters (Multiplicative)',
    shortName: 'HW Multiplicative',
    summary: 'Triple exponential smoothing when seasonal swings scale proportionally with the trend.',
    usesSeasonality: true,
  },
  'holt-linear': {
    name: "Holt's Damped Trend",
    shortName: 'Damped Trend',
    summary: 'Double exponential smoothing capturing level and damped linear momentum without fixed cycles.',
    usesSeasonality: false,
  },
  'seasonal-regression': {
    name: 'Seasonal Trend Regression',
    shortName: 'Seasonal OLS',
    summary: 'Ordinary least-squares polynomial trend paired with periodic seasonal offset estimation.',
    usesSeasonality: true,
  },
  'weighted-moving-average': {
    name: 'Weighted Moving Average',
    shortName: 'WMA + Drift',
    summary: 'Linearly weighted recent-window average with historical drift for conservative baselines.',
    usesSeasonality: false,
  },
};

const Z_MULTIPLIER: Record<ConfidenceLevel, number> = {
  80: 1.2816,
  90: 1.6449,
  95: 1.96,
};

/** Generate future date strings and display labels continuing from the last historical observation. */
export function generateFuturePeriods(
  lastPoint: DataPoint,
  frequency: Frequency,
  horizon: number
): Array<{ date: string; label: string }> {
  const results: Array<{ date: string; label: string }> = [];

  if (frequency === 'monthly') {
    const match = /^(\d{4})-(\d{2})/.exec(lastPoint.date);
    if (match) {
      let year = parseInt(match[1], 10);
      let month = parseInt(match[2], 10) - 1;
      for (let h = 1; h <= horizon; h++) {
        const total = year * 12 + month + h;
        const y = Math.floor(total / 12);
        const m = total % 12;
        const mm = String(m + 1).padStart(2, '0');
        results.push({ date: `${y}-${mm}`, label: `${MONTHS[m]} ${String(y).slice(2)}` });
      }
      return results;
    }
  }

  if (frequency === 'quarterly') {
    const match = /^(\d{4})-Q([1-4])/i.exec(lastPoint.date);
    if (match) {
      const year = parseInt(match[1], 10);
      const q = parseInt(match[2], 10) - 1;
      for (let h = 1; h <= horizon; h++) {
        const total = year * 4 + q + h;
        const y = Math.floor(total / 4);
        const nq = (total % 4) + 1;
        results.push({ date: `${y}-Q${nq}`, label: `Q${nq} '${String(y).slice(2)}` });
      }
      return results;
    }
  }

  if (frequency === 'weekly') {
    const match = /^(\d{4})-W(\d{1,2})/i.exec(lastPoint.date);
    if (match) {
      const year = parseInt(match[1], 10);
      const week = parseInt(match[2], 10) - 1;
      for (let h = 1; h <= horizon; h++) {
        const total = year * 52 + week + h;
        const y = Math.floor(total / 52);
        const w = (total % 52) + 1;
        const ww = String(w).padStart(2, '0');
        results.push({ date: `${y}-W${ww}`, label: `W${ww} '${String(y).slice(2)}` });
      }
      return results;
    }
  }

  if (frequency === 'daily') {
    const parsed = Date.parse(lastPoint.date);
    if (!Number.isNaN(parsed)) {
      const base = new Date(parsed);
      for (let h = 1; h <= horizon; h++) {
        const d = new Date(base.getTime() + h * 86_400_000);
        const iso = d.toISOString().slice(0, 10);
        results.push({
          date: iso,
          label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`,
        });
      }
      return results;
    }
  }

  // Fallback numeric step labels
  for (let h = 1; h <= horizon; h++) {
    results.push({ date: `T+${h}`, label: `T+${h}` });
  }
  return results;
}

interface RawModelFit {
  fitted: number[];
  forecastValues: number[];
  residualStd: number;
}

function computeResidualStd(actuals: number[], fitted: number[]): number {
  const n = actuals.length;
  if (n <= 2) return 0;
  let sumSq = 0;
  let count = 0;
  // Skip first observation where initialization error is zero
  for (let i = 1; i < n; i++) {
    const err = actuals[i] - fitted[i];
    if (Number.isFinite(err)) {
      sumSq += err * err;
      count++;
    }
  }
  if (count <= 1) return 0;
  return Math.sqrt(sumSq / (count - 1));
}

function runHoltWintersAdditive(
  values: number[],
  seasonLength: number,
  horizon: number,
  alpha: number,
  beta: number,
  gamma: number,
  damping: number
): RawModelFit {
  const n = values.length;
  const m = Math.max(2, Math.min(seasonLength, Math.floor(n / 2)));

  if (n < m * 2) {
    return runHoltLinear(values, horizon, alpha, beta, damping);
  }

  // Initial level = mean of first season
  let level = values.slice(0, m).reduce((s, v) => s + v, 0) / m;

  // Initial trend = average slope between first two seasons
  let trendSum = 0;
  for (let i = 0; i < m; i++) {
    trendSum += (values[m + i] - values[i]) / m;
  }
  let trend = trendSum / m;

  // Initial seasonal indices
  const seasonal = new Array<number>(m);
  for (let i = 0; i < m; i++) {
    seasonal[i] = values[i] - level;
  }

  const fitted: number[] = new Array(n);
  for (let t = 0; t < n; t++) {
    const sIdx = t % m;
    const pred = level + damping * trend + seasonal[sIdx];
    fitted[t] = t === 0 ? values[0] : pred;

    const prevLevel = level;
    const prevTrend = trend;
    const prevSeasonal = seasonal[sIdx];

    level = alpha * (values[t] - prevSeasonal) + (1 - alpha) * (prevLevel + damping * prevTrend);
    trend = beta * (level - prevLevel) + (1 - beta) * damping * prevTrend;
    seasonal[sIdx] = gamma * (values[t] - level) + (1 - gamma) * prevSeasonal;
  }

  const forecastValues: number[] = [];
  let phiSum = 0;
  for (let h = 1; h <= horizon; h++) {
    phiSum += Math.pow(damping, h);
    const sIdx = (n + h - 1) % m;
    forecastValues.push(level + phiSum * trend + seasonal[sIdx]);
  }

  return {
    fitted,
    forecastValues,
    residualStd: computeResidualStd(values, fitted),
  };
}

function runHoltWintersMultiplicative(
  values: number[],
  seasonLength: number,
  horizon: number,
  alpha: number,
  beta: number,
  gamma: number,
  damping: number
): RawModelFit {
  const n = values.length;
  const m = Math.max(2, Math.min(seasonLength, Math.floor(n / 2)));
  const hasNonPositive = values.some((v) => v <= 0);

  if (n < m * 2 || hasNonPositive) {
    return runHoltWintersAdditive(values, seasonLength, horizon, alpha, beta, gamma, damping);
  }

  let level = values.slice(0, m).reduce((s, v) => s + v, 0) / m;
  let trendSum = 0;
  for (let i = 0; i < m; i++) {
    trendSum += (values[m + i] - values[i]) / m;
  }
  let trend = trendSum / m;

  const seasonal = new Array<number>(m);
  for (let i = 0; i < m; i++) {
    seasonal[i] = level !== 0 ? values[i] / level : 1;
  }

  const fitted: number[] = new Array(n);
  for (let t = 0; t < n; t++) {
    const sIdx = t % m;
    const pred = (level + damping * trend) * seasonal[sIdx];
    fitted[t] = t === 0 ? values[0] : pred;

    const prevLevel = level;
    const prevTrend = trend;
    const prevSeasonal = Math.max(0.05, seasonal[sIdx]);

    level = alpha * (values[t] / prevSeasonal) + (1 - alpha) * (prevLevel + damping * prevTrend);
    trend = beta * (level - prevLevel) + (1 - beta) * damping * prevTrend;
    seasonal[sIdx] = gamma * (values[t] / Math.max(1e-6, level)) + (1 - gamma) * prevSeasonal;
  }

  const forecastValues: number[] = [];
  let phiSum = 0;
  for (let h = 1; h <= horizon; h++) {
    phiSum += Math.pow(damping, h);
    const sIdx = (n + h - 1) % m;
    forecastValues.push((level + phiSum * trend) * seasonal[sIdx]);
  }

  return {
    fitted,
    forecastValues,
    residualStd: computeResidualStd(values, fitted),
  };
}

function runHoltLinear(
  values: number[],
  horizon: number,
  alpha: number,
  beta: number,
  damping: number
): RawModelFit {
  const n = values.length;
  if (n === 0) return { fitted: [], forecastValues: [], residualStd: 0 };
  if (n === 1) {
    return {
      fitted: [values[0]],
      forecastValues: new Array(horizon).fill(values[0]),
      residualStd: 0,
    };
  }

  let level = values[0];
  // Estimate initial slope from first few points to avoid single-step noise
  const initSpan = Math.min(5, n - 1);
  let trend = (values[initSpan] - values[0]) / initSpan;

  const fitted: number[] = [values[0]];
  for (let t = 1; t < n; t++) {
    const pred = level + damping * trend;
    fitted.push(pred);
    const prevLevel = level;
    level = alpha * values[t] + (1 - alpha) * (prevLevel + damping * trend);
    trend = beta * (level - prevLevel) + (1 - beta) * damping * trend;
  }

  const forecastValues: number[] = [];
  let phiSum = 0;
  for (let h = 1; h <= horizon; h++) {
    phiSum += Math.pow(damping, h);
    forecastValues.push(level + phiSum * trend);
  }

  return {
    fitted,
    forecastValues,
    residualStd: computeResidualStd(values, fitted),
  };
}

/** Solve small linear system Ax = b via Gaussian elimination with partial pivoting. */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) {
        maxRow = row;
      }
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];

    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot;
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = Math.abs(M[i][i]) > 1e-12 ? sum / M[i][i] : 0;
  }
  return x;
}

function runSeasonalRegression(
  values: number[],
  seasonLength: number,
  horizon: number,
  degree: 1 | 2
): RawModelFit {
  const n = values.length;
  const useSeason = n >= seasonLength * 2 && seasonLength >= 2;
  const m = useSeason ? seasonLength : 1;

  // Build polynomial trend (degree 1 or 2)
  const k = degree + 1;
  const xtx = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty = new Array<number>(k).fill(0);

  for (let t = 0; t < n; t++) {
    const feats = degree === 2 ? [1, t, t * t] : [1, t];
    for (let i = 0; i < k; i++) {
      xty[i] += feats[i] * values[t];
      for (let j = 0; j < k; j++) {
        xtx[i][j] += feats[i] * feats[j];
      }
    }
  }

  const coeffs = solveLinearSystem(xtx, xty);
  const trendAt = (t: number) =>
    degree === 2 ? coeffs[0] + coeffs[1] * t + coeffs[2] * t * t : coeffs[0] + coeffs[1] * t;

  // Compute additive seasonal offsets from detrended residuals
  const seasonalOffsets = new Array<number>(m).fill(0);
  if (useSeason) {
    const counts = new Array<number>(m).fill(0);
    for (let t = 0; t < n; t++) {
      const idx = t % m;
      seasonalOffsets[idx] += values[t] - trendAt(t);
      counts[idx]++;
    }
    let meanOffset = 0;
    for (let i = 0; i < m; i++) {
      seasonalOffsets[i] = counts[i] > 0 ? seasonalOffsets[i] / counts[i] : 0;
      meanOffset += seasonalOffsets[i];
    }
    meanOffset /= m;
    for (let i = 0; i < m; i++) {
      seasonalOffsets[i] -= meanOffset;
    }
  }

  const fitted = values.map((_, t) => trendAt(t) + (useSeason ? seasonalOffsets[t % m] : 0));
  const forecastValues: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    const t = n + h - 1;
    forecastValues.push(trendAt(t) + (useSeason ? seasonalOffsets[t % m] : 0));
  }

  return {
    fitted,
    forecastValues,
    residualStd: computeResidualStd(values, fitted),
  };
}

function runWeightedMovingAverage(
  values: number[],
  horizon: number,
  windowSize: number
): RawModelFit {
  const n = values.length;
  const w = Math.max(2, Math.min(windowSize, n));

  const wmaOf = (slice: number[]) => {
    let weightedSum = 0;
    let weightTotal = 0;
    for (let i = 0; i < slice.length; i++) {
      const weight = i + 1;
      weightedSum += slice[i] * weight;
      weightTotal += weight;
    }
    return weightedSum / weightTotal;
  };

  // Average drift per period across historical span
  const drift = n > 1 ? (values[n - 1] - values[0]) / (n - 1) : 0;

  const fitted: number[] = values.map((_, idx) => {
    if (idx === 0) return values[0];
    const start = Math.max(0, idx - w);
    return wmaOf(values.slice(start, idx)) + drift * 0.5;
  });

  const buffer = [...values];
  const forecastValues: number[] = [];
  for (let h = 1; h <= horizon; h++) {
    const nextVal = wmaOf(buffer.slice(buffer.length - w)) + drift;
    forecastValues.push(nextVal);
    buffer.push(nextVal);
  }

  return {
    fitted,
    forecastValues,
    residualStd: computeResidualStd(values, fitted),
  };
}

function fitModelRaw(
  values: number[],
  seasonLength: number,
  horizon: number,
  model: ModelType,
  alpha: number,
  beta: number,
  gamma: number,
  damping: number,
  polynomialDegree: 1 | 2,
  maWindow: number
): RawModelFit {
  switch (model) {
    case 'holt-winters-additive':
      return runHoltWintersAdditive(values, seasonLength, horizon, alpha, beta, gamma, damping);
    case 'holt-winters-multiplicative':
      return runHoltWintersMultiplicative(values, seasonLength, horizon, alpha, beta, gamma, damping);
    case 'holt-linear':
      return runHoltLinear(values, horizon, alpha, beta, damping);
    case 'seasonal-regression':
      return runSeasonalRegression(values, seasonLength, horizon, polynomialDegree);
    case 'weighted-moving-average':
      return runWeightedMovingAverage(values, horizon, maWindow);
  }
}

/** Grid-search auto-optimizer for smoothing parameters minimizing validation/in-sample RMSE. */
function optimizeParameters(
  values: number[],
  seasonLength: number,
  model: ModelType,
  holdoutPeriods: number
): { alpha: number; beta: number; gamma: number; damping: number } {
  const defaults = { alpha: 0.35, beta: 0.15, gamma: 0.3, damping: 0.96 };

  if (model === 'seasonal-regression' || model === 'weighted-moving-average') {
    return defaults;
  }

  const n = values.length;
  const split = Math.max(
    Math.min(n - 2, seasonLength * 2),
    n - Math.min(holdoutPeriods, Math.floor(n * 0.25))
  );
  const useHoldoutEval = split >= seasonLength * 2 && n - split >= 2;
  const train = useHoldoutEval ? values.slice(0, split) : values;
  const test = useHoldoutEval ? values.slice(split) : [];

  const alphas = [0.15, 0.3, 0.45, 0.65, 0.8];
  const betas = [0.05, 0.15, 0.3, 0.5];
  const gammas = model === 'holt-linear' ? [0.2] : [0.15, 0.3, 0.5, 0.7];
  const dampings = [0.92, 0.97, 1.0];

  let bestScore = Infinity;
  let best = defaults;

  for (const a of alphas) {
    for (const b of betas) {
      for (const g of gammas) {
        for (const d of dampings) {
          const fit = fitModelRaw(
            train,
            seasonLength,
            useHoldoutEval ? test.length : 1,
            model,
            a,
            b,
            g,
            d,
            1,
            6
          );

          let sse = 0;
          if (useHoldoutEval) {
            for (let i = 0; i < test.length; i++) {
              const diff = test[i] - fit.forecastValues[i];
              sse += diff * diff;
            }
          } else {
            for (let i = 1; i < train.length; i++) {
              const diff = train[i] - fit.fitted[i];
              sse += diff * diff;
            }
          }

          if (Number.isFinite(sse) && sse < bestScore) {
            bestScore = sse;
            best = { alpha: a, beta: b, gamma: g, damping: d };
          }
        }
      }
    }
  }

  return best;
}

export function calculateAccuracyMetrics(
  actuals: number[],
  predicted: number[],
  residualStd: number
): AccuracyMetrics {
  const n = Math.min(actuals.length, predicted.length);
  if (n === 0) {
    return { mape: 0, rmse: 0, mae: 0, r2: 0, bias: 0, residualStd };
  }

  let sumAbsErr = 0;
  let sumSqErr = 0;
  let sumAbsPctErr = 0;
  let pctCount = 0;
  let sumPctErr = 0;

  const meanActual = actuals.slice(0, n).reduce((s, v) => s + v, 0) / n;
  let ssTot = 0;

  for (let i = 0; i < n; i++) {
    const a = actuals[i];
    const p = predicted[i];
    const err = p - a;
    sumAbsErr += Math.abs(err);
    sumSqErr += err * err;
    ssTot += (a - meanActual) * (a - meanActual);
    if (Math.abs(a) > 1e-6) {
      sumAbsPctErr += Math.abs(err / a);
      sumPctErr += err / a;
      pctCount++;
    }
  }

  const mae = sumAbsErr / n;
  const rmse = Math.sqrt(sumSqErr / n);
  const mape = pctCount > 0 ? (sumAbsPctErr / pctCount) * 100 : 0;
  const bias = pctCount > 0 ? (sumPctErr / pctCount) * 100 : 0;
  const r2 = ssTot > 1e-9 ? Math.max(-1, Math.min(1, 1 - sumSqErr / ssTot)) : 0;

  return { mape, rmse, mae, r2, bias, residualStd };
}

/** Classical additive decomposition using centered moving average + seasonal averaging + anomaly Z-scores. */
export function decomposeSeries(
  points: DataPoint[],
  seasonLength: number,
  anomalyThreshold: number
): { decomposition: DecompositionPoint[]; anomalies: AnomalyRecord[] } {
  const n = points.length;
  const values = points.map((p) => p.value);
  const m = Math.max(2, Math.min(seasonLength, Math.floor(n / 2)));

  // 1. Centered Moving Average (CMA) for trend
  const trend: Array<number | null> = new Array(n).fill(null);
  const half = Math.floor(m / 2);

  if (n >= m + 2) {
    for (let t = half; t < n - half; t++) {
      if (m % 2 === 1) {
        let sum = 0;
        for (let k = -half; k <= half; k++) {
          sum += values[t + k];
        }
        trend[t] = sum / m;
      } else {
        // 2xM centered moving average for even periodicity
        let sum = 0.5 * values[t - half] + 0.5 * values[t + half];
        for (let k = -half + 1; k <= half - 1; k++) {
          sum += values[t + k];
        }
        trend[t] = sum / m;
      }
    }
  }

  // Linearly extrapolate trend at edges so residuals cover the entire series cleanly
  const firstTrendIdx = trend.findIndex((v) => v !== null);
  const lastTrendIdx = n - 1 - [...trend].reverse().findIndex((v) => v !== null);
  const trendFilled = [...trend];

  if (firstTrendIdx !== -1 && lastTrendIdx > firstTrendIdx) {
    const startSlope =
      (trend[Math.min(lastTrendIdx, firstTrendIdx + 3)]! - trend[firstTrendIdx]!) /
      Math.max(1, Math.min(lastTrendIdx, firstTrendIdx + 3) - firstTrendIdx);
    for (let i = firstTrendIdx - 1; i >= 0; i--) {
      trendFilled[i] = trend[firstTrendIdx]! - startSlope * (firstTrendIdx - i);
    }

    const endSlope =
      (trend[lastTrendIdx]! - trend[Math.max(firstTrendIdx, lastTrendIdx - 3)]!) /
      Math.max(1, lastTrendIdx - Math.max(firstTrendIdx, lastTrendIdx - 3));
    for (let i = lastTrendIdx + 1; i < n; i++) {
      trendFilled[i] = trend[lastTrendIdx]! + endSlope * (i - lastTrendIdx);
    }
  } else {
    const mean = values.reduce((s, v) => s + v, 0) / Math.max(1, n);
    for (let i = 0; i < n; i++) trendFilled[i] = mean;
  }

  // 2. Seasonal component average across cycles
  const seasonalBuckets = new Array<number>(m).fill(0);
  const seasonalCounts = new Array<number>(m).fill(0);
  for (let t = 0; t < n; t++) {
    const tr = trend[t] ?? trendFilled[t]!;
    seasonalBuckets[t % m] += values[t] - tr;
    seasonalCounts[t % m]++;
  }
  const seasonalPattern = seasonalBuckets.map((sum, idx) =>
    seasonalCounts[idx] > 0 ? sum / seasonalCounts[idx] : 0
  );
  const meanSeasonal = seasonalPattern.reduce((s, v) => s + v, 0) / m;
  const centeredSeasonal = seasonalPattern.map((v) => v - meanSeasonal);

  // 3. Residuals & robust Z-scores
  const residuals: number[] = values.map(
    (v, t) => v - trendFilled[t]! - centeredSeasonal[t % m]
  );

  // Use trimmed/MAD-assisted std so extreme spikes don't mask themselves
  const sortedAbs = [...residuals].map((r) => Math.abs(r)).sort((a, b) => a - b);
  const medianAbs = sortedAbs[Math.floor(sortedAbs.length / 2)] || 0;
  const madStd = medianAbs * 1.4826;
  const meanRes = residuals.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const sampleStd = Math.sqrt(
    residuals.reduce((s, v) => s + (v - meanRes) ** 2, 0) / Math.max(1, n - 1)
  );
  const effectiveStd = Math.max(madStd, sampleStd * 0.65, 1e-6);

  const anomalies: AnomalyRecord[] = [];
  const decomposition: DecompositionPoint[] = points.map((pt, idx) => {
    const seasonal = centeredSeasonal[idx % m];
    const tr = trendFilled[idx]!;
    const residual = residuals[idx];
    const zScore = residual / effectiveStd;
    const isAnomaly = Math.abs(zScore) >= anomalyThreshold;

    if (isAnomaly) {
      anomalies.push({
        index: idx,
        date: pt.date,
        label: pt.label,
        actual: pt.value,
        expected: tr + seasonal,
        residual,
        zScore,
        direction: residual >= 0 ? 'spike' : 'drop',
      });
    }

    return {
      index: idx,
      date: pt.date,
      label: pt.label,
      observed: pt.value,
      trend: trend[idx] ?? tr,
      seasonal,
      residual,
      zScore,
      isAnomaly,
    };
  });

  return { decomposition, anomalies };
}

/** Master predictive analytics runner: optimizes params, computes backtest, full forecast, confidence bands, and decomposition. */
export function runForecast(
  dataset: HistoricalDataset,
  params: ModelParameters
): ForecastOutput {
  const points = dataset.points;
  const values = points.map((p) => p.value);
  const n = values.length;

  const effectiveParams = params.autoOptimize
    ? optimizeParameters(values, dataset.seasonLength, params.model, params.holdoutPeriods)
    : {
        alpha: params.alpha,
        beta: params.beta,
        gamma: params.gamma,
        damping: params.damping,
      };

  // 1. Full fit + future forecast
  const fullFit = fitModelRaw(
    values,
    dataset.seasonLength,
    params.horizon,
    params.model,
    effectiveParams.alpha,
    effectiveParams.beta,
    effectiveParams.gamma,
    effectiveParams.damping,
    params.polynomialDegree,
    params.maWindow
  );

  // 2. Out-of-sample holdout backtest
  const safeHoldout = Math.max(
    2,
    Math.min(params.holdoutPeriods, Math.max(2, Math.floor(n * 0.3)))
  );
  const splitIdx = n - safeHoldout;
  const holdout: HoldoutPoint[] = [];

  if (splitIdx >= 4) {
    const trainValues = values.slice(0, splitIdx);
    const holdoutFit = fitModelRaw(
      trainValues,
      dataset.seasonLength,
      safeHoldout,
      params.model,
      effectiveParams.alpha,
      effectiveParams.beta,
      effectiveParams.gamma,
      effectiveParams.damping,
      params.polynomialDegree,
      params.maWindow
    );

    for (let i = 0; i < safeHoldout; i++) {
      const pt = points[splitIdx + i];
      const pred = holdoutFit.forecastValues[i];
      const err = pred - pt.value;
      const absPctError = Math.abs(pt.value) > 1e-6 ? (Math.abs(err) / Math.abs(pt.value)) * 100 : 0;
      holdout.push({
        index: splitIdx + i,
        date: pt.date,
        label: pt.label,
        actual: pt.value,
        predicted: pred,
        error: err,
        absPctError,
      });
    }
  }

  const metrics =
    holdout.length >= 2
      ? calculateAccuracyMetrics(
          holdout.map((h) => h.actual),
          holdout.map((h) => h.predicted),
          fullFit.residualStd
        )
      : calculateAccuracyMetrics(values.slice(1), fullFit.fitted.slice(1), fullFit.residualStd);

  // 3. Confidence interval ribbons (selected CI + 80% inner band)
  const zSelected = Z_MULTIPLIER[params.confidenceLevel];
  const zInner = Z_MULTIPLIER[80];
  const futurePeriods =
    n > 0
      ? generateFuturePeriods(points[n - 1], dataset.frequency, params.horizon)
      : [];

  // Uncertainty grows gently with horizon step h
  const baseError = Math.max(fullFit.residualStd, metrics.rmse * 0.65);

  const forecast: ForecastPoint[] = fullFit.forecastValues.map((val, idx) => {
    const step = idx + 1;
    const stepStd = baseError * Math.sqrt(1 + 0.14 * (step - 1));
    const margin = zSelected * stepStd;
    const margin80 = zInner * stepStd;
    const nonNegFloor = values.every((v) => v >= 0) ? 0 : -Infinity;
    return {
      date: futurePeriods[idx]?.date ?? `T+${step}`,
      label: futurePeriods[idx]?.label ?? `T+${step}`,
      step,
      value: val,
      lower: Math.max(nonNegFloor, val - margin),
      upper: val + margin,
      lower80: Math.max(nonNegFloor, val - margin80),
      upper80: val + margin80,
    };
  });

  // 4. Classical decomposition & anomaly scan
  const { decomposition, anomalies } = decomposeSeries(
    points,
    dataset.seasonLength,
    params.anomalyThreshold
  );

  // 5. Summary KPIs
  const lastHistorical = values[n - 1] ?? 0;
  const projectedEnd = forecast[forecast.length - 1]?.value ?? lastHistorical;
  const projectedTotal = forecast.reduce((s, p) => s + p.value, 0);
  const comparableSlice = values.slice(Math.max(0, n - params.horizon));
  const historicalComparableTotal = comparableSlice.reduce((s, v) => s + v, 0);
  const growthPct =
    Math.abs(lastHistorical) > 1e-6
      ? ((projectedEnd - lastHistorical) / Math.abs(lastHistorical)) * 100
      : 0;
  const avgMonthlyChange =
    forecast.length > 0 ? (projectedEnd - lastHistorical) / forecast.length : 0;

  let peakForecast = forecast[0];
  let troughForecast = forecast[0];
  for (const fp of forecast) {
    if (fp.value > peakForecast.value) peakForecast = fp;
    if (fp.value < troughForecast.value) troughForecast = fp;
  }

  return {
    model: params.model,
    modelName: MODEL_METADATA[params.model].name,
    effectiveParams,
    fitted: fullFit.fitted,
    holdout,
    forecast,
    metrics,
    anomalies,
    decomposition,
    summary: {
      lastHistorical,
      projectedEnd,
      projectedTotal,
      historicalComparableTotal,
      growthPct,
      avgMonthlyChange,
      peakForecast,
      troughForecast,
    },
  };
}

/** Run all 5 models head-to-head on the same dataset and holdout window to rank accuracy. */
export function compareAllModels(
  dataset: HistoricalDataset,
  baseParams: ModelParameters
): ModelComparisonRow[] {
  const models: ModelType[] = [
    'holt-winters-additive',
    'holt-winters-multiplicative',
    'holt-linear',
    'seasonal-regression',
    'weighted-moving-average',
  ];

  const rows: ModelComparisonRow[] = models.map((model) => {
    const out = runForecast(dataset, {
      ...baseParams,
      model,
      autoOptimize: true,
    });
    return {
      model,
      modelName: MODEL_METADATA[model].name,
      shortName: MODEL_METADATA[model].shortName,
      metrics: out.metrics,
      holdout: out.holdout,
      forecastEnd: out.summary.projectedEnd,
      forecastTotal: out.summary.projectedTotal,
      isBest: false,
    };
  });

  // Mark lowest-MAPE model as best
  let bestIdx = 0;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].metrics.mape < rows[bestIdx].metrics.mape) {
      bestIdx = i;
    }
  }
  if (rows[bestIdx]) {
    rows[bestIdx].isBest = true;
  }

  return rows.sort((a, b) => a.metrics.mape - b.metrics.mape);
}

/** Apply What-If driver multipliers & shock curves to the baseline forecast. */
export function runScenarioSimulation(
  baseline: ForecastOutput,
  dataset: HistoricalDataset,
  config: ScenarioConfig
): ScenarioPoint[] {
  const periodsPerYear =
    dataset.frequency === 'monthly'
      ? 12
      : dataset.frequency === 'quarterly'
        ? 4
        : dataset.frequency === 'weekly'
          ? 52
          : 365;

  const meanBaseline =
    baseline.forecast.reduce((s, p) => s + p.value, 0) /
    Math.max(1, baseline.forecast.length);

  return baseline.forecast.map((fp) => {
    // 1. Compounding annualized growth shift
    const growthFactor = Math.pow(
      1 + config.growthShiftPct / 100,
      fp.step / periodsPerYear
    );

    // 2. Seasonal amplitude scaling around local baseline mean
    const seasonalDelta = fp.value - meanBaseline;
    const seasonallyAdjusted =
      meanBaseline + seasonalDelta * config.seasonalMultiplier;

    // 3. Structural or temporary shock curve
    let shockFactor = 1;
    if (fp.step >= config.shockStartStep && config.shockMagnitudePct !== 0) {
      const elapsed = fp.step - config.shockStartStep;
      if (config.shockType === 'permanent') {
        shockFactor = 1 + config.shockMagnitudePct / 100;
      } else {
        const decay = Math.exp(-elapsed / Math.max(1, config.shockDecayPeriods * 0.55));
        shockFactor = 1 + (config.shockMagnitudePct / 100) * decay;
      }
    }

    const simulatedValue = seasonallyAdjusted * growthFactor * shockFactor;
    const ratio = Math.abs(fp.value) > 1e-6 ? simulatedValue / fp.value : 1;
    const delta = simulatedValue - fp.value;
    const deltaPct = Math.abs(fp.value) > 1e-6 ? (delta / Math.abs(fp.value)) * 100 : 0;

    return {
      ...fp,
      value: simulatedValue,
      lower: fp.lower * ratio,
      upper: fp.upper * ratio,
      lower80: fp.lower80 * ratio,
      upper80: fp.upper80 * ratio,
      baseline: fp.value,
      delta,
      deltaPct,
    };
  });
}
