import {
  CheckCircle2,
  FileUp,
  Fingerprint,
  IndianRupee,
  ShieldCheck,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ingestFileToIpfs } from '../engine/ipfs';
import type {
  BorrowerProfile,
  IPFSRecord,
  LoanApplication,
  PlatformConfig,
} from '../types/finchain';
import { LoanStatusLabel, RiskTierLabel } from './StatusBadge';
import { XaiBreakdownChart } from './XaiBreakdownChart';

interface BorrowerViewProps {
  borrower: BorrowerProfile;
  loans: LoanApplication[];
  config: PlatformConfig;
  onSubmitLoan: (input: {
    borrower: BorrowerProfile;
    monthlyIncome: number;
    existingDebt: number;
    repaymentHistoryScore: number;
    requestedAmount: number;
    tenureMonths: number;
    purpose: string;
    uploadedIpfsRecord: IPFSRecord | null;
  }) => Promise<void>;
  onRepayEmi: (loanId: string, amount: number) => Promise<void>;
  onPreviewCid: (cid: string) => void;
}

export function BorrowerView({
  borrower,
  loans,
  config,
  onSubmitLoan,
  onRepayEmi,
  onPreviewCid,
}: BorrowerViewProps) {
  const [monthlyIncome, setMonthlyIncome] = useState(
    String(borrower.defaultMonthlyIncome)
  );
  const [existingDebt, setExistingDebt] = useState(
    String(borrower.defaultExistingDebt)
  );
  const [repaymentScore, setRepaymentScore] = useState(
    String(borrower.defaultRepaymentScore)
  );
  const [requestedAmount, setRequestedAmount] = useState('250000');
  const [tenureMonths, setTenureMonths] = useState('24');
  const [purpose, setPurpose] = useState('Working Capital & Equipment Upgrade');
  const [uploadedRecord, setUploadedRecord] = useState<IPFSRecord | null>(null);
  const [hashingFile, setHashingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [expandedXaiLoanId, setExpandedXaiLoanId] = useState<string | null>(
    null
  );

  useEffect(() => {
    setMonthlyIncome(String(borrower.defaultMonthlyIncome));
    setExistingDebt(String(borrower.defaultExistingDebt));
    setRepaymentScore(String(borrower.defaultRepaymentScore));
    setFormError(null);
    setActionBanner(null);
  }, [borrower]);

  const borrowerLoans = loans.filter((l) => l.borrowerId === borrower.id);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setHashingFile(true);
    setFormError(null);
    try {
      const record = await ingestFileToIpfs(file);
      setUploadedRecord(record);
    } catch {
      setFormError('Failed to hash document bytes via WebCrypto SHA-256.');
    } finally {
      setHashingFile(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setActionBanner(null);

    const inc = Number(monthlyIncome);
    const debt = Number(existingDebt);
    const rep = Number(repaymentScore);
    const reqAmt = Number(requestedAmount);
    const ten = Number(tenureMonths);

    if (!inc || inc < 5000) {
      setFormError('Monthly income must be at least ₹5,000.');
      return;
    }
    if (reqAmt < 10000) {
      setFormError('Requested loan amount must be at least ₹10,000.');
      return;
    }
    const maxAllowed = inc * config.maxLoanToIncomeMultiplier;
    if (reqAmt > maxAllowed) {
      setFormError(
        `Requested amount exceeds platform cap of ${config.maxLoanToIncomeMultiplier}x monthly income (max ₹${maxAllowed.toLocaleString('en-IN')}).`
      );
      return;
    }
    if (!purpose.trim()) {
      setFormError('Please specify a loan purpose.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitLoan({
        borrower,
        monthlyIncome: inc,
        existingDebt: Math.max(0, debt || 0),
        repaymentHistoryScore: Math.min(100, Math.max(0, rep || 0)),
        requestedAmount: reqAmt,
        tenureMonths: ten,
        purpose: purpose.trim(),
        uploadedIpfsRecord: uploadedRecord,
      });
      setUploadedRecord(null);
      setActionBanner(
        'Loan application scored by Logistic Regression ML, anchored on IPFS, and mined to the blockchain ledger.'
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to submit application.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Identity & Verifiable Credential Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>W3C Decentralized Identity</span>
              <span aria-hidden="true">·</span>
              <span>{borrower.riskProfileLabel}</span>
              <span aria-hidden="true">·</span>
              <span>100% Synthetic Demo Credential</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-semibold text-slate-900">
                {borrower.name}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                VC Verified
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs text-indigo-700 break-all">
              <Fingerprint className="h-4 w-4 shrink-0 text-indigo-600" />
              <span>{borrower.did}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            <div>
              <div className="text-xs text-slate-500">KYC Attestation</div>
              <div className="mt-0.5 text-xs font-medium text-slate-900">
                {borrower.vc.credentialSubject.kycLevel}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Verified Income Band</div>
              <div className="mt-0.5 font-mono text-xs font-medium text-slate-900">
                {borrower.vc.credentialSubject.verifiedIncomeBand}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">VC Signature Digest</div>
              <div className="mt-0.5 font-mono text-xs text-slate-700">
                {borrower.vc.proof.signatureDigest.slice(0, 18)}…
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Apply for Loan Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="border-b border-slate-200 pb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Apply for Smart Loan
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Evaluated instantly by our in-browser Logistic Regression credit
              model and anchored to IPFS + SHA-256 chain.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Monthly Income (₹)
                </label>
                <input
                  type="number"
                  min={5000}
                  step={1000}
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Existing Debt (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={existingDebt}
                  onChange={(e) => setExistingDebt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Requested Amount (₹)
                </label>
                <input
                  type="number"
                  min={10000}
                  step={5000}
                  value={requestedAmount}
                  onChange={(e) => setRequestedAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Tenure (Months)
                </label>
                <select
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
                >
                  <option value="12">12 months</option>
                  <option value="18">18 months</option>
                  <option value="24">24 months</option>
                  <option value="36">36 months</option>
                  <option value="48">48 months</option>
                  <option value="60">60 months</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label className="font-medium text-slate-700">
                  Repayment History Score (0–100)
                </label>
                <span className="font-mono font-semibold text-indigo-700">
                  {repaymentScore}/100
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={repaymentScore}
                onChange={(e) => setRepaymentScore(e.target.value)}
                className="mt-1.5 w-full accent-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Loan Purpose
              </label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g., Business expansion, equipment purchase"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Supporting Document (IPFS SHA-256 Content Addressing)
              </label>
              <label className="mt-1 flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 hover:border-indigo-400 hover:bg-indigo-50/40 transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileUp className="h-4 w-4 shrink-0 text-indigo-600" />
                  <span className="truncate text-xs text-slate-700">
                    {hashingFile
                      ? 'Computing SHA-256 & CIDv1…'
                      : uploadedRecord
                        ? uploadedRecord.fileName
                        : 'Upload PDF, PNG, JPG, or TXT (optional — auto-generates attestation if omitted)'}
                  </span>
                </div>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.svg,.txt,.csv,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {uploadedRecord && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs">
                  <span className="truncate font-mono text-emerald-900">
                    CID: {uploadedRecord.cid}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPreviewCid(uploadedRecord.cid)}
                    className="shrink-0 font-medium text-indigo-700 hover:underline"
                  >
                    Preview
                  </button>
                </div>
              )}
            </div>

            {formError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {formError}
              </div>
            )}

            {actionBanner && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{actionBanner}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || hashingFile}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {submitting
                ? 'Scoring & Mining Block…'
                : 'Submit Loan Application'}
            </button>
          </form>
        </section>

        {/* Right: My Loans & Repayments */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                My Loan Contracts & Repayments
              </h3>
              <p className="text-xs text-slate-500">
                Showing {borrowerLoans.length} contract(s) bound to{' '}
                <span className="font-mono">{borrower.did.slice(0, 18)}…</span>
              </p>
            </div>
          </div>

          {borrowerLoans.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-medium text-slate-800">
                No loan applications yet for {borrower.name}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Submit the application form to generate an ML credit assessment
                and deploy a smart contract record.
              </p>
            </div>
          ) : (
            borrowerLoans.map((loan) => {
              const progressPct =
                loan.totalRepayable > 0
                  ? Math.min(
                      100,
                      Math.round((loan.amountRepaid / loan.totalRepayable) * 100)
                    )
                  : 0;
              const isXaiOpen = expandedXaiLoanId === loan.id;

              return (
                <article
                  key={loan.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-medium text-slate-700">
                          {loan.id}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(loan.createdAt).toLocaleDateString()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onPreviewCid(loan.documentCid)}
                          className="font-mono text-indigo-700 hover:underline"
                        >
                          IPFS: {loan.documentCid.slice(0, 16)}…
                        </button>
                      </div>
                      <h4 className="mt-1 text-base font-semibold text-slate-900">
                        {loan.purpose}
                      </h4>
                    </div>

                    <div className="flex items-center gap-2">
                      <RiskTierLabel tier={loan.mlAssessment.riskTier} />
                      <LoanStatusLabel status={loan.status} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div>
                      <div className="text-xs text-slate-500">Principal</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                        ₹{loan.requestedAmount.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">
                        AI Score & Rate
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                        {loan.mlAssessment.creditScore}/850 · {loan.interestRate}%
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Monthly EMI</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                        ₹{loan.emiAmount.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">
                        Remaining Balance
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                        ₹{loan.remainingBalance.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  {(loan.status === 'ACTIVE' || loan.status === 'COMPLETED') && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs text-slate-600">
                        <span>
                          Repayment Progress ({loan.emisPaid} / {loan.tenureMonths}{' '}
                          EMIs)
                        </span>
                        <span className="font-mono font-medium">
                          ₹{loan.amountRepaid.toLocaleString('en-IN')} / ₹
                          {loan.totalRepayable.toLocaleString('en-IN')} (
                          {progressPct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full bg-emerald-600 transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {loan.lenderDecisionReason && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">
                        On-Chain Underwriting Rationale:{' '}
                      </span>
                      {loan.lenderDecisionReason}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedXaiLoanId(isXaiOpen ? null : loan.id)
                      }
                      className="text-xs font-medium text-indigo-700 hover:underline"
                    >
                      {isXaiOpen
                        ? 'Hide AI Risk Explanation'
                        : 'View Explainable AI Breakdown'}
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {loan.status === 'APPROVED' && (
                        <span className="text-xs text-indigo-700 font-medium">
                          Approved — Awaiting Lender Escrow Disbursement
                        </span>
                      )}
                      {loan.status === 'ACTIVE' && loan.remainingBalance > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onRepayEmi(
                                loan.id,
                                Math.min(loan.emiAmount, loan.remainingBalance)
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 transition-colors"
                          >
                            <IndianRupee className="h-3.5 w-3.5" />
                            Pay Monthly EMI (₹
                            {Math.min(
                              loan.emiAmount,
                              loan.remainingBalance
                            ).toLocaleString('en-IN')}
                            )
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRepayEmi(loan.id, loan.remainingBalance)
                            }
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            Settle Full Balance
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isXaiOpen && (
                    <div className="border-t border-slate-200 pt-4">
                      <XaiBreakdownChart
                        assessment={loan.mlAssessment}
                        compact
                      />
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
