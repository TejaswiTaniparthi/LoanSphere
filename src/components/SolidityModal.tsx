import { Check, Copy, FileCode2, X } from 'lucide-react';
import { useState } from 'react';
import { SOLIDITY_SMART_CONTRACT_SOURCE } from '../engine/smartContract';

interface SolidityModalProps {
  open: boolean;
  onClose: () => void;
}

export function SolidityModal({ open, onClose }: SolidityModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SOLIDITY_SMART_CONTRACT_SOURCE);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="solidity-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileCode2 className="h-5 w-5 text-indigo-600" />
            <div>
              <h3
                id="solidity-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                LoanSphereLoanAgreement.sol
              </h3>
              <p className="text-xs text-slate-500">
                Solidity ^0.8.24 · Deterministic state machine with custom revert
                errors and reentrancy lock
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Source
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Close Solidity source modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-950 p-5">
          <pre className="font-mono text-xs leading-relaxed text-slate-100">
            <code>{SOLIDITY_SMART_CONTRACT_SOURCE}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
