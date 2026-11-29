import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ForecastOutput, HistoricalDataset } from '../types/analytics';
import { formatCompactAxis, formatMetricValue } from '../utils/formatters';

interface DecompositionViewProps {
  dataset: HistoricalDataset;
  output: ForecastOutput;
  anomalyThreshold: number;
  onAnomalyThresholdChange: (val: number) => void;
}

interface SubChartProps {
  title: string;
  subtitle: string;
  values: Array<number | null>;
  labels: string[];
  colorClass: string;
  zeroLine?: boolean;
  thresholdBand?: number;
  anomalyIndices?: Set<number>;
  dataset: HistoricalDataset;
  width: number;
}

const MiniSeriesChart: React.FC<SubChartProps> = ({
  title,
  subtitle,
  values,
  labels,
  colorClass,
  zeroLine,
  thresholdBand,
  anomalyIndices,
  dataset,
  width,
}) => {
  const height = 144;
  const pad = { top: 14, right: 18, bottom: 24, left: 62 };
  const plotW = Math.max(180, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;

  const { yMin, yMax, path, zeroY } = useMemo(() => {
    const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
    let min = nums.length ? Math.min(...nums) : 0;
    let max = nums.length ? Math.max(...nums) : 1;

    if (zeroLine) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }
    if (thresholdBand !== undefined) {
      min = Math.min(min, -thresholdBand * 1.15);
      max = Math.max(max, thresholdBand * 1.15);
    }

    const span = max - min || 1;
    const yMinPad = min - span * 0.1;
    const yMaxPad = max + span * 0.1;

    const xScale = (i: number) =>
      values.length <= 1 ? pad.left : pad.left + (i / (values.length - 1)) * plotW;
    const yScale = (v: number) =>
      pad.top + plotH - ((v - yMinPad) / (yMaxPad - yMinPad || 1)) * plotH;

    let d = '';
    values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) return;
      d += `${d ? 'L' : 'M'}${xScale(i).toFixed(1)},${yScale(v).toFixed(1)} `;
    });

    return {
      yMin: yMinPad,
      yMax: yMaxPad,
      path: d,
      zeroY: yScale(0),
    };
  }, [values, plotW, plotH, zeroLine, thresholdBand]);

  const xScale = (i: number) =>
    values.length <= 1 ? pad.left : pad.left + (i / (values.length - 1)) * plotW;
  const yScale = (v: number) =>
    pad.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  const ticks = [yMin, (yMin + yMax) / 2, yMax];
  const stride = Math.max(1, Math.ceil(labels.length / Math.max(4, Math.floor(plotW / 95))));

  return (
    <div className="px-6 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
        <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</span>
      </div>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block">
        {ticks.map((t, i) => {
          const y = yScale(t);
          return (
            <g key={i}>
              <line
                x1={pad.left}
                x2={pad.left + plotW}
                y1={y}
                y2={y}
                className="stroke-slate-200/80 dark:stroke-slate-800"
                strokeWidth={1}
              />
              <text
                x={pad.left - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px] tabular-nums"
              >
                {formatCompactAxis(t, dataset)}
              </text>
            </g>
          );
        })}

        {zeroLine && zeroY >= pad.top && zeroY <= pad.top + plotH && (
          <line
            x1={pad.left}
            x2={pad.left + plotW}
            y1={zeroY}
            y2={zeroY}
            className="stroke-slate-400 dark:stroke-slate-600"
            strokeDasharray="3 3"
          />
        )}

        {thresholdBand !== undefined && (
          <>
            <rect
              x={pad.left}
              y={Math.max(pad.top, yScale(thresholdBand))}
              width={plotW}
              height={Math.max(
                0,
                Math.min(pad.top + plotH, yScale(-thresholdBand)) -
                  Math.max(pad.top, yScale(thresholdBand))
              )}
              className="fill-slate-100/80 dark:fill-slate-800/50"
            />
            <line
              x1={pad.left}
              x2={pad.left + plotW}
              y1={yScale(thresholdBand)}
              y2={yScale(thresholdBand)}
              className="stroke-red-500/60 dark:stroke-red-400/60"
              strokeDasharray="4 4"
            />
            <line
              x1={pad.left}
              x2={pad.left + plotW}
              y1={yScale(-thresholdBand)}
              y2={yScale(-thresholdBand)}
              className="stroke-red-500/60 dark:stroke-red-400/60"
              strokeDasharray="4 4"
            />
          </>
        )}

        {thresholdBand !== undefined ? (
          // Stem plot for residuals
          values.map((v, i) => {
            if (v === null) return null;
            const x = xScale(i);
            const y = yScale(v);
            const isAnom = anomalyIndices?.has(i);
            return (
              <g key={i}>
                <line
                  x1={x}
                  x2={x}
                  y1={zeroY}
                  y2={y}
                  className={
                    isAnom
                      ? 'stroke-red-600 dark:stroke-red-400'
                      : 'stroke-slate-400 dark:stroke-slate-500'
                  }
                  strokeWidth={isAnom ? 2 : 1.5}
                />
                <circle
                  cx={x}
                  cy={y}
                  r={isAnom ? 3.5 : 2}
                  className={
                    isAnom
                      ? 'fill-red-600 dark:fill-red-400'
                      : 'fill-slate-600 dark:fill-slate-400'
                  }
                />
              </g>
            );
          })
        ) : (
          <path
            d={path}
            fill="none"
            className={colorClass}
            strokeWidth={1.85}
            strokeLinejoin="round"
          />
        )}

        {labels.map((lbl, i) =>
          i % stride === 0 ? (
            <text
              key={i}
              x={xScale(i)}
              y={height - 6}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
            >
              {lbl}
            </text>
          ) : null
        )}
      </svg>
    </div>
  );
};

export const DecompositionView: React.FC<DecompositionViewProps> = ({
  dataset,
  output,
  anomalyThreshold,
  onAnomalyThresholdChange,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(820);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setChartWidth(Math.max(320, Math.floor(entry.contentRect.width) - 48));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const labels = useMemo(() => output.decomposition.map((d) => d.label), [output.decomposition]);
  const anomalyIndices = useMemo(
    () => new Set(output.anomalies.map((a) => a.index)),
    [output.anomalies]
  );

  // Compute residual threshold in native units for the stem chart band
  const residualThresholdUnits = useMemo(() => {
    const valid = output.decomposition.find(
      (d) => d.zScore !== null && Math.abs(d.zScore) > 0.05 && d.residual !== null
    );
    if (!valid || !valid.zScore || !valid.residual) return 0;
    const unitStd = Math.abs(valid.residual / valid.zScore);
    return unitStd * anomalyThreshold;
  }, [output.decomposition, anomalyThreshold]);

  // Quantify signal strengths (variance share)
  const componentStats = useMemo(() => {
    const seasonalVals = output.decomposition.map((d) => d.seasonal);
    const seasonalRange =
      (seasonalVals.length ? Math.max(...seasonalVals) - Math.min(...seasonalVals) : 0);
    const trendVals = output.decomposition
      .map((d) => d.trend)
      .filter((v): v is number => v !== null);
    const trendChange =
      trendVals.length >= 2 ? trendVals[trendVals.length - 1] - trendVals[0] : 0;
    const resVals = output.decomposition
      .map((d) => d.residual)
      .filter((v): v is number => v !== null);
    const resStd = Math.sqrt(
      resVals.reduce((s, v) => s + v * v, 0) / Math.max(1, resVals.length)
    );
    return { seasonalRange, trendChange, resStd };
  }, [output.decomposition]);

  return (
    <div className="space-y-6">
      {/* Header & Sensitivity Control */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            Time-Series Decomposition &amp; Anomalies
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Additive decomposition separating {dataset.name} into long-run trend, {dataset.seasonLength}-period seasonal cycle, and irregular residuals.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5">
          <label
            htmlFor="anomaly-z-slider"
            className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap"
          >
            Anomaly threshold
          </label>
          <input
            id="anomaly-z-slider"
            type="range"
            min={1.5}
            max={3.5}
            step={0.1}
            value={anomalyThreshold}
            onChange={(e) => onAnomalyThresholdChange(parseFloat(e.target.value))}
            className="w-28 cursor-pointer"
          />
          <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums w-10 text-right">
            ±{anomalyThreshold.toFixed(1)}σ
          </span>
        </div>
      </div>

      {/* Component Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Net Trend Shift</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {componentStats.trendChange >= 0 ? '+' : ''}
            {formatMetricValue(componentStats.trendChange, dataset)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Start to end centered trend
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Seasonal Swing</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatMetricValue(componentStats.seasonalRange, dataset)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Peak-to-trough ({dataset.seasonLength}-period cycle)
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Residual Volatility (σ)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatMetricValue(componentStats.resStd, dataset)}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Unexplained noise std. dev.
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Flagged Anomalies</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {output.anomalies.length}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Outside ±{anomalyThreshold.toFixed(1)}σ residual band
          </div>
        </div>
      </div>

      {/* 4 Synchronized Decomposition Panels */}
      <div
        ref={wrapRef}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800"
      >
        <MiniSeriesChart
          title="Observed Series"
          subtitle="Raw historical measurements"
          values={output.decomposition.map((d) => d.observed)}
          labels={labels}
          colorClass="stroke-slate-900 dark:stroke-slate-100"
          dataset={dataset}
          width={chartWidth}
        />
        <MiniSeriesChart
          title="Trend Component"
          subtitle="Centered moving average underlying trajectory"
          values={output.decomposition.map((d) => d.trend)}
          labels={labels}
          colorClass="stroke-blue-700 dark:stroke-blue-400"
          dataset={dataset}
          width={chartWidth}
        />
        <MiniSeriesChart
          title="Seasonal Component"
          subtitle={`Repeating ${dataset.seasonLength}-period cyclical offset`}
          values={output.decomposition.map((d) => d.seasonal)}
          labels={labels}
          colorClass="stroke-teal-700 dark:stroke-teal-400"
          zeroLine
          dataset={dataset}
          width={chartWidth}
        />
        <MiniSeriesChart
          title="Irregular Residuals"
          subtitle={`Observed − (Trend + Seasonal) · Red lines show ±${anomalyThreshold.toFixed(1)}σ cutoff`}
          values={output.decomposition.map((d) => d.residual)}
          labels={labels}
          colorClass="stroke-slate-600 dark:stroke-slate-400"
          zeroLine
          thresholdBand={residualThresholdUnits}
          anomalyIndices={anomalyIndices}
          dataset={dataset}
          width={chartWidth}
        />
      </div>

      {/* Anomaly Diagnostics Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
              Detected Historical Anomalies
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Observations deviating significantly from trend and seasonal expectations
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {output.anomalies.length} of {dataset.points.length} periods
          </span>
        </div>

        {output.anomalies.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No anomalies exceed ±{anomalyThreshold.toFixed(1)}σ. Lower the sensitivity threshold above to inspect milder residual deviations.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-6">Period</th>
                  <th className="py-2.5 px-4">Classification</th>
                  <th className="py-2.5 px-4 text-right">Actual</th>
                  <th className="py-2.5 px-4 text-right">Expected</th>
                  <th className="py-2.5 px-4 text-right">Residual</th>
                  <th className="py-2.5 px-6 text-right">Z-Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {output.anomalies.map((anom) => (
                  <tr
                    key={anom.index}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-6 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {anom.date}
                    </td>
                    <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          anom.direction === 'spike'
                            ? 'font-medium text-amber-700 dark:text-amber-400'
                            : 'font-medium text-red-700 dark:text-red-400'
                        }
                      >
                        {anom.direction === 'spike' ? 'Positive spike' : 'Negative drop'}
                      </span>
                      {dataset.points[anom.index]?.note && (
                        <span className="text-slate-500 dark:text-slate-400">
                          {' '}
                          · {dataset.points[anom.index].note}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                      {formatMetricValue(anom.actual, dataset)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                      {formatMetricValue(anom.expected, dataset)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                      {anom.residual >= 0 ? '+' : ''}
                      {formatMetricValue(anom.residual, dataset)}
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono text-xs font-semibold tabular-nums text-red-700 dark:text-red-400">
                      {anom.zScore >= 0 ? '+' : ''}
                      {anom.zScore.toFixed(2)}σ
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
