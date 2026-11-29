import React, { useState } from 'react';
import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import {
  ConfidenceLevel,
  ForecastOutput,
  HistoricalDataset,
  ModelParameters,
  ModelType,
  WorkspaceView,
} from '../types/analytics';
import { MODEL_METADATA } from '../engine/forecasting';
import { formatMetricValue, formatPct, formatSignedPct } from '../utils/formatters';
import { ForecastChart } from './ForecastChart';

interface ForecastStudioViewProps {
  dataset: HistoricalDataset;
  params: ModelParameters;
  output: ForecastOutput;
  onParamsChange: (next: Partial<ModelParameters>) => void;
  onNavigate: (view: WorkspaceView) => void;
}

const CONFIDENCE_OPTIONS: ConfidenceLevel[] = [80, 90, 95];

const MODEL_OPTIONS: ModelType[] = [
  'holt-winters-additive',
  'holt-winters-multiplicative',
  'holt-linear',
  'seasonal-regression',
  'weighted-moving-average',
];

export const ForecastStudioView: React.FC<ForecastStudioViewProps> = ({
  dataset,
  params,
  output,
  onParamsChange,
  onNavigate,
}) => {
  const [showHoldout, setShowHoldout] = useState(true);
  const [showFitted, setShowFitted] = useState(false);
  const [showAnomalies, setShowAnomalies] = useState(true);

  const firstPeriod = dataset.points[0]?.date ?? '—';
  const lastPeriod = dataset.points[dataset.points.length - 1]?.date ?? '—';

  const priorComparablePct =
    Math.abs(output.summary.historicalComparableTotal) > 1e-6
      ? ((output.summary.projectedTotal - output.summary.historicalComparableTotal) /
          Math.abs(output.summary.historicalComparableTotal)) *
        100
      : 0;

  const usesSmoothing =
    params.model === 'holt-winters-additive' ||
    params.model === 'holt-winters-multiplicative' ||
    params.model === 'holt-linear';

  const usesSeasonalitySmoothing =
    params.model === 'holt-winters-additive' || params.model === 'holt-winters-multiplicative';

  return (
    <div className="space-y-6">
      {/* Dataset Title & Quiet Metadata */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            {dataset.name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>{dataset.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{dataset.points.length}</span>
            <span>{dataset.frequency} observations</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {firstPeriod} – {lastPeriod}
            </span>
          </div>
        </div>

        {/* Chart Layer Controls (Functional Toggle Buttons) */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/90 rounded-lg self-start md:self-auto">
          <button
            type="button"
            onClick={() => setShowHoldout((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              showHoldout
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Holdout
          </button>
          <button
            type="button"
            onClick={() => setShowFitted((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              showFitted
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            In-Sample Fit
          </button>
          <button
            type="button"
            onClick={() => setShowAnomalies((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              showAnomalies
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Anomalies ({output.anomalies.length})
          </button>
        </div>
      </div>

      {/* 4-Column Quantitative KPI Strip (Single Surface with Hairline Dividers) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Projected End ({output.forecast[output.forecast.length - 1]?.date ?? '—'})
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatMetricValue(output.summary.projectedEnd, dataset)}
            </span>
            <span
              className={`font-mono text-xs font-medium tabular-nums ${
                output.summary.growthPct >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatSignedPct(output.summary.growthPct)}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Last actual: {formatMetricValue(output.summary.lastHistorical, dataset)}
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {params.horizon}-Period Cumulative Forecast
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatMetricValue(output.summary.projectedTotal, dataset)}
            </span>
            <span
              className={`font-mono text-xs font-medium tabular-nums ${
                priorComparablePct >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatSignedPct(priorComparablePct)}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            vs. prior {Math.min(params.horizon, dataset.points.length)} historical periods
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Holdout Backtest Accuracy (MAPE)
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatPct(output.metrics.mape)}
            </span>
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              R² {output.metrics.r2.toFixed(3)}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            RMSE {formatMetricValue(output.metrics.rmse, dataset)} · {output.holdout.length}-period split
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Forecast Peak &amp; Signals
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {output.summary.peakForecast
                ? formatMetricValue(output.summary.peakForecast.value, dataset)
                : '—'}
            </span>
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
              {output.summary.peakForecast?.date ?? '—'}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              {output.anomalies.length} historical {output.anomalies.length === 1 ? 'anomaly' : 'anomalies'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('decomposition')}
              className="text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer"
            >
              Inspect
            </button>
          </div>
        </div>
      </div>

      {/* Primary Workspace Split: Main Chart (Left) + Model Controls (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Dominant Visual Anchor: Interactive Forecast Chart */}
        <div className="xl:col-span-8 2xl:col-span-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
                Historical Trajectory &amp; {params.horizon}-Period Forecast
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {output.modelName}
                {usesSmoothing && (
                  <span className="font-mono tabular-nums">
                    {' '}
                    · α {output.effectiveParams.alpha.toFixed(2)} · β{' '}
                    {output.effectiveParams.beta.toFixed(2)}
                    {usesSeasonalitySmoothing
                      ? ` · γ ${output.effectiveParams.gamma.toFixed(2)}`
                      : ''}
                    {output.effectiveParams.damping < 1
                      ? ` · φ ${output.effectiveParams.damping.toFixed(2)}`
                      : ''}
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('scenarios')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              Run What-If Scenario
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <ForecastChart
            dataset={dataset}
            output={output}
            confidenceLevel={params.confidenceLevel}
            showFitted={showFitted}
            showHoldout={showHoldout}
            showAnomalies={showAnomalies}
            height={390}
          />
        </div>

        {/* Right Panel: Model Specification & Parameter Controls */}
        <div className="xl:col-span-4 2xl:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
          <div className="px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-slate-500 dark:text-slate-400" />
              <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
                Model Configuration
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('comparison')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              Compare all
            </button>
          </div>

          <div className="p-5 space-y-5">
            {/* Algorithm Selector */}
            <div>
              <label
                htmlFor="model-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Forecasting algorithm
              </label>
              <select
                id="model-select"
                value={params.model}
                onChange={(e) => onParamsChange({ model: e.target.value as ModelType })}
                className="w-full px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              >
                {MODEL_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {MODEL_METADATA[m].name}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                {MODEL_METADATA[params.model].summary}
              </p>
            </div>

            {/* Horizon Slider */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="horizon-slider" className="font-medium text-slate-700 dark:text-slate-300">
                  Forecast horizon
                </label>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {params.horizon} periods
                </span>
              </div>
              <input
                id="horizon-slider"
                type="range"
                min={3}
                max={24}
                step={1}
                value={params.horizon}
                onChange={(e) => onParamsChange({ horizon: parseInt(e.target.value, 10) })}
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-1">
                <span>3</span>
                <span>12</span>
                <span>24</span>
              </div>
            </div>

            {/* Prediction Interval Selector */}
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Prediction interval
              </span>
              <div className="grid grid-cols-3 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                {CONFIDENCE_OPTIONS.map((ci) => (
                  <button
                    key={ci}
                    type="button"
                    onClick={() => onParamsChange({ confidenceLevel: ci })}
                    className={`py-1.5 text-xs font-mono font-medium rounded-sm transition-colors cursor-pointer ${
                      params.confidenceLevel === ci
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {ci}%
                  </button>
                ))}
              </div>
            </div>

            {/* Model-Specific Parameter Calibration */}
            {usesSmoothing && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Parameter calibration
                  </span>
                  <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                    <button
                      type="button"
                      onClick={() => onParamsChange({ autoOptimize: true })}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-sm transition-colors cursor-pointer ${
                        params.autoOptimize
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onParamsChange({
                          autoOptimize: false,
                          alpha: output.effectiveParams.alpha,
                          beta: output.effectiveParams.beta,
                          gamma: output.effectiveParams.gamma,
                          damping: output.effectiveParams.damping,
                        })
                      }
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-sm transition-colors cursor-pointer ${
                        !params.autoOptimize
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>

                {params.autoOptimize ? (
                  <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Grid-search calibrated smoothing weights to minimize validation RMSE on this series.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="param-alpha" className="text-slate-600 dark:text-slate-400">
                          Level smoothing (α)
                        </label>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {params.alpha.toFixed(2)}
                        </span>
                      </div>
                      <input
                        id="param-alpha"
                        type="range"
                        min={0.05}
                        max={0.95}
                        step={0.05}
                        value={params.alpha}
                        onChange={(e) => onParamsChange({ alpha: parseFloat(e.target.value) })}
                        className="w-full cursor-pointer"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="param-beta" className="text-slate-600 dark:text-slate-400">
                          Trend smoothing (β)
                        </label>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {params.beta.toFixed(2)}
                        </span>
                      </div>
                      <input
                        id="param-beta"
                        type="range"
                        min={0.01}
                        max={0.8}
                        step={0.05}
                        value={params.beta}
                        onChange={(e) => onParamsChange({ beta: parseFloat(e.target.value) })}
                        className="w-full cursor-pointer"
                      />
                    </div>

                    {usesSeasonalitySmoothing && (
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <label htmlFor="param-gamma" className="text-slate-600 dark:text-slate-400">
                            Seasonal smoothing (γ)
                          </label>
                          <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {params.gamma.toFixed(2)}
                          </span>
                        </div>
                        <input
                          id="param-gamma"
                          type="range"
                          min={0.05}
                          max={0.9}
                          step={0.05}
                          value={params.gamma}
                          onChange={(e) => onParamsChange({ gamma: parseFloat(e.target.value) })}
                          className="w-full cursor-pointer"
                        />
                      </div>
                    )}

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <label htmlFor="param-phi" className="text-slate-600 dark:text-slate-400">
                          Trend damping (φ)
                        </label>
                        <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {params.damping.toFixed(2)}
                        </span>
                      </div>
                      <input
                        id="param-phi"
                        type="range"
                        min={0.8}
                        max={1.0}
                        step={0.01}
                        value={params.damping}
                        onChange={(e) => onParamsChange({ damping: parseFloat(e.target.value) })}
                        className="w-full cursor-pointer"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {params.model === 'seasonal-regression' && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Trend polynomial order
                </span>
                <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                  <button
                    type="button"
                    onClick={() => onParamsChange({ polynomialDegree: 1 })}
                    className={`py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                      params.polynomialDegree === 1
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Linear (1st)
                  </button>
                  <button
                    type="button"
                    onClick={() => onParamsChange({ polynomialDegree: 2 })}
                    className={`py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                      params.polynomialDegree === 2
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Quadratic (2nd)
                  </button>
                </div>
              </div>
            )}

            {params.model === 'weighted-moving-average' && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="ma-window" className="font-medium text-slate-700 dark:text-slate-300">
                    Lookback window
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {params.maWindow} periods
                  </span>
                </div>
                <input
                  id="ma-window"
                  type="range"
                  min={2}
                  max={16}
                  step={1}
                  value={params.maWindow}
                  onChange={(e) => onParamsChange({ maWindow: parseInt(e.target.value, 10) })}
                  className="w-full cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Period-by-Period Forecast Schedule Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
              Projected Forecast Schedule
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Point forecasts with {params.confidenceLevel}% prediction bounds across the next {params.horizon} periods
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Horizon mean:{' '}
            {formatMetricValue(
              output.summary.projectedTotal / Math.max(1, output.forecast.length),
              dataset
            )}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-6">Period</th>
                <th className="py-2.5 px-4 text-right">Step</th>
                <th className="py-2.5 px-4 text-right">Point Forecast</th>
                <th className="py-2.5 px-4 text-right">Lower ({params.confidenceLevel}%)</th>
                <th className="py-2.5 px-4 text-right">Upper ({params.confidenceLevel}%)</th>
                <th className="py-2.5 px-4 text-right">Interval Spread</th>
                <th className="py-2.5 px-6 text-right">vs. Last Actual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {output.forecast.map((fp) => {
                const spread = fp.upper - fp.lower;
                const pctVsLast =
                  Math.abs(output.summary.lastHistorical) > 1e-6
                    ? ((fp.value - output.summary.lastHistorical) /
                        Math.abs(output.summary.lastHistorical)) *
                      100
                    : 0;
                return (
                  <tr
                    key={fp.date}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-6 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {fp.date}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      T+{fp.step}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-blue-700 dark:text-blue-400">
                      {formatMetricValue(fp.value, dataset)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                      {formatMetricValue(fp.lower, dataset)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                      {formatMetricValue(fp.upper, dataset)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      ±{formatMetricValue(spread / 2, dataset)}
                    </td>
                    <td
                      className={`py-2.5 px-6 text-right font-mono text-xs font-medium tabular-nums ${
                        pctVsLast >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {formatSignedPct(pctVsLast)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
