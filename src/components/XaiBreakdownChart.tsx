import type { MLRiskAssessment } from '../types/finchain';

interface XaiBreakdownChartProps {
  assessment: MLRiskAssessment;
  compact?: boolean;
}

export function XaiBreakdownChart({
  assessment,
  compact = false,
}: XaiBreakdownChartProps) {
  const maxAbs = Math.max(
    0.5,
    ...assessment.contributions.map((c) => Math.abs(c.safetyImpact))
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">
            Explainable AI Risk Attribution
          </h4>
          <p className="text-xs text-slate-500">
            Logistic Regression feature impact ({assessment.modelVersion}) ·{' '}
            Default probability{' '}
            <span className="font-mono font-medium text-slate-800">
              {(assessment.defaultProbability * 100).toFixed(1)}%
            </span>
          </p>
        </div>
        <div className="text-right">
          <span className="font-mono text-xs text-slate-500">
            Score{' '}
            <strong className="text-sm font-semibold text-slate-900">
              {assessment.creditScore}
            </strong>
            /850
          </span>
        </div>
      </div>

      <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
        {assessment.contributions.map((item) => {
          const isPositive = item.safetyImpact >= 0;
          const pct = Math.min(
            100,
            Math.round((Math.abs(item.safetyImpact) / maxAbs) * 100)
          );

          return (
            <div key={item.featureKey} className="space-y-1">
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <span className="font-medium text-slate-800">
                    {item.label}
                  </span>
                  <span className="ml-2 font-mono text-slate-500">
                    {item.rawValueFormatted}
                  </span>
                </div>
                <span
                  className={`shrink-0 font-mono font-medium ${
                    isPositive ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {isPositive ? '+' : ''}
                  {item.safetyImpact.toFixed(3)} log-odds
                </span>
              </div>

              {/* Diverging center-axis horizontal impact bar */}
              <div className="grid grid-cols-2 items-center gap-0 rounded bg-slate-100 h-2.5 overflow-hidden">
                <div className="flex justify-end h-full border-r border-slate-300">
                  {!isPositive && (
                    <div
                      className="h-full bg-red-600/85 rounded-l"
                      style={{ width: `${pct}%` }}
                    />
                  )}
                </div>
                <div className="flex justify-start h-full">
                  {isPositive && (
                    <div
                      className="h-full bg-emerald-600/85 rounded-r"
                      style={{ width: `${pct}%` }}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
        <span>← Increases default risk</span>
        <span>Intercept bias: {assessment.interceptBias.toFixed(3)}</span>
        <span>Improves creditworthiness →</span>
      </div>
    </div>
  );
}
