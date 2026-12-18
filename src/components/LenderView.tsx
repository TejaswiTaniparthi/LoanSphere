import {
  Building2,
  CheckCircle2,
  FileSearch,
  Send,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { INSTITUTION_DIDS } from '../engine/seedData';
import type { LoanApplication } from '../types/finchain';
import { LoanStatusLabel, RiskTierLabel } from './StatusBadge';
import { XaiBreakdownChart } from './XaiBreakdownChart';

interface LenderViewProps {
  loans: LoanApplication[];
  onApprove: (loanId: string, reason: string) => Promise<void>;
  onReject: (loanId: string, reason: string) => Promise<void>;
  onDisburse: (loanId: string) => Promise<void>;
  onPreviewCid: (cid: string) => void;
}

export function LenderView({
  loans,
  onApprove,
  onReject,
  onDisburse,
  onPreviewCid,
}: LenderViewProps) {
  const [filter, setFilter] = useState<'PENDING' | 'APPROVED' | 'ALL'>(
    'PENDING'
  );
  const [selectedId, setSelectedId] = useState<string>(
    () => loans.find((l) => l.status === 'PENDING')?.id ?? loans[0]?.id ?? ''
  );
  const [decisionReason, setDecisionReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const filteredLoans = loans.filter((l) =>
    filter === 'ALL' ? true : l.status === filter
  );
  const activeLoan =
    loans.find((l) => l.id === selectedId) ?? filteredLoans[0] ?? loans[0];

  const handleDecision = async (action: 'approve' | 'reject') => {
    if (!activeLoan) return;
    if (!decisionReason.trim()) {
      setErrorMsg(
        'Mandatory underwriting rationale is required and will be logged on-chain.'
      );
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      if (action === 'approve') {
        await onApprove(activeLoan.id, decisionReason.trim());
      } else {
        await onReject(activeLoan.id, decisionReason.trim());
      }
      setDecisionReason('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transaction reverted');
    } finally {
      setBusy(false);
    }
  };

  const handleDisburse = async () => {
    if (!activeLoan) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await onDisburse(activeLoan.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Disbursement reverted');
    } finally {
      setBusy(false);
    }
  };

  const pendingCount = loans.filter((l) => l.status === 'PENDING').length;
  const approvedCount = loans.filter((l) => l.status === 'APPROVED').length;
  const activeVolume = loans
    .filter((l) => l.status === 'ACTIVE' || l.status === 'COMPLETED')
    .reduce((acc, l) => acc + l.amountDisbursed, 0);

  return (
    <div className="space-y-6">
      {/* Institution Header & Portfolio Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Building2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>Authorized Institutional Lender</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{INSTITUTION_DIDS.lender}</span>
            </div>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">
              Apex FinTrust Bank — Underwriting Desk
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-6 border-t border-slate-200 pt-3 lg:border-t-0 lg:pt-0">
            <div>
              <div className="text-xs text-slate-500">Pending Queue</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-amber-700">
                {pendingCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Ready to Disburse</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-indigo-700">
                {approvedCount}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Disbursed Capital</div>
              <div className="mt-0.5 font-mono text-lg font-semibold text-emerald-700">
                ₹{activeVolume.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Queue List */}
        <section className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Loan Applications
            </h3>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['PENDING', 'APPROVED', 'ALL'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    filter === tab
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'PENDING'
                    ? `Pending (${pendingCount})`
                    : tab === 'APPROVED'
                      ? `Approved (${approvedCount})`
                      : `All (${loans.length})`}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {filteredLoans.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                No loan applications in this filter state.
              </div>
            ) : (
              filteredLoans.map((loan) => {
                const isSelected = activeLoan?.id === loan.id;
                return (
                  <button
                    key={loan.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(loan.id);
                      setErrorMsg(null);
                    }}
                    className={`w-full text-left px-3 py-3.5 transition-colors ${
                      isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-700">
                        {loan.id} · {loan.borrowerName}
                      </span>
                      <LoanStatusLabel status={loan.status} />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="truncate">{loan.purpose}</span>
                      <span className="font-mono font-semibold text-slate-900 shrink-0">
                        ₹{loan.requestedAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                      <span>
                        ML Score:{' '}
                        <strong className="font-mono text-slate-800">
                          {loan.mlAssessment.creditScore}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{loan.mlAssessment.riskTier} Risk</span>
                      <span aria-hidden="true">·</span>
                      <span>{loan.tenureMonths}m</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Underwriting Inspector */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          {!activeLoan ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a loan application to inspect underwriting metrics.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-medium text-slate-800">
                      {activeLoan.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      Contract {activeLoan.contractAddress.slice(0, 14)}…
                    </span>
                  </div>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">
                    {activeLoan.borrowerName} — {activeLoan.purpose}
                  </h3>
                  <div className="mt-1 font-mono text-xs text-indigo-700 break-all">
                    Borrower DID: {activeLoan.borrowerDid}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <RiskTierLabel tier={activeLoan.mlAssessment.riskTier} />
                  <LoanStatusLabel status={activeLoan.status} />
                </div>
              </div>

              {/* Financial Summary */}
              <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-500">Requested Loan</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                    ₹{activeLoan.requestedAmount.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Monthly Income</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                    ₹{activeLoan.monthlyIncome.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Existing Debt</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                    ₹{activeLoan.existingDebt.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">
                    Proposed Rate / EMI
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                    {activeLoan.interestRate}% · ₹
                    {activeLoan.emiAmount.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* IPFS Document Verification */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-700">
                    IPFS Supporting Document ({activeLoan.documentName})
                  </div>
                  <div className="truncate font-mono text-xs text-slate-500">
                    {activeLoan.documentCid}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPreviewCid(activeLoan.documentCid)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 shrink-0"
                >
                  <FileSearch className="h-3.5 w-3.5" />
                  Inspect IPFS File
                </button>
              </div>

              {/* XAI Breakdown */}
              <div className="rounded-lg border border-slate-200 p-4">
                <XaiBreakdownChart assessment={activeLoan.mlAssessment} />
              </div>

              {/* Underwriting Actions */}
              {activeLoan.status === 'PENDING' && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <label className="block text-xs font-medium text-slate-700">
                    Mandatory On-Chain Underwriting Decision Reason
                  </label>
                  <textarea
                    rows={2}
                    value={decisionReason}
                    onChange={(e) => setDecisionReason(e.target.value)}
                    placeholder="Enter credit committee rationale to record permanently in the blockchain block…"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                  />
                  {errorMsg && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {errorMsg}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDecision('approve')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve Loan On-Chain
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDecision('reject')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Reject Loan On-Chain
                    </button>
                  </div>
                </div>
              )}

              {activeLoan.status === 'APPROVED' && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
                    <strong>Approved:</strong> {activeLoan.lenderDecisionReason}
                  </div>
                  {errorMsg && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                      {errorMsg}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDisburse}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Execute Smart Contract Disbursement (₹
                    {activeLoan.requestedAmount.toLocaleString('en-IN')})
                  </button>
                </div>
              )}

              {activeLoan.status !== 'PENDING' &&
                activeLoan.status !== 'APPROVED' && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                    <strong>Recorded Decision:</strong>{' '}
                    {activeLoan.lenderDecisionReason ?? 'Completed'}
                  </div>
                )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
