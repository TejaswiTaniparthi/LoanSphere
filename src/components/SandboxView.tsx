import {
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  FileCode2,
  Play,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import {
  LoanAgreementContract,
  SmartContractRevertError,
} from '../engine/smartContract';
import { INSTITUTION_DIDS } from '../engine/seedData';
import type {
  ContractTransactionLog,
  LoanApplication,
  LoanStatus,
} from '../types/finchain';
import { LoanStatusLabel } from './StatusBadge';

interface SandboxViewProps {
  loans: LoanApplication[];
  onValidDisburse: (loanId: string) => Promise<ContractTransactionLog>;
  onValidRepay: (
    loanId: string,
    amount: number
  ) => Promise<ContractTransactionLog>;
  onValidApprove: (
    loanId: string,
    reason: string
  ) => Promise<ContractTransactionLog>;
  onOpenSolidity: () => void;
}

const LIFECYCLE_STAGES: LoanStatus[] = [
  'PENDING',
  'APPROVED',
  'DISBURSED',
  'ACTIVE',
  'COMPLETED',
];

export function SandboxView({
  loans,
  onValidDisburse,
  onValidRepay,
  onValidApprove,
  onOpenSolidity,
}: SandboxViewProps) {
  const [selectedLoanId, setSelectedLoanId] = useState<string>(
    loans[0]?.id ?? ''
  );
  const [consoleLogs, setConsoleLogs] = useState<ContractTransactionLog[]>(() =>
    loans.flatMap((l) => l.txHistory).slice(-8).reverse()
  );
  const [busy, setBusy] = useState(false);

  const selectedLoan =
    loans.find((l) => l.id === selectedLoanId) ?? loans[0] ?? null;

  const appendLog = (log: ContractTransactionLog) => {
    setConsoleLogs((prev) => [log, ...prev].slice(0, 20));
  };

  const runRevertTest = (
    label: string,
    executor: () => void
  ) => {
    if (!selectedLoan) return;
    try {
      executor();
    } catch (err) {
      if (err instanceof SmartContractRevertError) {
        appendLog({
          id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: new Date().toISOString(),
          method: `${err.method} [${label}]`,
          callerRole: 'sandbox',
          callerDid: selectedLoan.borrowerDid,
          status: 'REVERT',
          gasUsed: err.gasUsed,
          message: err.revertReason,
          previousState: err.actualState,
          nextState: err.actualState,
        });
      }
    }
  };

  const handleValidApprove = async () => {
    if (!selectedLoan) return;
    setBusy(true);
    try {
      const log = await onValidApprove(
        selectedLoan.id,
        'Sandbox committee approval for contract lifecycle test.'
      );
      appendLog(log);
    } catch (err) {
      if (err instanceof SmartContractRevertError) {
        appendLog({
          id: `rev-${Date.now()}`,
          timestamp: new Date().toISOString(),
          method: err.method,
          callerRole: 'lender',
          callerDid: INSTITUTION_DIDS.lender,
          status: 'REVERT',
          gasUsed: err.gasUsed,
          message: err.revertReason,
          previousState: err.actualState,
          nextState: err.actualState,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleValidDisburse = async () => {
    if (!selectedLoan) return;
    setBusy(true);
    try {
      const log = await onValidDisburse(selectedLoan.id);
      appendLog(log);
    } catch (err) {
      if (err instanceof SmartContractRevertError) {
        appendLog({
          id: `rev-${Date.now()}`,
          timestamp: new Date().toISOString(),
          method: err.method,
          callerRole: 'lender',
          callerDid: INSTITUTION_DIDS.lender,
          status: 'REVERT',
          gasUsed: err.gasUsed,
          message: err.revertReason,
          previousState: err.actualState,
          nextState: err.actualState,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleValidRepay = async () => {
    if (!selectedLoan) return;
    setBusy(true);
    try {
      const amt = Math.min(
        selectedLoan.emiAmount,
        selectedLoan.remainingBalance || selectedLoan.emiAmount
      );
      const log = await onValidRepay(selectedLoan.id, amt);
      appendLog(log);
    } catch (err) {
      if (err instanceof SmartContractRevertError) {
        appendLog({
          id: `rev-${Date.now()}`,
          timestamp: new Date().toISOString(),
          method: err.method,
          callerRole: 'borrower',
          callerDid: selectedLoan.borrowerDid,
          status: 'REVERT',
          gasUsed: err.gasUsed,
          message: err.revertReason,
          previousState: err.actualState,
          nextState: err.actualState,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  // Invalid Guard Tests — directly invoke LoanAgreementContract guards to produce authentic reverts
  const handleAttemptDoubleDisbursement = () => {
    if (!selectedLoan) return;
    const activeSimLoan: LoanApplication =
      selectedLoan.status === 'ACTIVE' || selectedLoan.status === 'DISBURSED'
        ? selectedLoan
        : { ...selectedLoan, status: 'ACTIVE' };
    runRevertTest('Double Disbursement Test', () => {
      LoanAgreementContract.disburseFunds(
        activeSimLoan,
        'lender',
        INSTITUTION_DIDS.lender,
        '0x00'
      );
    });
  };

  const handleAttemptDisburseBeforeApproval = () => {
    if (!selectedLoan) return;
    const pendingSimLoan: LoanApplication =
      selectedLoan.status === 'PENDING' || selectedLoan.status === 'REJECTED'
        ? selectedLoan
        : { ...selectedLoan, status: 'PENDING' };
    runRevertTest('Disburse Before Approval Test', () => {
      LoanAgreementContract.disburseFunds(
        pendingSimLoan,
        'lender',
        INSTITUTION_DIDS.lender,
        '0x00'
      );
    });
  };

  const handleAttemptUnauthorizedRepayment = () => {
    if (!selectedLoan) return;
    runRevertTest('Unauthorized Caller Test', () => {
      LoanAgreementContract.repayEMI(
        selectedLoan,
        'borrower',
        'did:ethr:0xdeadbeef000000000000000000000000attacker',
        selectedLoan.emiAmount,
        '0x00'
      );
    });
  };

  const handleAttemptOverpayment = () => {
    if (!selectedLoan) return;
    const activeSimLoan: LoanApplication =
      selectedLoan.status === 'ACTIVE' || selectedLoan.status === 'DISBURSED'
        ? selectedLoan
        : {
            ...selectedLoan,
            status: 'ACTIVE',
            remainingBalance: selectedLoan.emiAmount * 2,
          };
    runRevertTest('Overpayment Guard Test', () => {
      LoanAgreementContract.repayEMI(
        activeSimLoan,
        'borrower',
        activeSimLoan.borrowerDid,
        activeSimLoan.remainingBalance + 50000,
        '0x00'
      );
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Smart Contract Sandbox & Lifecycle Tester
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Test deterministic state transitions and trigger real Solidity-modeled{' '}
              <code className="font-mono">REVERT</code> guard exceptions.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSolidity}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 shrink-0"
          >
            <FileCode2 className="h-4 w-4 text-indigo-600" />
            View LoanSphereLoanAgreement.sol
          </button>
        </div>

        {/* Contract Selector & State Machine Visualization */}
        {selectedLoan && (
          <div className="mt-6 space-y-4 border-t border-slate-200 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <label className="text-xs font-medium text-slate-700">
                  Target Contract Instance:
                </label>
                <select
                  value={selectedLoan.id}
                  onChange={(e) => setSelectedLoanId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  {loans.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.id} · {l.borrowerName} ({l.status})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="font-mono text-slate-500">
                  Addr: {selectedLoan.contractAddress.slice(0, 18)}…
                </span>
                <LoanStatusLabel status={selectedLoan.status} />
              </div>
            </div>

            {/* State Machine Stepper */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              {selectedLoan.status === 'REJECTED' ? (
                <div className="flex items-center gap-2 text-xs font-medium text-red-700">
                  <span>PENDING</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span className="rounded border border-red-300 bg-red-100 px-2 py-0.5 font-mono font-semibold text-red-900">
                    REJECTED (Terminal State)
                  </span>
                </div>
              ) : (
                LIFECYCLE_STAGES.map((stage, idx) => {
                  const isCurrent = selectedLoan.status === stage;
                  const stageOrder = LIFECYCLE_STAGES.indexOf(
                    selectedLoan.status
                  );
                  const isPassed = stageOrder > idx;

                  return (
                    <div key={stage} className="flex items-center gap-2">
                      <span
                        className={`rounded border px-2.5 py-1 font-mono text-xs font-medium ${
                          isCurrent
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : isPassed
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        {stage}
                      </span>
                      {idx < LIFECYCLE_STAGES.length - 1 && (
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Control Panel: Valid vs Invalid Test Cases */}
        <section className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Valid State Transitions
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Executes contract methods on the selected loan and mines a new
              SHA-256 block when state guards pass.
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={busy || !selectedLoan}
                onClick={handleValidApprove}
                className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <span>1. approveLoan(loanId, reason)</span>
                <Play className="h-3.5 w-3.5 text-emerald-600" />
              </button>
              <button
                type="button"
                disabled={busy || !selectedLoan}
                onClick={handleValidDisburse}
                className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <span>2. disburseFunds(loanId)</span>
                <Play className="h-3.5 w-3.5 text-indigo-600" />
              </button>
              <button
                type="button"
                disabled={busy || !selectedLoan}
                onClick={handleValidRepay}
                className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                <span>3. repayEMI(loanId, emiAmount)</span>
                <Play className="h-3.5 w-3.5 text-emerald-600" />
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
              <ShieldAlert className="h-4 w-4 text-red-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Invalid Guard & Revert Test Cases
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Attempts prohibited state transitions or unauthorized calls to
              demonstrate deterministic contract reverts.
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleAttemptDoubleDisbursement}
                className="flex w-full items-center justify-between rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-900 hover:bg-red-100/70"
              >
                <span>Attempt Double Disbursement</span>
                <AlertOctagon className="h-3.5 w-3.5 text-red-600" />
              </button>
              <button
                type="button"
                onClick={handleAttemptDisburseBeforeApproval}
                className="flex w-full items-center justify-between rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-900 hover:bg-red-100/70"
              >
                <span>Attempt Disbursement Before Approval</span>
                <AlertOctagon className="h-3.5 w-3.5 text-red-600" />
              </button>
              <button
                type="button"
                onClick={handleAttemptUnauthorizedRepayment}
                className="flex w-full items-center justify-between rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-900 hover:bg-red-100/70"
              >
                <span>Attempt Unauthorized Repayment (Spoofed DID)</span>
                <AlertOctagon className="h-3.5 w-3.5 text-red-600" />
              </button>
              <button
                type="button"
                onClick={handleAttemptOverpayment}
                className="flex w-full items-center justify-between rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 text-xs font-medium text-red-900 hover:bg-red-100/70"
              >
                <span>Attempt Overpayment (&gt; Remaining Balance)</span>
                <AlertOctagon className="h-3.5 w-3.5 text-red-600" />
              </button>
            </div>
          </div>
        </section>

        {/* Execution & Revert Console */}
        <section className="rounded-xl border border-slate-200 bg-slate-950 p-5 text-slate-100 lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-indigo-400" />
              <h3 className="text-sm font-semibold text-white">
                Contract Execution & Revert Console
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setConsoleLogs([])}
              className="text-xs text-slate-400 hover:text-white"
            >
              Clear Console
            </button>
          </div>

          <div className="mt-4 flex-1 space-y-3 overflow-y-auto max-h-[540px] pr-1">
            {consoleLogs.length === 0 ? (
              <div className="py-16 text-center font-mono text-xs text-slate-500">
                Execute a valid transaction or invalid guard test case to
                inspect EVM-style logs.
              </div>
            ) : (
              consoleLogs.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-lg border p-3.5 font-mono text-xs ${
                    entry.status === 'REVERT'
                      ? 'border-red-900/80 bg-red-950/50 text-red-200'
                      : 'border-emerald-900/80 bg-emerald-950/40 text-emerald-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`font-semibold ${
                        entry.status === 'REVERT'
                          ? 'text-red-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      [{entry.status}] {entry.method}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Gas: {entry.gasUsed.toLocaleString()} ·{' '}
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className="mt-1.5 text-slate-200">{entry.message}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span>
                      State: {entry.previousState} → {entry.nextState}
                    </span>
                    {entry.txHash && (
                      <span className="truncate">Tx: {entry.txHash}</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
