import React, { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { Frequency, HistoricalDataset } from '../types/analytics';
import {
  buildDatasetFromPreview,
  parseCsvOrJson,
  SAMPLE_CSV_TEMPLATE,
} from '../engine/csvParser';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (dataset: HistoricalDataset) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({ isOpen, onClose, onImport }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rawText, setRawText] = useState('');
  const [datasetName, setDatasetName] = useState('');
  const [dateCol, setDateCol] = useState<number | null>(null);
  const [valueCol, setValueCol] = useState<number | null>(null);
  const [frequency, setFrequency] = useState<Frequency | null>(null);
  const [unitPrefix, setUnitPrefix] = useState('');
  const [unitSuffix, setUnitSuffix] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const preview = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseCsvOrJson(rawText);
  }, [rawText]);

  if (!isOpen) return null;

  const effectiveDateCol = dateCol ?? preview?.suggestedDateCol ?? 0;
  const effectiveValueCol = valueCol ?? preview?.suggestedValueCol ?? 1;
  const effectiveFrequency = frequency ?? preview?.suggestedFrequency ?? 'monthly';

  const handleFileRead = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setRawText(content);
      setDateCol(null);
      setValueCol(null);
      setFrequency(null);
      if (!datasetName) {
        setDatasetName(file.name.replace(/\.(csv|tsv|json|txt)$/i, ''));
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileRead(file);
  };

  const handleLoadTemplate = () => {
    setRawText(SAMPLE_CSV_TEMPLATE);
    setDatasetName('Direct Commerce Revenue');
    setDateCol(null);
    setValueCol(null);
    setFrequency('monthly');
    setUnitPrefix('$');
    setUnitSuffix('k');
  };

  const handleConfirm = () => {
    if (!preview || preview.error) return;
    const ds = buildDatasetFromPreview(preview, {
      name: datasetName || preview.headers[effectiveValueCol] || 'Imported Series',
      dateCol: effectiveDateCol,
      valueCol: effectiveValueCol,
      frequency: effectiveFrequency,
      unitPrefix: unitPrefix.trim() || undefined,
      unitSuffix: unitSuffix.trim() || undefined,
    });
    if (ds.points.length >= 4) {
      onImport(ds);
      setRawText('');
      setDatasetName('');
      setDateCol(null);
      setValueCol(null);
      setFrequency(null);
      setUnitPrefix('');
      setUnitSuffix('');
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="import-modal-title"
              className="text-base font-display font-semibold text-slate-900 dark:text-slate-100"
            >
              Import Historical Series
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Upload a CSV or JSON file, or paste tabular historical records directly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`border border-dashed rounded-lg p-5 text-center transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.json,.txt"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileRead(file);
              }}
            />
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose CSV or JSON File
              </button>
              <button
                type="button"
                onClick={handleLoadTemplate}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Load Sample CSV
              </button>
            </div>
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
              Drag and drop here, or paste comma / tab separated values below
            </p>
          </div>

          {/* Paste Textarea */}
          <div>
            <label
              htmlFor="csv-paste"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Raw CSV / JSON Data
            </label>
            <textarea
              id="csv-paste"
              rows={5}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setDateCol(null);
                setValueCol(null);
                setFrequency(null);
              }}
              placeholder={'Date,Revenue\n2024-01,182.4\n2024-02,190.8\n2024-03,214.2'}
              className="w-full px-3 py-2 font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          {/* Parse Error */}
          {preview?.error && (
            <div className="p-3 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-400">
              {preview.error}
            </div>
          )}

          {/* Column Mapping & Configuration */}
          {preview && !preview.error && (
            <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="import-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Dataset name
                  </label>
                  <input
                    id="import-name"
                    type="text"
                    value={datasetName}
                    onChange={(e) => setDatasetName(e.target.value)}
                    placeholder={preview.headers[effectiveValueCol] || 'Imported Series'}
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="import-freq"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Cadence / Frequency
                  </label>
                  <select
                    id="import-freq"
                    value={effectiveFrequency}
                    onChange={(e) => setFrequency(e.target.value as Frequency)}
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="monthly">Monthly (12-period cycle)</option>
                    <option value="quarterly">Quarterly (4-period cycle)</option>
                    <option value="weekly">Weekly (13-week cycle)</option>
                    <option value="daily">Daily (7-day cycle)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="import-date-col"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Period / Date column
                  </label>
                  <select
                    id="import-date-col"
                    value={effectiveDateCol}
                    onChange={(e) => setDateCol(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {preview.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="import-value-col"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Target metric column
                  </label>
                  <select
                    id="import-value-col"
                    value={effectiveValueCol}
                    onChange={(e) => setValueCol(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    {preview.numericColumns.map((colIdx) => (
                      <option key={colIdx} value={colIdx}>
                        {preview.headers[colIdx]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="import-prefix"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Unit prefix (optional)
                  </label>
                  <input
                    id="import-prefix"
                    type="text"
                    placeholder="e.g. $"
                    value={unitPrefix}
                    onChange={(e) => setUnitPrefix(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="import-suffix"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Unit suffix (optional)
                  </label>
                  <input
                    id="import-suffix"
                    type="text"
                    placeholder="e.g. k, M, GWh"
                    value={unitSuffix}
                    onChange={(e) => setUnitSuffix(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Compact Data Preview */}
              <div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Preview ({preview.rows.length} rows detected · showing first 5)
                </div>
                <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
                  <table className="w-full text-left text-xs font-mono tabular-nums">
                    <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="py-1.5 px-3">{preview.headers[effectiveDateCol]}</th>
                        <th className="py-1.5 px-3 text-right">
                          {preview.headers[effectiveValueCol]}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {preview.rows.slice(0, 5).map((r, i) => (
                        <tr key={i}>
                          <td className="py-1.5 px-3 text-slate-700 dark:text-slate-300">
                            {r[effectiveDateCol]}
                          </td>
                          <td className="py-1.5 px-3 text-right text-slate-900 dark:text-slate-100">
                            {r[effectiveValueCol]}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!preview || Boolean(preview.error)}
            onClick={handleConfirm}
            className="px-4 py-2 text-xs font-medium rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            Load Dataset into Workbench
          </button>
        </div>
      </div>
    </div>
  );
};
