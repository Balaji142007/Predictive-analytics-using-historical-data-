import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnomalyRecord,
  ConfidenceLevel,
  ForecastOutput,
  HistoricalDataset,
  ScenarioPoint,
} from '../types/analytics';
import { formatCompactAxis, formatMetricValue, formatSignedPct } from '../utils/formatters';

interface ForecastChartProps {
  dataset: HistoricalDataset;
  output: ForecastOutput;
  confidenceLevel: ConfidenceLevel;
  showFitted: boolean;
  showHoldout: boolean;
  showAnomalies: boolean;
  scenarioPoints?: ScenarioPoint[];
  scenarioLabel?: string;
  height?: number;
}

interface UnifiedPoint {
  idx: number;
  date: string;
  label: string;
  isForecast: boolean;
  actual?: number;
  fitted?: number;
  holdoutPred?: number;
  forecast?: number;
  lower?: number;
  upper?: number;
  lower80?: number;
  upper80?: number;
  scenario?: number;
  scenarioDeltaPct?: number;
  anomaly?: AnomalyRecord;
  note?: string;
}

export const ForecastChart: React.FC<ForecastChartProps> = ({
  dataset,
  output,
  confidenceLevel,
  showFitted,
  showHoldout,
  showAnomalies,
  scenarioPoints,
  scenarioLabel,
  height = 380,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(860);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setWidth(Math.floor(entry.contentRect.width));
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const unified = useMemo<UnifiedPoint[]>(() => {
    const anomalyMap = new Map<number, AnomalyRecord>();
    output.anomalies.forEach((a) => anomalyMap.set(a.index, a));

    const holdoutMap = new Map<number, number>();
    output.holdout.forEach((h) => holdoutMap.set(h.index, h.predicted));

    const hist: UnifiedPoint[] = dataset.points.map((pt, i) => ({
      idx: i,
      date: pt.date,
      label: pt.label,
      isForecast: false,
      actual: pt.value,
      fitted: output.fitted[i],
      holdoutPred: holdoutMap.get(i),
      anomaly: anomalyMap.get(i),
      note: pt.note,
    }));

    const baseLen = hist.length;
    const fut: UnifiedPoint[] = output.forecast.map((fp, i) => ({
      idx: baseLen + i,
      date: fp.date,
      label: fp.label,
      isForecast: true,
      forecast: fp.value,
      lower: fp.lower,
      upper: fp.upper,
      lower80: fp.lower80,
      upper80: fp.upper80,
      scenario: scenarioPoints?.[i]?.value,
      scenarioDeltaPct: scenarioPoints?.[i]?.deltaPct,
    }));

    return [...hist, ...fut];
  }, [dataset.points, output, scenarioPoints]);

  const pad = { top: 28, right: 24, bottom: 38, left: 68 };
  const plotW = Math.max(200, width - pad.left - pad.right);
  const plotH = Math.max(160, height - pad.top - pad.bottom);

  const { yMin, yMax, yTicks } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;

    for (const p of unified) {
      const candidates = [
        p.actual,
        showFitted ? p.fitted : undefined,
        showHoldout ? p.holdoutPred : undefined,
        p.forecast,
        p.lower,
        p.upper,
        p.scenario,
      ];
      for (const c of candidates) {
        if (c !== undefined && Number.isFinite(c)) {
          if (c < min) min = c;
          if (c > max) max = c;
        }
      }
    }

    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { yMin: 0, yMax: 100, yTicks: [0, 25, 50, 75, 100] };
    }

    const range = max - min || Math.abs(max) * 0.2 || 10;
    const rawMin = min - range * 0.08;
    const rawMax = max + range * 0.1;

    // Nice tick step calculation
    const tickCount = 5;
    const roughStep = (rawMax - rawMin) / tickCount;
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const norm = roughStep / mag;
    const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
    const step = niceNorm * mag;

    const niceMin = Math.floor(rawMin / step) * step;
    const niceMax = Math.ceil(rawMax / step) * step;
    const finalMin = min >= 0 && niceMin < 0 ? 0 : niceMin;

    const ticks: number[] = [];
    for (let v = finalMin; v <= niceMax + step * 0.1; v += step) {
      ticks.push(Number(v.toFixed(6)));
    }
    return { yMin: finalMin, yMax: ticks[ticks.length - 1] ?? niceMax, yTicks: ticks };
  }, [unified, showFitted, showHoldout]);

  const totalPts = unified.length;
  const histCount = dataset.points.length;

  const xScale = (idx: number) =>
    totalPts <= 1 ? pad.left : pad.left + (idx / (totalPts - 1)) * plotW;

  const yScale = (val: number) => {
    const span = yMax - yMin || 1;
    return pad.top + plotH - ((val - yMin) / span) * plotH;
  };

  // Build SVG polyline/path strings
  const paths = useMemo(() => {
    const buildLine = (pts: Array<{ x: number; y: number }>) =>
      pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');

    const histPts: Array<{ x: number; y: number }> = [];
    const fittedPts: Array<{ x: number; y: number }> = [];
    const holdoutPts: Array<{ x: number; y: number }> = [];
    const forecastPts: Array<{ x: number; y: number }> = [];
    const scenarioPts: Array<{ x: number; y: number }> = [];

    const upperBand: Array<{ x: number; y: number }> = [];
    const lowerBand: Array<{ x: number; y: number }> = [];
    const upperBand80: Array<{ x: number; y: number }> = [];
    const lowerBand80: Array<{ x: number; y: number }> = [];

    const lastHist = unified[histCount - 1];
    if (lastHist && lastHist.actual !== undefined) {
      const origin = { x: xScale(lastHist.idx), y: yScale(lastHist.actual) };
      forecastPts.push(origin);
      upperBand.push(origin);
      lowerBand.push(origin);
      upperBand80.push(origin);
      lowerBand80.push(origin);
      if (scenarioPoints && scenarioPoints.length > 0) {
        scenarioPts.push(origin);
      }
    }

    unified.forEach((p) => {
      const x = xScale(p.idx);
      if (!p.isForecast && p.actual !== undefined) {
        histPts.push({ x, y: yScale(p.actual) });
        if (p.fitted !== undefined) {
          fittedPts.push({ x, y: yScale(p.fitted) });
        }
        if (p.holdoutPred !== undefined) {
          holdoutPts.push({ x, y: yScale(p.holdoutPred) });
        }
      } else if (p.isForecast && p.forecast !== undefined) {
        forecastPts.push({ x, y: yScale(p.forecast) });
        if (p.upper !== undefined && p.lower !== undefined) {
          upperBand.push({ x, y: yScale(p.upper) });
          lowerBand.push({ x, y: yScale(p.lower) });
        }
        if (p.upper80 !== undefined && p.lower80 !== undefined) {
          upperBand80.push({ x, y: yScale(p.upper80) });
          lowerBand80.push({ x, y: yScale(p.lower80) });
        }
        if (p.scenario !== undefined) {
          scenarioPts.push({ x, y: yScale(p.scenario) });
        }
      }
    });

    const buildArea = (
      top: Array<{ x: number; y: number }>,
      bottom: Array<{ x: number; y: number }>
    ) => {
      if (top.length < 2) return '';
      const rev = [...bottom].reverse();
      return (
        buildLine(top) +
        ' ' +
        rev.map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
        ' Z'
      );
    };

    return {
      histPath: buildLine(histPts),
      fittedPath: buildLine(fittedPts),
      holdoutPath: buildLine(holdoutPts),
      forecastPath: buildLine(forecastPts),
      scenarioPath: buildLine(scenarioPts),
      outerBandPath: buildArea(upperBand, lowerBand),
      innerBandPath: buildArea(upperBand80, lowerBand80),
    };
  }, [unified, histCount, plotW, plotH, yMin, yMax, scenarioPoints]);

  // X-axis label stride so labels never overlap
  const xTickIndices = useMemo(() => {
    const maxLabels = Math.max(4, Math.floor(plotW / 86));
    const stride = Math.max(1, Math.ceil(totalPts / maxLabels));
    const indices: number[] = [];
    for (let i = 0; i < totalPts; i += stride) {
      indices.push(i);
    }
    if (indices[indices.length - 1] !== totalPts - 1 && totalPts - 1 - indices[indices.length - 1] > stride * 0.45) {
      indices.push(totalPts - 1);
    }
    return indices;
  }, [totalPts, plotW]);

  const originX = histCount > 0 ? xScale(histCount - 1) : pad.left;

  const handlePointerMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, relX / Math.max(1, plotW)));
    const idx = Math.round(ratio * (totalPts - 1));
    setHoverIdx(idx);
  };

  const activePoint = hoverIdx !== null ? unified[hoverIdx] : null;
  const activeX = activePoint ? xScale(activePoint.idx) : 0;
  const activeY = activePoint
    ? yScale(activePoint.actual ?? activePoint.scenario ?? activePoint.forecast ?? 0)
    : 0;

  // Position tooltip to avoid clipping left or right
  const tooltipOnRight = activeX < width * 0.62;

  return (
    <div ref={containerRef} className="relative w-full select-none">
      {/* Clean Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="h-0.5 w-4 bg-slate-900 dark:bg-slate-100 inline-block" />
            Historical actual
          </span>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-blue-700 dark:border-blue-400 inline-block" />
            Baseline forecast
          </span>
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="h-2.5 w-4 rounded-xs bg-blue-600/18 dark:bg-blue-400/20 inline-block" />
            {confidenceLevel}% &amp; 80% interval
          </span>
          {showHoldout && output.holdout.length > 0 && (
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="h-0.5 w-4 border-t-2 border-dotted border-amber-600 dark:border-amber-400 inline-block" />
              Holdout backtest
            </span>
          )}
          {showFitted && (
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="h-0.5 w-4 bg-slate-400 dark:bg-slate-500 inline-block" />
              In-sample fit
            </span>
          )}
          {scenarioPoints && scenarioPoints.length > 0 && (
            <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-emerald-700 dark:text-emerald-400">
              <span className="h-0.5 w-4 bg-emerald-600 dark:bg-emerald-400 inline-block" />
              {scenarioLabel || 'Active scenario'}
            </span>
          )}
          {showAnomalies && output.anomalies.length > 0 && (
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="h-2 w-2 rotate-45 bg-red-600 dark:bg-red-400 inline-block" />
              Anomaly ({output.anomalies.length})
            </span>
          )}
        </div>
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
          Unit: {dataset.unit}
        </span>
      </div>

      {/* Main SVG Plot */}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block overflow-visible"
        role="img"
        aria-label={`Time-series forecast chart for ${dataset.name}`}
      >
        {/* Forecast region subtle tint */}
        <rect
          x={originX}
          y={pad.top}
          width={Math.max(0, pad.left + plotW - originX)}
          height={plotH}
          className="fill-slate-100/70 dark:fill-slate-800/35"
        />

        {/* Horizontal gridlines & Y-axis labels */}
        {yTicks.map((tick) => {
          const y = yScale(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={pad.left + plotW}
                y1={y}
                y2={y}
                className="stroke-slate-200/90 dark:stroke-slate-800"
                strokeWidth={1}
              />
              <text
                x={pad.left - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 font-mono text-[11px] tabular-nums"
              >
                {formatCompactAxis(tick, dataset)}
              </text>
            </g>
          );
        })}

        {/* Forecast origin vertical divider */}
        <line
          x1={originX}
          x2={originX}
          y1={pad.top}
          y2={pad.top + plotH}
          className="stroke-slate-400 dark:stroke-slate-600"
          strokeWidth={1}
          strokeDasharray="4 4"
        />
        <text
          x={originX - 8}
          y={pad.top - 10}
          textAnchor="end"
          className="fill-slate-500 dark:fill-slate-400 text-[11px] font-medium"
        >
          Historical ({histCount})
        </text>
        <text
          x={originX + 8}
          y={pad.top - 10}
          textAnchor="start"
          className="fill-blue-700 dark:fill-blue-400 text-[11px] font-medium"
        >
          Forecast (+{output.forecast.length})
        </text>

        {/* Confidence interval ribbons */}
        {paths.outerBandPath && (
          <path
            d={paths.outerBandPath}
            className="fill-blue-600/10 dark:fill-blue-400/12"
          />
        )}
        {paths.innerBandPath && (
          <path
            d={paths.innerBandPath}
            className="fill-blue-600/14 dark:fill-blue-400/16"
          />
        )}

        {/* In-sample fitted line */}
        {showFitted && paths.fittedPath && (
          <path
            d={paths.fittedPath}
            fill="none"
            className="stroke-slate-400/80 dark:stroke-slate-500"
            strokeWidth={1.35}
          />
        )}

        {/* Holdout out-of-sample backtest overlay */}
        {showHoldout && paths.holdoutPath && (
          <path
            d={paths.holdoutPath}
            fill="none"
            className="stroke-amber-600 dark:stroke-amber-400"
            strokeWidth={2}
            strokeDasharray="3 3"
          />
        )}

        {/* Historical actuals line */}
        {paths.histPath && (
          <path
            d={paths.histPath}
            fill="none"
            className="stroke-slate-900 dark:stroke-slate-100"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Baseline Forecast line */}
        {paths.forecastPath && (
          <path
            d={paths.forecastPath}
            fill="none"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth={2.25}
            strokeDasharray="6 4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Scenario Comparison line */}
        {paths.scenarioPath && (
          <path
            d={paths.scenarioPath}
            fill="none"
            className="stroke-emerald-600 dark:stroke-emerald-400"
            strokeWidth={2.4}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Anomaly markers on historical series */}
        {showAnomalies &&
          output.anomalies.map((anom) => {
            const cx = xScale(anom.index);
            const cy = yScale(anom.actual);
            return (
              <g key={`anom-${anom.index}`} transform={`translate(${cx}, ${cy})`}>
                <circle
                  r={7}
                  className="fill-red-600/15 dark:fill-red-400/20"
                />
                <polygon
                  points="0,-4.5 4.5,0 0,4.5 -4.5,0"
                  className="fill-red-600 dark:fill-red-400 stroke-white dark:stroke-slate-900"
                  strokeWidth={1}
                />
              </g>
            );
          })}

        {/* X-axis baseline & labels */}
        <line
          x1={pad.left}
          x2={pad.left + plotW}
          y1={pad.top + plotH}
          y2={pad.top + plotH}
          className="stroke-slate-300 dark:stroke-slate-700"
          strokeWidth={1}
        />
        {xTickIndices.map((idx) => {
          const p = unified[idx];
          if (!p) return null;
          return (
            <g key={`x-${idx}`} transform={`translate(${xScale(idx)}, ${pad.top + plotH})`}>
              <line y2={5} className="stroke-slate-300 dark:stroke-slate-700" />
              <text
                y={19}
                textAnchor="middle"
                className={`font-mono text-[11px] tabular-nums ${
                  p.isForecast
                    ? 'fill-blue-700 dark:fill-blue-400 font-medium'
                    : 'fill-slate-500 dark:fill-slate-400'
                }`}
              >
                {p.label}
              </text>
            </g>
          );
        })}

        {/* Hover Crosshair & Active Point */}
        {activePoint && (
          <g className="pointer-events-none">
            <line
              x1={activeX}
              x2={activeX}
              y1={pad.top}
              y2={pad.top + plotH}
              className="stroke-slate-400/80 dark:stroke-slate-500"
              strokeWidth={1}
            />
            {activePoint.actual !== undefined && (
              <circle
                cx={activeX}
                cy={yScale(activePoint.actual)}
                r={4.5}
                className="fill-slate-900 dark:fill-slate-100 stroke-white dark:stroke-slate-900"
                strokeWidth={2}
              />
            )}
            {activePoint.holdoutPred !== undefined && showHoldout && (
              <circle
                cx={activeX}
                cy={yScale(activePoint.holdoutPred)}
                r={4}
                className="fill-amber-600 dark:fill-amber-400 stroke-white dark:stroke-slate-900"
                strokeWidth={1.5}
              />
            )}
            {activePoint.forecast !== undefined && (
              <circle
                cx={activeX}
                cy={yScale(activePoint.forecast)}
                r={4.5}
                className="fill-blue-700 dark:fill-blue-400 stroke-white dark:stroke-slate-900"
                strokeWidth={2}
              />
            )}
            {activePoint.scenario !== undefined && (
              <circle
                cx={activeX}
                cy={yScale(activePoint.scenario)}
                r={4.5}
                className="fill-emerald-600 dark:fill-emerald-400 stroke-white dark:stroke-slate-900"
                strokeWidth={2}
              />
            )}
          </g>
        )}

        {/* Interactive Overlay Hitbox */}
        <rect
          x={pad.left}
          y={pad.top}
          width={plotW}
          height={plotH}
          fill="transparent"
          className="cursor-crosshair"
          onMouseMove={handlePointerMove}
          onMouseLeave={() => setHoverIdx(null)}
        />
      </svg>

      {/* Clamped Floating Tooltip */}
      {activePoint && (
        <div
          className="pointer-events-none absolute z-20 w-60 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/98 dark:bg-slate-900/98 p-3 shadow-lg text-xs"
          style={{
            top: Math.max(36, Math.min(height - 150, activeY - 24)),
            left: tooltipOnRight ? activeX + 14 : Math.max(8, activeX - 254),
          }}
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5 mb-2">
            <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
              {activePoint.date}
            </span>
            <span
              className={`font-medium ${
                activePoint.isForecast
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {activePoint.isForecast ? 'Projected' : 'Historical'}
            </span>
          </div>

          <div className="space-y-1.5 font-mono tabular-nums">
            {activePoint.actual !== undefined && (
              <div className="flex items-center justify-between">
                <span className="font-sans text-slate-600 dark:text-slate-400">Actual</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatMetricValue(activePoint.actual, dataset)}
                </span>
              </div>
            )}
            {activePoint.holdoutPred !== undefined && showHoldout && (
              <div className="flex items-center justify-between">
                <span className="font-sans text-amber-700 dark:text-amber-400">Holdout pred.</span>
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  {formatMetricValue(activePoint.holdoutPred, dataset)}
                </span>
              </div>
            )}
            {activePoint.fitted !== undefined && showFitted && (
              <div className="flex items-center justify-between">
                <span className="font-sans text-slate-500 dark:text-slate-400">In-sample fit</span>
                <span className="text-slate-700 dark:text-slate-300">
                  {formatMetricValue(activePoint.fitted, dataset)}
                </span>
              </div>
            )}
            {activePoint.forecast !== undefined && (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-sans text-blue-700 dark:text-blue-400">Baseline</span>
                  <span className="font-semibold text-blue-700 dark:text-blue-400">
                    {formatMetricValue(activePoint.forecast, dataset)}
                  </span>
                </div>
                {activePoint.lower !== undefined && activePoint.upper !== undefined && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-sans">{confidenceLevel}% range</span>
                    <span>
                      {formatMetricValue(activePoint.lower, dataset)} –{' '}
                      {formatMetricValue(activePoint.upper, dataset)}
                    </span>
                  </div>
                )}
              </>
            )}
            {activePoint.scenario !== undefined && (
              <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="font-sans text-emerald-700 dark:text-emerald-400">
                  {scenarioLabel || 'Scenario'}
                </span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatMetricValue(activePoint.scenario, dataset)}{' '}
                  <span className="font-normal">
                    ({formatSignedPct(activePoint.scenarioDeltaPct ?? 0)})
                  </span>
                </span>
              </div>
            )}
          </div>

          {activePoint.anomaly && showAnomalies && (
            <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-red-700 dark:text-red-400">
              Anomaly · {activePoint.anomaly.direction === 'spike' ? 'Spike' : 'Drop'} (
              <span className="font-mono">
                {activePoint.anomaly.zScore > 0 ? '+' : ''}
                {activePoint.anomaly.zScore.toFixed(2)}σ
              </span>
              )
            </div>
          )}

          {activePoint.note && (
            <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 font-sans text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
              {activePoint.note}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
