export type Frequency = 'monthly' | 'quarterly' | 'weekly' | 'daily';

export type ModelType =
  | 'holt-winters-additive'
  | 'holt-winters-multiplicative'
  | 'holt-linear'
  | 'seasonal-regression'
  | 'weighted-moving-average';

export type ConfidenceLevel = 80 | 90 | 95;

export type WorkspaceView =
  | 'studio'
  | 'comparison'
  | 'decomposition'
  | 'scenarios'
  | 'data';

export interface DataPoint {
  id: string;
  date: string; // ISO or readable period label e.g. "2023-01" or "2025-W01"
  label: string; // Short display label e.g. "Jan 23"
  value: number;
  note?: string;
}

export interface HistoricalDataset {
  id: string;
  name: string;
  category: string;
  description: string;
  unit: string;
  unitPrefix?: string;
  unitSuffix?: string;
  frequency: Frequency;
  seasonLength: number;
  isCustom?: boolean;
  points: DataPoint[];
}

export interface ModelParameters {
  model: ModelType;
  horizon: number;
  confidenceLevel: ConfidenceLevel;
  holdoutPeriods: number;
  autoOptimize: boolean;
  alpha: number; // Level smoothing (0.05 - 0.95)
  beta: number;  // Trend smoothing (0.01 - 0.8)
  gamma: number; // Seasonal smoothing (0.05 - 0.9)
  damping: number; // Trend damping phi (0.80 - 1.00)
  polynomialDegree: 1 | 2;
  maWindow: number;
  anomalyThreshold: number; // Z-score threshold (1.5 - 3.5)
}

export interface ForecastPoint {
  date: string;
  label: string;
  step: number; // 1..horizon
  value: number;
  lower: number;
  upper: number;
  lower80: number;
  upper80: number;
}

export interface HoldoutPoint {
  index: number;
  date: string;
  label: string;
  actual: number;
  predicted: number;
  error: number;
  absPctError: number;
}

export interface AccuracyMetrics {
  mape: number;      // Mean Absolute Percentage Error (%)
  rmse: number;      // Root Mean Squared Error
  mae: number;       // Mean Absolute Error
  r2: number;        // Coefficient of Determination
  bias: number;      // Mean Percentage Error (signed bias %)
  residualStd: number;
}

export interface AnomalyRecord {
  index: number;
  date: string;
  label: string;
  actual: number;
  expected: number;
  residual: number;
  zScore: number;
  direction: 'spike' | 'drop';
}

export interface DecompositionPoint {
  index: number;
  date: string;
  label: string;
  observed: number;
  trend: number | null;
  seasonal: number;
  residual: number | null;
  zScore: number | null;
  isAnomaly: boolean;
}

export interface ForecastOutput {
  model: ModelType;
  modelName: string;
  effectiveParams: {
    alpha: number;
    beta: number;
    gamma: number;
    damping: number;
  };
  fitted: number[]; // Same length as historical dataset
  holdout: HoldoutPoint[];
  forecast: ForecastPoint[];
  metrics: AccuracyMetrics;
  anomalies: AnomalyRecord[];
  decomposition: DecompositionPoint[];
  summary: {
    lastHistorical: number;
    projectedEnd: number;
    projectedTotal: number;
    historicalComparableTotal: number;
    growthPct: number;
    avgMonthlyChange: number;
    peakForecast: ForecastPoint;
    troughForecast: ForecastPoint;
  };
}

export interface ModelComparisonRow {
  model: ModelType;
  modelName: string;
  shortName: string;
  metrics: AccuracyMetrics;
  holdout: HoldoutPoint[];
  forecastEnd: number;
  forecastTotal: number;
  isBest: boolean;
}

export interface ScenarioConfig {
  name: string;
  growthShiftPct: number;       // Annualized drift adjustment (-25% to +40%)
  seasonalMultiplier: number;   // 0.5x to 1.8x
  shockMagnitudePct: number;    // -35% to +35%
  shockStartStep: number;       // 1..horizon
  shockType: 'temporary' | 'permanent';
  shockDecayPeriods: number;    // 1..12
}

export interface ScenarioPoint extends ForecastPoint {
  baseline: number;
  delta: number;
  deltaPct: number;
}
