import React, { useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  ConfidenceLevel,
  ForecastOutput,
  HistoricalDataset,
  ScenarioConfig,
} from '../types/analytics';
import { runScenarioSimulation } from '../engine/forecasting';
import { formatMetricValue, formatSignedPct } from '../utils/formatters';
import { ForecastChart } from './ForecastChart';

interface ScenarioPlannerViewProps {
  dataset: HistoricalDataset;
  baseline: ForecastOutput;
  confidenceLevel: ConfidenceLevel;
  scenario: ScenarioConfig;
  onScenarioChange: (next: ScenarioConfig) => void;
}

export const DEFAULT_SCENARIO: ScenarioConfig = {
  name: 'Upside Expansion',
  growthShiftPct: 8,
  seasonalMultiplier: 1.0,
  shockMagnitudePct: 0,
  shockStartStep: 3,
  shockType: 'temporary',
  shockDecayPeriods: 4,
};

const SCENARIO_PRESETS: Array<{ label: string; config: ScenarioConfig }> = [
  {
    label: 'Upside Expansion',
    config: {
      name: 'Upside Expansion',
      growthShiftPct: 12,
      seasonalMultiplier: 1.1,
      shockMagnitudePct: 0,
      shockStartStep: 3,
      shockType: 'temporary',
      shockDecayPeriods: 4,
    },
  },
  {
    label: 'Demand Pullback',
    config: {
      name: 'Demand Pullback',
      growthShiftPct: -8,
      seasonalMultiplier: 0.9,
      shockMagnitudePct: -10,
      shockStartStep: 2,
      shockType: 'temporary',
      shockDecayPeriods: 5,
    },
  },
  {
    label: 'Structural Step-Up',
    config: {
      name: 'Structural Step-Up',
      growthShiftPct: 4,
      seasonalMultiplier: 1.0,
      shockMagnitudePct: 15,
      shockStartStep: 4,
      shockType: 'permanent',
      shockDecayPeriods: 4,
    },
  },
  {
    label: 'Zero Shift (Baseline)',
    config: {
      name: 'Baseline',
      growthShiftPct: 0,
      seasonalMultiplier: 1.0,
      shockMagnitudePct: 0,
      shockStartStep: 1,
      shockType: 'temporary',
      shockDecayPeriods: 4,
    },
  },
];

export const ScenarioPlannerView: React.FC<ScenarioPlannerViewProps> = ({
  dataset,
  baseline,
  confidenceLevel,
  scenario,
  onScenarioChange,
}) => {
  const simulatedPoints = useMemo(
    () => runScenarioSimulation(baseline, dataset, scenario),
    [baseline, dataset, scenario]
  );

  const summary = useMemo(() => {
    const baselineTotal = baseline.forecast.reduce((s, p) => s + p.value, 0);
    const scenarioTotal = simulatedPoints.reduce((s, p) => s + p.value, 0);
    const deltaTotal = scenarioTotal - baselineTotal;
    const deltaTotalPct =
      Math.abs(baselineTotal) > 1e-6 ? (deltaTotal / Math.abs(baselineTotal)) * 100 : 0;

    const endBase = baseline.forecast[baseline.forecast.length - 1]?.value ?? 0;
    const endScen = simulatedPoints[simulatedPoints.length - 1]?.value ?? 0;
    const endDeltaPct = Math.abs(endBase) > 1e-6 ? ((endScen - endBase) / Math.abs(endBase)) * 100 : 0;

    const peakScen = simulatedPoints.reduce(
      (best, p) => (p.value > best.value ? p : best),
      simulatedPoints[0]
    );

    return {
      baselineTotal,
      scenarioTotal,
      deltaTotal,
      deltaTotalPct,
      endScen,
      endDeltaPct,
      peakScen,
    };
  }, [baseline.forecast, simulatedPoints]);

  const maxStep = Math.max(1, baseline.forecast.length);

  return (
    <div className="space-y-6">
      {/* Header & Presets */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            What-If Scenario Planner
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stress-test the {baseline.modelName} forecast against growth acceleration, cyclical volatility, or discrete demand shocks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                onScenarioChange({
                  ...preset.config,
                  shockStartStep: Math.min(preset.config.shockStartStep, maxStep),
                })
              }
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split: Driver Controls + Visual Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Driver Controls */}
        <div className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
          <div className="px-5 py-4 flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
              Scenario Drivers
            </h2>
            <button
              type="button"
              onClick={() =>
                onScenarioChange({
                  name: 'Baseline',
                  growthShiftPct: 0,
                  seasonalMultiplier: 1.0,
                  shockMagnitudePct: 0,
                  shockStartStep: 1,
                  shockType: 'temporary',
                  shockDecayPeriods: 4,
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>

          <div className="p-5 space-y-5">
            {/* Scenario Name */}
            <div>
              <label
                htmlFor="scenario-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Scenario label
              </label>
              <input
                id="scenario-name"
                type="text"
                value={scenario.name}
                onChange={(e) => onScenarioChange({ ...scenario, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
            </div>

            {/* Annualized Growth Drift */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="growth-shift" className="font-medium text-slate-700 dark:text-slate-300">
                  Annualized growth shift
                </label>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatSignedPct(scenario.growthShiftPct, 0)} / yr
                </span>
              </div>
              <input
                id="growth-shift"
                type="range"
                min={-25}
                max={40}
                step={1}
                value={scenario.growthShiftPct}
                onChange={(e) =>
                  onScenarioChange({ ...scenario, growthShiftPct: parseInt(e.target.value, 10) })
                }
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-1">
                <span>-25%</span>
                <span>0%</span>
                <span>+40%</span>
              </div>
            </div>

            {/* Seasonal Amplitude */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="seasonal-amp" className="font-medium text-slate-700 dark:text-slate-300">
                  Seasonal amplitude
                </label>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {scenario.seasonalMultiplier.toFixed(2)}×
                </span>
              </div>
              <input
                id="seasonal-amp"
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                value={scenario.seasonalMultiplier}
                onChange={(e) =>
                  onScenarioChange({
                    ...scenario,
                    seasonalMultiplier: parseFloat(e.target.value),
                  })
                }
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-1">
                <span>0.5× (Flatter)</span>
                <span>1.0×</span>
                <span>1.8× (Sharper)</span>
              </div>
            </div>

            {/* Structural / Demand Shock */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="shock-mag" className="font-medium text-slate-700 dark:text-slate-300">
                    Discrete event shock
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatSignedPct(scenario.shockMagnitudePct, 0)}
                  </span>
                </div>
                <input
                  id="shock-mag"
                  type="range"
                  min={-35}
                  max={35}
                  step={1}
                  value={scenario.shockMagnitudePct}
                  onChange={(e) =>
                    onScenarioChange({
                      ...scenario,
                      shockMagnitudePct: parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="shock-start"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Onset period
                  </label>
                  <select
                    id="shock-start"
                    value={Math.min(scenario.shockStartStep, maxStep)}
                    onChange={(e) =>
                      onScenarioChange({
                        ...scenario,
                        shockStartStep: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {baseline.forecast.map((fp) => (
                      <option key={fp.step} value={fp.step}>
                        +{fp.step} ({fp.date})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Shock profile
                  </span>
                  <div className="grid grid-cols-2 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                    <button
                      type="button"
                      onClick={() => onScenarioChange({ ...scenario, shockType: 'temporary' })}
                      className={`py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                        scenario.shockType === 'temporary'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Decay
                    </button>
                    <button
                      type="button"
                      onClick={() => onScenarioChange({ ...scenario, shockType: 'permanent' })}
                      className={`py-1 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                        scenario.shockType === 'permanent'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Step
                    </button>
                  </div>
                </div>
              </div>

              {scenario.shockType === 'temporary' && scenario.shockMagnitudePct !== 0 && (
                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <label htmlFor="shock-decay" className="font-medium text-slate-700 dark:text-slate-300">
                      Recovery duration
                    </label>
                    <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                      {scenario.shockDecayPeriods} periods
                    </span>
                  </div>
                  <input
                    id="shock-decay"
                    type="range"
                    min={1}
                    max={12}
                    step={1}
                    value={scenario.shockDecayPeriods}
                    onChange={(e) =>
                      onScenarioChange({
                        ...scenario,
                        shockDecayPeriods: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full cursor-pointer"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Impact KPIs + Chart */}
        <div className="xl:col-span-8 space-y-6">
          {/* Scenario Impact Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Cumulative Horizon Impact
              </div>
              <div
                className={`mt-1 font-mono text-lg font-semibold tabular-nums ${
                  summary.deltaTotal > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : summary.deltaTotal < 0
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {summary.deltaTotal >= 0 ? '+' : ''}
                {formatMetricValue(summary.deltaTotal, dataset)}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {formatSignedPct(summary.deltaTotalPct)} vs. baseline total
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Scenario End Value
              </div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatMetricValue(summary.endScen, dataset)}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {formatSignedPct(summary.endDeltaPct)} at {baseline.forecast[baseline.forecast.length - 1]?.date}
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Scenario Peak Period
              </div>
              <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {summary.peakScen ? formatMetricValue(summary.peakScen.value, dataset) : '—'}
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono">
                {summary.peakScen?.date ?? '—'}
              </div>
            </div>
          </div>

          {/* Trajectory Comparison Chart */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6">
            <ForecastChart
              dataset={dataset}
              output={baseline}
              confidenceLevel={confidenceLevel}
              showFitted={false}
              showHoldout={false}
              showAnomalies={false}
              scenarioPoints={simulatedPoints}
              scenarioLabel={scenario.name || 'Scenario'}
              height={340}
            />
          </div>
        </div>
      </div>

      {/* Period-by-Period Scenario Variance Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-display font-semibold text-slate-900 dark:text-slate-100">
            Period-by-Period Variance Schedule
          </h2>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Baseline Total: {formatMetricValue(summary.baselineTotal, dataset)} · Scenario Total:{' '}
            {formatMetricValue(summary.scenarioTotal, dataset)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-6">Period</th>
                <th className="py-2.5 px-4 text-right">Baseline Forecast</th>
                <th className="py-2.5 px-4 text-right">{scenario.name || 'Scenario'}</th>
                <th className="py-2.5 px-4 text-right">Variance</th>
                <th className="py-2.5 px-6 text-right">Variance (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {simulatedPoints.map((pt) => (
                <tr
                  key={pt.date}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 px-6 font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                    {pt.date}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                    {formatMetricValue(pt.baseline, dataset)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatMetricValue(pt.value, dataset)}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono text-xs tabular-nums ${
                      pt.delta > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : pt.delta < 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {pt.delta >= 0 ? '+' : ''}
                    {formatMetricValue(pt.delta, dataset)}
                  </td>
                  <td
                    className={`py-2.5 px-6 text-right font-mono text-xs font-medium tabular-nums ${
                      pt.deltaPct > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : pt.deltaPct < 0
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {formatSignedPct(pt.deltaPct)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
