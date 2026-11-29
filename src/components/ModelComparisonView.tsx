import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { HistoricalDataset, ModelComparisonRow, ModelType } from '../types/analytics';
import { MODEL_METADATA } from '../engine/forecasting';
import { formatCompactAxis, formatMetricValue, formatPct, formatSignedPct } from '../utils/formatters';

interface ModelComparisonViewProps {
  dataset: HistoricalDataset;
  rows: ModelComparisonRow[];
  activeModel: ModelType;
  holdoutPeriods: number;
  onHoldoutChange: (periods: number) => void;
  onSelectModel: (model: ModelType) => void;
}

const MODEL_STROKE_CLASSES: Record<ModelType, string> = {
  'holt-winters-additive': 'stroke-blue-700 dark:stroke-blue-400',
  'holt-winters-multiplicative': 'stroke-teal-700 dark:stroke-teal-400',
  'holt-linear': 'stroke-amber-600 dark:stroke-amber-400',
  'seasonal-regression': 'stroke-indigo-600 dark:stroke-indigo-400',
  'weighted-moving-average': 'stroke-slate-500 dark:stroke-slate-400',
};

const MODEL_LEGEND_BG: Record<ModelType, string> = {
  'holt-winters-additive': 'bg-blue-700 dark:bg-blue-400',
  'holt-winters-multiplicative': 'bg-teal-700 dark:bg-teal-400',
  'holt-linear': 'bg-amber-600 dark:bg-amber-400',
  'seasonal-regression': 'bg-indigo-600 dark:bg-indigo-400',
  'weighted-moving-average': 'bg-slate-500 dark:bg-slate-400',
};

export const ModelComparisonView: React.FC<ModelComparisonViewProps> = ({
  dataset,
  rows,
  activeModel,
  holdoutPeriods,
  onHoldoutChange,
  onSelectModel,
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(820);
  const [visibleModels, setVisibleModels] = useState<Set<ModelType>>(
    () => new Set(rows.slice(0, 3).map((r) => r.model))
  );

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setWidth(Math.max(300, Math.floor(entry.contentRect.width)));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toggleModelOverlay = (m: ModelType) => {
    setVisibleModels((prev) => {
      const next = new Set(prev);
      if (next.has(m)) {
        if (next.size > 1) next.delete(m);
      } else {
        next.add(m);
      }
      return next;
    });
  };

  const holdoutPoints = rows[0]?.holdout ?? [];
  const height = 270;
  const pad = { top: 20, right: 20, bottom: 34, left: 66 };
  const plotW = Math.max(200, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;

  const { yMin, yMax, yTicks } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const h of holdoutPoints) {
      min = Math.min(min, h.actual);
      max = Math.max(max, h.actual);
    }
    for (const row of rows) {
      if (!visibleModels.has(row.model)) continue;
      for (const h of row.holdout) {
        min = Math.min(min, h.predicted);
        max = Math.max(max, h.predicted);
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { yMin: 0, yMax: 100, yTicks: [0, 50, 100] };
    }
    const span = max - min || 1;
    const lo = min - span * 0.12;
    const hi = max + span * 0.12;
    return {
      yMin: lo,
      yMax: hi,
      yTicks: [lo, lo + (hi - lo) * 0.33, lo + (hi - lo) * 0.66, hi],
    };
  }, [holdoutPoints, rows, visibleModels]);

  const xScale = (i: number) =>
    holdoutPoints.length <= 1
      ? pad.left
      : pad.left + (i / (holdoutPoints.length - 1)) * plotW;
  const yScale = (v: number) =>
    pad.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  const buildPath = (vals: number[]) =>
    vals
      .map((v, i) => `${i === 0 ? 'M' : 'L'}${xScale(i).toFixed(1)},${yScale(v).toFixed(1)}`)
      .join(' ');

  const bestRow = rows.find((r) => r.isBest) ?? rows[0];
  const maxHoldoutAllowed = Math.max(3, Math.min(18, Math.floor(dataset.points.length * 0.3)));

  return (
    <div className="space-y-6">
      {/* Header & Holdout Split Selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            Model Backtesting &amp; Accuracy Comparison
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Out-of-sample evaluation trained on the first {dataset.points.length - holdoutPoints.length} periods and validated against the final {holdoutPoints.length} actual observations.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5">
          <label
            htmlFor="holdout-slider"
            className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap"
          >
            Holdout window
          </label>
          <input
            id="holdout-slider"
            type="range"
            min={3}
            max={maxHoldoutAllowed}
            step={1}
            value={Math.min(holdoutPeriods, maxHoldoutAllowed)}
            onChange={(e) => onHoldoutChange(parseInt(e.target.value, 10))}
            className="w-28 cursor-pointer"
          />
          <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
            {holdoutPoints.length} periods
          </span>
        </div>
      </div>

      {/* Holdout Overlay Chart */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
              Holdout Window: Actual vs. Out-of-Sample Predictions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Toggle algorithms below to compare out-of-sample tracking fidelity
            </p>
          </div>
          {bestRow && bestRow.model !== activeModel && (
            <button
              type="button"
              onClick={() => onSelectModel(bestRow.model)}
              className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Apply Top Model ({bestRow.shortName})
            </button>
          )}
        </div>

        {/* Interactive Overlay Toggles */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-900 dark:text-slate-100 pr-2">
            <span className="h-0.5 w-4 bg-slate-900 dark:bg-slate-100 inline-block" />
            Actual holdout
          </span>
          {rows.map((r) => {
            const active = visibleModels.has(r.model);
            return (
              <button
                key={r.model}
                type="button"
                onClick={() => toggleModelOverlay(r.model)}
                className={`inline-flex items-center gap-2 px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium'
                    : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span className={`h-2 w-2 rounded-xs ${MODEL_LEGEND_BG[r.model]}`} />
                {r.shortName}
              </button>
            );
          })}
        </div>

        <div ref={chartContainerRef} className="w-full">
          {holdoutPoints.length < 2 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Dataset requires at least 6 historical observations for out-of-sample holdout testing.
            </div>
          ) : (
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
              {yTicks.map((t, i) => {
                const y = yScale(t);
                return (
                  <g key={i}>
                    <line
                      x1={pad.left}
                      x2={pad.left + plotW}
                      y1={y}
                      y2={y}
                      className="stroke-slate-200/80 dark:stroke-slate-800"
                    />
                    <text
                      x={pad.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px] tabular-nums"
                    >
                      {formatCompactAxis(t, dataset)}
                    </text>
                  </g>
                );
              })}

              {/* Predicted lines */}
              {rows.map(
                (r) =>
                  visibleModels.has(r.model) && (
                    <path
                      key={r.model}
                      d={buildPath(r.holdout.map((h) => h.predicted))}
                      fill="none"
                      className={MODEL_STROKE_CLASSES[r.model]}
                      strokeWidth={r.isBest ? 2.25 : 1.75}
                      strokeDasharray={r.isBest ? undefined : '5 3'}
                    />
                  )
              )}

              {/* Actual holdout series */}
              <path
                d={buildPath(holdoutPoints.map((h) => h.actual))}
                fill="none"
                className="stroke-slate-900 dark:stroke-slate-100"
                strokeWidth={2.5}
              />
              {holdoutPoints.map((h, i) => (
                <circle
                  key={h.date}
                  cx={xScale(i)}
                  cy={yScale(h.actual)}
                  r={3.5}
                  className="fill-slate-900 dark:fill-slate-100 stroke-white dark:stroke-slate-900"
                  strokeWidth={1.5}
                />
              ))}

              {/* X labels */}
              {holdoutPoints.map((h, i) => (
                <text
                  key={h.date}
                  x={xScale(i)}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px]"
                >
                  {h.label}
                </text>
              ))}
            </svg>
          )}
        </div>
      </div>

      {/* Head-to-Head Scorecard Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
            Out-of-Sample Benchmark Matrix
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ranked ascending by Mean Absolute Percentage Error (MAPE) on the holdout window
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-6">Algorithm</th>
                <th className="py-3 px-4 text-right">MAPE</th>
                <th className="py-3 px-4 text-right">RMSE</th>
                <th className="py-3 px-4 text-right">MAE</th>
                <th className="py-3 px-4 text-right">R²</th>
                <th className="py-3 px-4 text-right">Bias</th>
                <th className="py-3 px-4 text-right">Horizon End</th>
                <th className="py-3 px-6 text-right">Selection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {rows.map((row) => {
                const isSelected = row.model === activeModel;
                return (
                  <tr
                    key={row.model}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-blue-50/50 dark:bg-blue-950/25'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <span>{row.modelName}</span>
                        {row.isBest && (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            · Lowest error
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-md">
                        {MODEL_METADATA[row.model].summary}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatPct(row.metrics.mape)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {formatMetricValue(row.metrics.rmse, dataset)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {formatMetricValue(row.metrics.mae, dataset)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {row.metrics.r2.toFixed(3)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono text-xs tabular-nums ${
                        Math.abs(row.metrics.bias) > 4
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {formatSignedPct(row.metrics.bias)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                      {formatMetricValue(row.forecastEnd, dataset)}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400">
                          <Check className="w-3.5 h-3.5" />
                          Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectModel(row.model)}
                          className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Use Model
                        </button>
                      )}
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
