import { BrainCircuit, RefreshCw, Save, Sliders } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import type { MLTrainingMetrics, PlatformConfig } from '../types/finchain';

interface AdminViewProps {
  config: PlatformConfig;
  mlMetrics: MLTrainingMetrics;
  onSaveConfig: (nextConfig: PlatformConfig) => Promise<void>;
  onRetrainModel: (epochs: number, learningRate: number) => void;
}

export function AdminView({
  config,
  mlMetrics,
  onSaveConfig,
  onRetrainModel,
}: AdminViewProps) {
  const [lowRate, setLowRate] = useState(String(config.interestRates.Low));
  const [medRate, setMedRate] = useState(String(config.interestRates.Medium));
  const [highRate, setHighRate] = useState(String(config.interestRates.High));
  const [maxMultiplier, setMaxMultiplier] = useState(
    String(config.maxLoanToIncomeMultiplier)
  );
  const [minScore, setMinScore] = useState(
    String(config.minAutoScoreThreshold)
  );
  const [savedBanner, setSavedBanner] = useState(false);

  const [epochs, setEpochs] = useState(String(mlMetrics.epochs));
  const [learningRate, setLearningRate] = useState(
    String(mlMetrics.learningRate)
  );

  useEffect(() => {
    setLowRate(String(config.interestRates.Low));
    setMedRate(String(config.interestRates.Medium));
    setHighRate(String(config.interestRates.High));
    setMaxMultiplier(String(config.maxLoanToIncomeMultiplier));
    setMinScore(String(config.minAutoScoreThreshold));
  }, [config]);

  useEffect(() => {
    setEpochs(String(mlMetrics.epochs));
    setLearningRate(String(mlMetrics.learningRate));
  }, [mlMetrics]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedBanner(false);
    await onSaveConfig({
      interestRates: {
        Low: Math.max(1, Number(lowRate) || 8.5),
        Medium: Math.max(1, Number(medRate) || 13.75),
        High: Math.max(1, Number(highRate) || 21.5),
      },
      maxLoanToIncomeMultiplier: Math.max(1, Number(maxMultiplier) || 18),
      minAutoScoreThreshold: Math.min(850, Math.max(300, Number(minScore) || 720)),
    });
    setSavedBanner(true);
  };

  // Build SVG polyline for Gradient Descent loss curve
  const lossPoints = mlMetrics.lossHistory;
  const maxLoss = Math.max(0.7, ...lossPoints);
  const minLoss = Math.min(...lossPoints, 0.1);
  const svgW = 460;
  const svgH = 120;
  const polyPoints = lossPoints
    .map((val, idx) => {
      const x =
        lossPoints.length > 1 ? (idx / (lossPoints.length - 1)) * svgW : 0;
      const normY = (val - minLoss) / Math.max(0.05, maxLoss - minLoss);
      const y = svgH - 10 - normY * (svgH - 22);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-xl font-semibold text-slate-900">
          Platform Governance & ML Underwriting Model
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Configure lending rate parameters anchored on-chain and inspect live
          Gradient Descent training metrics on 250 synthetic borrower records.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Lending Parameters */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Sliders className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Smart Lending Risk Parameters
            </h3>
          </div>

          <form onSubmit={handleSave} className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Low Risk APR (%)
                </label>
                <input
                  type="number"
                  step="0.25"
                  value={lowRate}
                  onChange={(e) => setLowRate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Medium APR (%)
                </label>
                <input
                  type="number"
                  step="0.25"
                  value={medRate}
                  onChange={(e) => setMedRate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  High Risk APR (%)
                </label>
                <input
                  type="number"
                  step="0.25"
                  value={highRate}
                  onChange={(e) => setHighRate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Max Loan-to-Income Cap (× Monthly)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={maxMultiplier}
                  onChange={(e) => setMaxMultiplier(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Min Auto-Review Score
                </label>
                <input
                  type="number"
                  min={300}
                  max={850}
                  value={minScore}
                  onChange={(e) => setMinScore(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            {savedBanner && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                Parameters saved and logged on-chain as a{' '}
                <code className="font-mono">PARAM_UPDATED</code> block.
              </div>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Save className="h-4 w-4" />
              Save Parameters & Anchor Block
            </button>
          </form>
        </section>

        {/* Right: Live ML Training Telemetry & Learned Weights */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                In-Browser Logistic Regression (Gradient Descent)
              </h3>
            </div>
            <span className="font-mono text-xs text-slate-500">
              {mlMetrics.datasetSize} synthetic records ({mlMetrics.trainSize}{' '}
              train / {mlMetrics.testSize} test)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Train Accuracy</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900">
                {(mlMetrics.trainAccuracy * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Test Accuracy</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-emerald-700">
                {(mlMetrics.testAccuracy * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Final Log-Loss</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900">
                {mlMetrics.finalLogLoss.toFixed(4)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Intercept Bias</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-indigo-700">
                {mlMetrics.bias.toFixed(4)}
              </div>
            </div>
          </div>

          {/* Gradient Descent Loss Curve */}
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
              <span className="font-medium text-slate-800">
                Binary Cross-Entropy Loss Convergence
              </span>
              <span className="font-mono">
                {mlMetrics.epochs} epochs · η = {mlMetrics.learningRate}
              </span>
            </div>
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-28 overflow-visible"
              role="img"
              aria-label="Gradient Descent binary cross-entropy loss convergence chart"
            >
              <line
                x1="0"
                y1={svgH - 10}
                x2={svgW}
                y2={svgH - 10}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <polyline
                fill="none"
                stroke="#4338ca"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polyPoints}
              />
            </svg>
          </div>

          {/* Learned Feature Weights Table */}
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5 font-medium">Feature</th>
                  <th className="px-3.5 py-2.5 font-medium text-right">
                    Train Mean
                  </th>
                  <th className="px-3.5 py-2.5 font-medium text-right">
                    Train Std
                  </th>
                  <th className="px-3.5 py-2.5 font-medium text-right">
                    Learned Weight (w)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {mlMetrics.weights.map((w) => (
                  <tr key={w.key} className="hover:bg-slate-50">
                    <td className="px-3.5 py-2.5 font-medium text-slate-800">
                      {w.label}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-slate-600">
                      {w.mean.toFixed(3)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-slate-600">
                      {w.std.toFixed(3)}
                    </td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-mono font-semibold ${
                        w.weight > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {w.weight > 0 ? '+' : ''}
                      {w.weight.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Interactive Retrain Control */}
          <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Epochs
              </label>
              <input
                type="number"
                min={50}
                max={2000}
                step={50}
                value={epochs}
                onChange={(e) => setEpochs(e.target.value)}
                className="mt-1 w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Learning Rate (η)
              </label>
              <input
                type="number"
                min={0.01}
                max={1.0}
                step={0.05}
                value={learningRate}
                onChange={(e) => setLearningRate(e.target.value)}
                className="mt-1 w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                onRetrainModel(
                  Math.max(50, Math.min(2000, Number(epochs) || 500)),
                  Math.max(0.01, Math.min(1, Number(learningRate) || 0.22))
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5 text-indigo-600" />
              Retrain Gradient Descent Model
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
