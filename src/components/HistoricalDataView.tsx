import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, Upload } from 'lucide-react';
import { DataPoint, ForecastOutput, HistoricalDataset } from '../types/analytics';
import { generateFuturePeriods } from '../engine/forecasting';
import { formatMetricValue } from '../utils/formatters';

interface HistoricalDataViewProps {
  dataset: HistoricalDataset;
  output: ForecastOutput;
  onUpdatePoint: (id: string, value: number, note?: string) => void;
  onAddPoint: (point: DataPoint) => void;
  onDeletePoint: (id: string) => void;
  onOpenImport: () => void;
}

export const HistoricalDataView: React.FC<HistoricalDataViewProps> = ({
  dataset,
  output,
  onUpdatePoint,
  onAddPoint,
  onDeletePoint,
  onOpenImport,
}) => {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'anomalies'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editNote, setEditNote] = useState('');

  // Quick add next period state
  const suggestedNext = useMemo(() => {
    const last = dataset.points[dataset.points.length - 1];
    if (!last) return { date: '2026-11', label: 'Nov 26' };
    return generateFuturePeriods(last, dataset.frequency, 1)[0];
  }, [dataset]);

  const [newDate, setNewDate] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newNote, setNewNote] = useState('');
  const [addError, setAddError] = useState('');

  const anomalyMap = useMemo(() => {
    const map = new Map<number, number>();
    output.anomalies.forEach((a) => map.set(a.index, a.zScore));
    return map;
  }, [output.anomalies]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.points
      .map((pt, idx) => ({
        pt,
        idx,
        fitted: output.fitted[idx],
        residual: output.decomposition[idx]?.residual ?? pt.value - (output.fitted[idx] ?? pt.value),
        zScore: anomalyMap.get(idx),
      }))
      .filter((row) => {
        if (filterMode === 'anomalies' && row.zScore === undefined) return false;
        if (!q) return true;
        return (
          row.pt.date.toLowerCase().includes(q) ||
          row.pt.label.toLowerCase().includes(q) ||
          (row.pt.note ?? '').toLowerCase().includes(q) ||
          String(row.pt.value).includes(q)
        );
      })
      .reverse(); // Most recent observations first
  }, [dataset.points, output, anomalyMap, query, filterMode]);

  const startEdit = (pt: DataPoint) => {
    setEditingId(pt.id);
    setEditValue(String(pt.value));
    setEditNote(pt.note ?? '');
  };

  const commitEdit = (id: string) => {
    const parsed = parseFloat(editValue);
    if (Number.isFinite(parsed)) {
      onUpdatePoint(id, parsed, editNote.trim() || undefined);
    }
    setEditingId(null);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = parseFloat(newValue);
    if (!Number.isFinite(numeric)) {
      setAddError('Enter a valid numeric measurement.');
      return;
    }
    const dateStr = (newDate.trim() || suggestedNext.date);
    const labelStr = newDate.trim() ? dateStr.slice(0, 10) : suggestedNext.label;
    onAddPoint({
      id: `pt-${Date.now()}`,
      date: dateStr,
      label: labelStr,
      value: numeric,
      note: newNote.trim() || undefined,
    });
    setNewDate('');
    setNewValue('');
    setNewNote('');
    setAddError('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            Historical Data Ledger
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect, edit, or append observations for {dataset.name}. Changes immediately recalculate all forecasts and backtests.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenImport}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Import CSV / JSON
        </button>
      </div>

      {/* Quick Append Observation Bar */}
      <form
        onSubmit={handleAddSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-36">
            <label htmlFor="add-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Period
            </label>
            <input
              id="add-date"
              type="text"
              placeholder={suggestedNext.date}
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="w-40">
            <label htmlFor="add-value" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Value ({dataset.unit})
            </label>
            <input
              id="add-value"
              type="number"
              step="any"
              placeholder="e.g. 648.5"
              value={newValue}
              onChange={(e) => {
                setNewValue(e.target.value);
                if (addError) setAddError('');
              }}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="flex-1 min-w-[180px]">
            <label htmlFor="add-note" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Annotation (optional)
            </label>
            <input
              id="add-note"
              type="text"
              placeholder="Context for spike, promo, or structural change"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Append Period
          </button>
        </div>
        {addError && (
          <p className="mt-2 text-xs text-red-600 dark:text-red-400">{addError}</p>
        )}
      </form>

      {/* Filter Toolbar & Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by period, value, or note..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                All ({dataset.points.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('anomalies')}
                className={`px-3 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                  filterMode === 'anomalies'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Anomalies ({output.anomalies.length})
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10 shadow-[0_1px_0_0_rgba(226,232,240,1)] dark:shadow-[0_1px_0_0_rgba(30,41,59,1)]">
              <tr className="text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5">Period</th>
                <th className="py-2.5 px-4 text-right">Observed</th>
                <th className="py-2.5 px-4 text-right">Model Fit</th>
                <th className="py-2.5 px-4 text-right">Residual</th>
                <th className="py-2.5 px-4">Notes &amp; Signals</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No observations match the current filter.
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ pt, fitted, residual, zScore }) => {
                  const isEditing = editingId === pt.id;
                  return (
                    <tr
                      key={pt.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-5 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {pt.date}
                      </td>

                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            step="any"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit(pt.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="w-24 px-2 py-1 text-right rounded border border-blue-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        ) : (
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatMetricValue(pt.value, dataset)}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatMetricValue(fitted, dataset)}
                      </td>

                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                        {residual >= 0 ? '+' : ''}
                        {formatMetricValue(residual, dataset)}
                      </td>

                      <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit(pt.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            placeholder="Add note..."
                            className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        ) : (
                          <div className="flex flex-wrap items-center gap-x-2">
                            {zScore !== undefined && (
                              <span className="font-medium text-red-700 dark:text-red-400 font-mono">
                                Anomaly {zScore >= 0 ? '+' : ''}
                                {zScore.toFixed(1)}σ
                              </span>
                            )}
                            {zScore !== undefined && pt.note && (
                              <span aria-hidden="true" className="text-slate-400">
                                ·
                              </span>
                            )}
                            {pt.note ? (
                              <span>{pt.note}</span>
                            ) : zScore === undefined ? (
                              <span className="text-slate-400 dark:text-slate-600">—</span>
                            ) : null}
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => commitEdit(pt.id)}
                              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => startEdit(pt)}
                              className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                            >
                              Edit
                            </button>
                            {dataset.points.length > 6 && (
                              <button
                                type="button"
                                onClick={() => onDeletePoint(pt.id)}
                                aria-label={`Delete period ${pt.date}`}
                                className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
