import { CheckCircle2, FileText, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { verifyIpfsRecord } from '../engine/ipfs';
import type { IPFSRecord } from '../types/finchain';

interface IpfsPreviewModalProps {
  record: IPFSRecord | null;
  onClose: () => void;
}

export function IpfsPreviewModal({ record, onClose }: IpfsPreviewModalProps) {
  const [verification, setVerification] = useState<{
    verified: boolean;
    recomputedCid: string;
    recomputedSha256: string;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    setVerification(null);
  }, [record?.cid]);

  if (!record) return null;

  const handleVerifyBytes = async () => {
    setVerifying(true);
    try {
      const result = await verifyIpfsRecord(record);
      setVerification(result);
    } finally {
      setVerifying(false);
    }
  };

  const isImage = record.mimeType.startsWith('image/');
  const isPdf = record.mimeType === 'application/pdf';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ipfs-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <FileText className="h-3.5 w-3.5 text-indigo-600" />
              <span>IPFS Content-Addressed Object</span>
              <span aria-hidden="true">·</span>
              <span>{(record.sizeBytes / 1024).toFixed(1)} KB</span>
              <span aria-hidden="true">·</span>
              <span>{record.mimeType}</span>
            </div>
            <h3
              id="ipfs-modal-title"
              className="mt-1 truncate text-base font-semibold text-slate-900"
            >
              {record.fileName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close document preview"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
            <div className="min-w-0">
              <div className="text-slate-500">Content Identifier (CIDv1)</div>
              <div className="mt-0.5 break-all font-mono font-medium text-indigo-700">
                {record.cid}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-slate-500">SHA-256 Digest (Raw Bytes)</div>
              <div className="mt-0.5 break-all font-mono text-slate-800">
                {record.sha256Hex}
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
            {isImage ? (
              <div className="flex items-center justify-center bg-white p-4">
                <img
                  src={record.dataUrl}
                  alt={record.fileName}
                  referrerPolicy="no-referrer"
                  className="max-h-[380px] w-auto object-contain"
                />
              </div>
            ) : isPdf ? (
              <iframe
                src={record.dataUrl}
                title={record.fileName}
                className="h-[380px] w-full bg-white"
              />
            ) : record.textPreview ? (
              <pre className="max-h-[380px] overflow-auto bg-slate-900 p-4 font-mono text-xs text-slate-100 whitespace-pre-wrap">
                {record.textPreview}
              </pre>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
                <FileText className="h-8 w-8 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">
                  Binary payload stored in browser IPFS cache
                </p>
                <a
                  href={record.dataUrl}
                  download={record.fileName}
                  className="mt-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Download Original File
                </a>
              </div>
            )}
          </div>

          {verification && (
            <div
              className={`rounded-lg border p-3.5 text-xs ${
                verification.verified
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  {verification.verified
                    ? 'Cryptographic Content Match Confirmed'
                    : 'Content Hash Mismatch Detected'}
                </span>
              </div>
              <div className="mt-1.5 font-mono text-[11px] break-all">
                Recomputed CID: {verification.recomputedCid}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <span className="text-xs text-slate-500">
            Uploaded {new Date(record.uploadedAt).toLocaleString()}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleVerifyBytes}
              disabled={verifying}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
              {verifying ? 'Hashing Bytes…' : 'Verify File Bytes (SHA-256)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
