import { ShieldPlus, X } from 'lucide-react';
import React, { useState } from 'react';

interface RegisterBorrowerModalProps {
  open: boolean;
  onClose: () => void;
  onRegister: (input: {
    name: string;
    monthlyIncome: number;
    existingDebt: number;
    repaymentScore: number;
  }) => Promise<void>;
}

export function RegisterBorrowerModal({
  open,
  onClose,
  onRegister,
}: RegisterBorrowerModalProps) {
  const [name, setName] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('95000');
  const [existingDebt, setExistingDebt] = useState('180000');
  const [repaymentScore, setRepaymentScore] = useState('82');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onRegister({
        name: name.trim(),
        monthlyIncome: Math.max(10000, Number(monthlyIncome) || 50000),
        existingDebt: Math.max(0, Number(existingDebt) || 0),
        repaymentScore: Math.min(
          100,
          Math.max(0, Number(repaymentScore) || 70)
        ),
      });
      setName('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-modal-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <ShieldPlus className="h-5 w-5 text-indigo-600" />
            <h3
              id="register-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              Register Synthetic Borrower Identity
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close registration modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <p className="text-xs text-slate-500">
            Creates a new deterministic W3C DID (<code className="font-mono">did:ethr:0x…</code>), issues a SHA-256 signed Verifiable Credential, and anchors the identity event on-chain.
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Full Name (Synthetic)
            </label>
            <input
              type="text"
              required
              placeholder="e.g., Kabir Kulkarni"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Monthly Income (₹)
              </label>
              <input
                type="number"
                min={10000}
                step={1000}
                required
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
                required
                value={existingDebt}
                onChange={(e) => setExistingDebt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Baseline Repayment Score (0–100)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              required
              value={repaymentScore}
              onChange={(e) => setRepaymentScore(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Minting DID & VC…' : 'Create Identity & Mint VC'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
