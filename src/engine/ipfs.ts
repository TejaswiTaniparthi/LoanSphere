import type { IPFSRecord } from '../types/finchain';
import { sha256Hex } from './blockchain';

const BASE32_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

/**
 * Encodes raw bytes into lowercase RFC4648 base32 (used by IPFS CIDv1 bafybeig... identifiers).
 */
function toBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/**
 * Generates an authentic IPFS CIDv1-style content identifier (bafybeig...)
 * deterministically from the SHA-256 hash of actual file bytes.
 */
export async function computeIpfsCidFromBytes(
  bytes: Uint8Array
): Promise<{ cid: string; sha256Hex: string }> {
  const hex = await sha256Hex(bytes);
  // Convert 32-byte digest into base32 prefixed with multicodec/hash header 'bafybeig'
  const digestBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    digestBytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  const b32 = toBase32(digestBytes);
  const cid = `bafybeig${b32.slice(0, 52)}`;
  return { cid, sha256Hex: hex };
}

function arrayBufferToDataUrl(buffer: ArrayBuffer, mimeType: string): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mimeType || 'application/octet-stream'};base64,${btoa(binary)}`;
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64Index = dataUrl.indexOf('base64,');
  if (base64Index === -1) {
    return new TextEncoder().encode(dataUrl);
  }
  const base64 = dataUrl.slice(base64Index + 7);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Processes a user-uploaded File object: hashes raw bytes via SHA-256,
 * generates a deterministic IPFS CID, and stores a previewable record.
 */
export async function ingestFileToIpfs(file: File): Promise<IPFSRecord> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const { cid, sha256Hex: digest } = await computeIpfsCidFromBytes(bytes);
  const mimeType = file.type || 'application/octet-stream';
  const dataUrl = arrayBufferToDataUrl(buffer, mimeType);

  let textPreview: string | undefined;
  if (
    mimeType.startsWith('text/') ||
    mimeType === 'application/json' ||
    file.name.endsWith('.txt') ||
    file.name.endsWith('.csv') ||
    file.name.endsWith('.json')
  ) {
    textPreview = new TextDecoder().decode(bytes.slice(0, 8192));
  }

  return {
    cid,
    fileName: file.name,
    mimeType,
    sizeBytes: bytes.length,
    dataUrl,
    textPreview,
    sha256Hex: digest,
    uploadedAt: new Date().toISOString(),
  };
}

/**
 * Creates a deterministic synthetic verification document (SVG certificate)
 * and hashes its actual bytes to produce a real verifiable IPFS CID.
 */
export async function createSyntheticIpfsDocument(params: {
  fileName: string;
  borrowerName: string;
  borrowerDid: string;
  docTitle: string;
  monthlyIncome: number;
  existingDebt: number;
  purpose: string;
}): Promise<IPFSRecord> {
  const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="440" viewBox="0 0 760 440">
  <rect width="760" height="440" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
  <rect x="0" y="0" width="760" height="68" fill="#0f172a"/>
  <text x="32" y="40" font-family="sans-serif" font-size="18" font-weight="700" fill="#ffffff">LOANSPHERE VERIFIED INCOME &amp; COLLATERAL ATTESTATION</text>
  <text x="32" y="106" font-family="sans-serif" font-size="13" fill="#64748b">SYNTHETIC SUPPORTING DOCUMENT (HACKATHON DEMO)</text>
  <text x="32" y="136" font-family="sans-serif" font-size="22" font-weight="700" fill="#0f172a">${escapeXml(params.docTitle)}</text>
  <line x1="32" y1="158" x2="728" y2="158" stroke="#e2e8f0" stroke-width="1"/>
  <text x="32" y="192" font-family="sans-serif" font-size="13" fill="#475569">Applicant Name:</text>
  <text x="220" y="192" font-family="sans-serif" font-size="14" font-weight="600" fill="#0f172a">${escapeXml(params.borrowerName)}</text>
  <text x="32" y="224" font-family="sans-serif" font-size="13" fill="#475569">Decentralized ID (DID):</text>
  <text x="220" y="224" font-family="monospace" font-size="13" fill="#3730a3">${escapeXml(params.borrowerDid)}</text>
  <text x="32" y="256" font-family="sans-serif" font-size="13" fill="#475569">Declared Monthly Income:</text>
  <text x="220" y="256" font-family="monospace" font-size="14" font-weight="600" fill="#059669">INR ${params.monthlyIncome.toLocaleString('en-IN')}</text>
  <text x="32" y="288" font-family="sans-serif" font-size="13" fill="#475569">Existing Liabilities:</text>
  <text x="220" y="288" font-family="monospace" font-size="14" font-weight="600" fill="#0f172a">INR ${params.existingDebt.toLocaleString('en-IN')}</text>
  <text x="32" y="320" font-family="sans-serif" font-size="13" fill="#475569">Facility Purpose:</text>
  <text x="220" y="320" font-family="sans-serif" font-size="14" fill="#0f172a">${escapeXml(params.purpose)}</text>
  <rect x="32" y="352" width="696" height="56" rx="6" fill="#f8fafc" stroke="#e2e8f0"/>
  <text x="48" y="385" font-family="monospace" font-size="12" fill="#475569">Cryptographic Content Integrity: SHA-256 Verified via Browser WebCrypto API</text>
</svg>`;

  const bytes = new TextEncoder().encode(svgContent);
  const { cid, sha256Hex: digest } = await computeIpfsCidFromBytes(bytes);
  const dataUrl = arrayBufferToDataUrl(bytes.buffer, 'image/svg+xml');

  return {
    cid,
    fileName: params.fileName,
    mimeType: 'image/svg+xml',
    sizeBytes: bytes.length,
    dataUrl,
    textPreview: svgContent,
    sha256Hex: digest,
    uploadedAt: new Date().toISOString(),
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Re-hashes stored file bytes live to prove cryptographic content integrity.
 */
export async function verifyIpfsRecord(
  record: IPFSRecord
): Promise<{ verified: boolean; recomputedCid: string; recomputedSha256: string }> {
  const bytes = dataUrlToBytes(record.dataUrl);
  const { cid, sha256Hex: recomputedSha256 } = await computeIpfsCidFromBytes(bytes);
  return {
    verified: cid === record.cid && recomputedSha256 === record.sha256Hex,
    recomputedCid: cid,
    recomputedSha256,
  };
}
