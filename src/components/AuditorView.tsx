import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSearch,
  Link2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import type {
  BlockchainBlock,
  ChainVerificationResult,
} from '../types/finchain';

interface AuditorViewProps {
  chain: BlockchainBlock[];
  verificationResult: ChainVerificationResult | null;
  tamperedActive: boolean;
  onSimulateTamper: () => void;
  onRunVerification: () => Promise<void>;
  onPreviewCid: (cid: string) => void;
}

export function AuditorView({
  chain,
  verificationResult,
  tamperedActive,
  onSimulateTamper,
  onRunVerification,
  onPreviewCid,
}: AuditorViewProps) {
  const [verifying, setVerifying] = useState(false);
  const [expandedBlock, setExpandedBlock] = useState<number | null>(null);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      await onRunVerification();
    } finally {
      setVerifying(false);
    }
  };

  const compromisedSet = new Set(
    verificationResult?.compromisedBlockIndices ?? []
  );

  const detailsByIndex = new Map(
    (verificationResult?.details ?? []).map((d) => [d.blockIndex, d])
  );

  return (
    <div className="space-y-6">
      {/* Auditor Header & Tamper Detection Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Link2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>Immutable SHA-256 Hash-Linked Ledger</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{chain.length} Mined Blocks</span>
            </div>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">
              Cryptographic Audit Trail & Tamper Detection
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onSimulateTamper}
              disabled={tamperedActive}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-medium text-red-900 hover:bg-red-100 disabled:opacity-50 transition-colors"
            >
              <AlertTriangle className="h-4 w-4 text-red-600" />
              {tamperedActive
                ? 'Database Tamper Injected'
                : 'Simulate Database Tamper'}
            </button>
            <button
              type="button"
              onClick={handleVerify}
              disabled={verifying}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              <ShieldCheck className="h-4 w-4" />
              {verifying
                ? 'Recalculating SHA-256…'
                : 'Run Integrity Verification'}
            </button>
          </div>
        </div>

        {/* Verification Result Banner */}
        {verificationResult && (
          <div
            className={`mt-5 rounded-lg border p-4 ${
              verificationResult.isValid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-red-300 bg-red-50 text-red-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-sm">
                {verificationResult.isValid ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <ShieldAlert className="h-5 w-5 text-red-600" />
                )}
                <span>{verificationResult.summary}</span>
              </div>
              <span className="font-mono text-xs opacity-75">
                Verified at{' '}
                {new Date(verificationResult.checkedAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Chronological Block Explorer */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Block Explorer (Chronological Ledger)
          </h3>
          <span className="text-xs text-slate-500">
            Click any block row to inspect canonical payload & SHA-256 hash
            proof
          </span>
        </div>

        <div className="divide-y divide-slate-200">
          {chain.map((block) => {
            const isCompromised = compromisedSet.has(block.blockIndex);
            const detail = detailsByIndex.get(block.blockIndex);
            const isExpanded =
              expandedBlock === block.blockIndex || isCompromised;

            return (
              <div
                key={block.blockIndex}
                className={
                  isCompromised
                    ? 'bg-red-50/80 transition-colors'
                    : 'bg-white hover:bg-slate-50/70 transition-colors'
                }
              >
                <div className="flex flex-col gap-3 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold ${
                          isCompromised
                            ? 'border-red-300 bg-red-100 text-red-900'
                            : 'border-slate-200 bg-slate-100 text-slate-800'
                        }`}
                      >
                        Block #{block.blockIndex}
                      </span>
                      <span className="font-mono text-xs font-semibold text-indigo-700">
                        {block.eventType}
                      </span>
                      {block.loanId && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="font-mono text-xs text-slate-700">
                            {block.loanId}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-xs text-slate-500">
                        {new Date(block.timestamp).toLocaleString()}
                      </span>
                      {isCompromised && (
                        <span className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">
                          <ShieldAlert className="h-3 w-3" />
                          TAMPER DETECTED
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-600">
                      <span>Tx: {block.txHash.slice(0, 24)}…</span>
                      <span>Prev: {block.previousHash.slice(0, 18)}…</span>
                      <span>Nonce: {block.nonce}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {block.ipfsCid && (
                      <button
                        type="button"
                        onClick={() => onPreviewCid(block.ipfsCid!)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] text-indigo-700 hover:bg-indigo-50"
                      >
                        <FileSearch className="h-3 w-3" />
                        CID: {block.ipfsCid.slice(0, 12)}…
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBlock(
                          expandedBlock === block.blockIndex
                            ? null
                            : block.blockIndex
                        )
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      {isExpanded ? (
                        <>
                          Hide <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Inspect <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200/80 bg-slate-50/70 px-6 py-4 space-y-3">
                    {isCompromised && detail && (
                      <div className="rounded-lg border border-red-300 bg-red-100/70 p-3 text-xs text-red-950 space-y-1">
                        <div className="font-semibold">
                          Cryptographic Failure Reasons:
                        </div>
                        {detail.failureReasons.map((r, idx) => (
                          <div key={idx} className="font-mono text-[11px]">
                            • {r}
                          </div>
                        ))}
                        <div className="mt-2 grid grid-cols-1 gap-2 pt-1 font-mono text-[11px] sm:grid-cols-2">
                          <div className="break-all">
                            <strong>Stored Data Hash:</strong>{' '}
                            {detail.storedDataHash}
                          </div>
                          <div className="break-all text-red-800">
                            <strong>Recalculated SHA-256:</strong>{' '}
                            {detail.expectedDataHash}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      <div>
                        <div className="text-slate-500">Actor DID</div>
                        <div className="mt-0.5 break-all font-mono text-slate-800">
                          {block.actorDid}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">
                          Data Payload SHA-256
                        </div>
                        <div className="mt-0.5 break-all font-mono text-slate-800">
                          {block.dataHash}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs text-slate-500 mb-1">
                        Anchored Event Payload
                      </div>
                      <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-800">
                        {JSON.stringify(block.payload, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
