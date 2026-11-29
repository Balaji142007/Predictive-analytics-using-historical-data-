import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Database,
  Download,
  GitBranch,
  Layers,
  Menu,
  Moon,
  Plus,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SAMPLE_DATASETS } from './data/sampleDatasets';
import {
  DataPoint,
  HistoricalDataset,
  ModelParameters,
  ScenarioConfig,
  WorkspaceView,
} from './types/analytics';
import { compareAllModels, runForecast } from './engine/forecasting';
import { exportForecastCsv } from './engine/csvParser';
import { ForecastStudioView } from './components/ForecastStudioView';
import { ModelComparisonView } from './components/ModelComparisonView';
import { DecompositionView } from './components/DecompositionView';
import { DEFAULT_SCENARIO, ScenarioPlannerView } from './components/ScenarioPlannerView';
import { HistoricalDataView } from './components/HistoricalDataView';
import { ImportModal } from './components/ImportModal';

const STORAGE_KEY_DATASETS = 'meridian_forecast_custom_datasets_v1';
const STORAGE_KEY_THEME = 'meridian_forecast_theme_v1';

const DEFAULT_PARAMS: ModelParameters = {
  model: 'holt-winters-multiplicative',
  horizon: 12,
  confidenceLevel: 95,
  holdoutPeriods: 8,
  autoOptimize: true,
  alpha: 0.35,
  beta: 0.15,
  gamma: 0.3,
  damping: 0.96,
  polynomialDegree: 1,
  maWindow: 6,
  anomalyThreshold: 2.2,
};

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'studio', label: 'Forecast Studio', icon: Activity },
  { id: 'comparison', label: 'Model Comparison', icon: BarChart3 },
  { id: 'decomposition', label: 'Decomposition', icon: Layers },
  { id: 'scenarios', label: 'Scenario Planner', icon: GitBranch },
  { id: 'data', label: 'Historical Data', icon: Database },
];

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_THEME) === 'dark';
    } catch {
      return false;
    }
  });

  const [datasets, setDatasets] = useState<HistoricalDataset[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DATASETS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return [...SAMPLE_DATASETS, ...parsed];
        }
      }
    } catch {
      // Ignore malformed storage
    }
    return SAMPLE_DATASETS;
  });

  const [activeDatasetId, setActiveDatasetId] = useState<string>(SAMPLE_DATASETS[0].id);
  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const [params, setParams] = useState<ModelParameters>(DEFAULT_PARAMS);
  const [scenario, setScenario] = useState<ScenarioConfig>(DEFAULT_SCENARIO);
  const [importOpen, setImportOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEY_THEME, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  // Persist user-imported datasets
  useEffect(() => {
    try {
      const customOnly = datasets.filter((d) => d.isCustom);
      localStorage.setItem(STORAGE_KEY_DATASETS, JSON.stringify(customOnly));
    } catch {
      // Ignore storage quota errors
    }
  }, [datasets]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) ?? datasets[0],
    [datasets, activeDatasetId]
  );

  // Core forecasting computation
  const forecastOutput = useMemo(
    () => runForecast(activeDataset, params),
    [activeDataset, params]
  );

  // Head-to-head backtest comparison across all 5 algorithms
  const comparisonRows = useMemo(
    () => compareAllModels(activeDataset, params),
    [activeDataset, params.horizon, params.confidenceLevel, params.holdoutPeriods, params.polynomialDegree, params.maWindow]
  );

  const handleParamsChange = (patch: Partial<ModelParameters>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  };

  const handleImportDataset = (newDs: HistoricalDataset) => {
    setDatasets((prev) => [...prev, newDs]);
    setActiveDatasetId(newDs.id);
    setActiveView('studio');
    setMobileMenuOpen(false);
  };

  const handleDeleteCustomDataset = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDatasets((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeDatasetId === id && next[0]) {
        setActiveDatasetId(next[0].id);
      }
      return next;
    });
  };

  const handleUpdatePoint = (pointId: string, value: number, note?: string) => {
    setDatasets((prev) =>
      prev.map((ds) =>
        ds.id !== activeDataset.id
          ? ds
          : {
              ...ds,
              points: ds.points.map((pt) =>
                pt.id === pointId ? { ...pt, value, note } : pt
              ),
            }
      )
    );
  };

  const handleAddPoint = (point: DataPoint) => {
    setDatasets((prev) =>
      prev.map((ds) =>
        ds.id !== activeDataset.id
          ? ds
          : { ...ds, points: [...ds.points, point] }
      )
    );
  };

  const handleDeletePoint = (pointId: string) => {
    setDatasets((prev) =>
      prev.map((ds) =>
        ds.id !== activeDataset.id
          ? ds
          : { ...ds, points: ds.points.filter((pt) => pt.id !== pointId) }
      )
    );
  };

  const activeViewLabel = NAV_ITEMS.find((n) => n.id === activeView)?.label ?? 'Forecast Studio';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand Mark */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            className="text-blue-700 dark:text-blue-400 shrink-0"
            aria-hidden="true"
          >
            <rect
              x="2.5"
              y="2.5"
              width="19"
              height="19"
              rx="4"
              stroke="currentColor"
              strokeWidth="1.75"
            />
            <path
              d="M6 15.5L10 11.5L13.5 14L18 8.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="18" cy="8.5" r="1.5" fill="currentColor" />
          </svg>
          <span className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Meridian Forecast
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close sidebar"
          className="lg:hidden p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Workspace Views */}
      <div className="p-3 space-y-1">
        <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
          Workbench
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive
                    ? 'text-blue-700 dark:text-blue-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Historical Datasets Switcher */}
      <div className="flex-1 overflow-y-auto px-3 py-2 border-t border-slate-100 dark:border-slate-800/80">
        <div className="px-2.5 py-1.5 flex items-center justify-between">
          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
            Historical Series
          </span>
          <button
            type="button"
            onClick={() => {
              setImportOpen(true);
              setMobileMenuOpen(false);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Import
          </button>
        </div>

        <div className="mt-1 space-y-0.5">
          {datasets.map((ds) => {
            const selected = ds.id === activeDataset.id;
            return (
              <div
                key={ds.id}
                onClick={() => {
                  setActiveDatasetId(ds.id);
                  setMobileMenuOpen(false);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveDatasetId(ds.id);
                    setMobileMenuOpen(false);
                  }
                }}
                className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md cursor-pointer transition-colors ${
                  selected
                    ? 'bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{ds.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                    {ds.points.length} {ds.frequency.slice(0, 2)} · {ds.category}
                  </div>
                </div>
                {ds.isCustom && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteCustomDataset(ds.id, e)}
                    aria-label={`Remove dataset ${ds.name}`}
                    className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Theme Toggle */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => setDarkMode((v) => !v)}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
        >
          <span>{darkMode ? 'Light appearance' : 'Dark appearance'}</span>
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">{SidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left + 1-2 Actions Right */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate"
            >
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                Series
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <span className="text-slate-600 dark:text-slate-400 truncate max-w-[140px] sm:max-w-[220px]">
                {activeDataset.name}
              </span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {activeViewLabel}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Import Data</span>
              <span className="sm:hidden">Import</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportForecastCsv(activeDataset, forecastOutput, params.confidenceLevel)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeView === 'studio' && (
            <ForecastStudioView
              dataset={activeDataset}
              params={params}
              output={forecastOutput}
              onParamsChange={handleParamsChange}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'comparison' && (
            <ModelComparisonView
              dataset={activeDataset}
              rows={comparisonRows}
              activeModel={params.model}
              holdoutPeriods={params.holdoutPeriods}
              onHoldoutChange={(holdoutPeriods) => handleParamsChange({ holdoutPeriods })}
              onSelectModel={(model) => {
                handleParamsChange({ model, autoOptimize: true });
                setActiveView('studio');
              }}
            />
          )}

          {activeView === 'decomposition' && (
            <DecompositionView
              dataset={activeDataset}
              output={forecastOutput}
              anomalyThreshold={params.anomalyThreshold}
              onAnomalyThresholdChange={(anomalyThreshold) =>
                handleParamsChange({ anomalyThreshold })
              }
            />
          )}

          {activeView === 'scenarios' && (
            <ScenarioPlannerView
              dataset={activeDataset}
              baseline={forecastOutput}
              confidenceLevel={params.confidenceLevel}
              scenario={scenario}
              onScenarioChange={setScenario}
            />
          )}

          {activeView === 'data' && (
            <HistoricalDataView
              dataset={activeDataset}
              output={forecastOutput}
              onUpdatePoint={handleUpdatePoint}
              onAddPoint={handleAddPoint}
              onDeletePoint={handleDeletePoint}
              onOpenImport={() => setImportOpen(true)}
            />
          )}
        </main>
      </div>

      {/* CSV / JSON Importer Modal */}
      <ImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImportDataset}
      />
    </div>
  );
}
