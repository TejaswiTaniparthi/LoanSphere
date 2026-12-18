import type {
  BlockchainBlock,
  BlockchainEventType,
  BlockVerificationDetail,
  ChainVerificationResult,
  LoanApplication,
} from '../types/finchain';

/**
 * Deterministic canonical JSON serialization so SHA-256 digests are invariant
 * regardless of object key insertion order.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => stableStringify(item)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return (
    '{' +
    sortedKeys
      .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
      .join(',') +
    '}'
  );
}

/**
 * Browser-native WebCrypto SHA-256 hash returning lowercase hex string.
 */
export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  // Create a clean ArrayBuffer copy to satisfy strict BufferSource typing across TS targets
  const buffer = new Uint8Array(data).buffer;
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generates a deterministic synthetic Ethereum-style DID (did:ethr:0x...) using SHA-256.
 */
export async function generateDidFromSeed(seed: string): Promise<string> {
  const digest = await sha256Hex(`did:finchain:${seed}`);
  return `did:ethr:0x${digest.slice(0, 40)}`;
}

/**
 * Generates a deterministic contract address from loan ID.
 */
export async function generateContractAddress(loanId: string): Promise<string> {
  const digest = await sha256Hex(`contract:LoanAgreement:${loanId}`);
  return `0x${digest.slice(0, 40)}`;
}

export function buildBlockDataCanonical(params: {
  timestamp: string;
  eventType: BlockchainEventType;
  actorDid: string;
  loanId?: string;
  ipfsCid?: string;
  payload: Record<string, unknown>;
}): string {
  return stableStringify({
    timestamp: params.timestamp,
    eventType: params.eventType,
    actorDid: params.actorDid,
    loanId: params.loanId ?? null,
    ipfsCid: params.ipfsCid ?? null,
    payload: params.payload,
  });
}

export function buildBlockTxCanonical(params: {
  blockIndex: number;
  timestamp: string;
  previousHash: string;
  dataHash: string;
  nonce: number;
}): string {
  return stableStringify({
    blockIndex: params.blockIndex,
    timestamp: params.timestamp,
    previousHash: params.previousHash,
    dataHash: params.dataHash,
    nonce: params.nonce,
  });
}

/**
 * Mines and appends a real SHA-256 hash-linked block with Proof-of-Work nonce
 * (leading '0' hex character proof for instant browser responsiveness).
 */
export async function mineNextBlock(
  chain: BlockchainBlock[],
  params: {
    eventType: BlockchainEventType;
    actorDid: string;
    loanId?: string;
    ipfsCid?: string;
    payload: Record<string, unknown>;
    timestamp?: string;
  }
): Promise<BlockchainBlock> {
  const blockIndex = chain.length;
  const timestamp = params.timestamp ?? new Date().toISOString();
  const previousHash =
    blockIndex === 0
      ? '0000000000000000000000000000000000000000000000000000000000000000'
      : chain[blockIndex - 1].txHash;

  const dataCanonical = buildBlockDataCanonical({
    timestamp,
    eventType: params.eventType,
    actorDid: params.actorDid,
    loanId: params.loanId,
    ipfsCid: params.ipfsCid,
    payload: params.payload,
  });
  const dataHash = await sha256Hex(dataCanonical);

  let nonce = 0;
  let txHash = '';
  // Lightweight PoW: find nonce such that SHA-256 begins with '0' (avg 16 hashes)
  while (nonce < 512) {
    const txCanonical = buildBlockTxCanonical({
      blockIndex,
      timestamp,
      previousHash,
      dataHash,
      nonce,
    });
    txHash = await sha256Hex(txCanonical);
    if (txHash.startsWith('0')) {
      break;
    }
    nonce++;
  }

  return {
    blockIndex,
    timestamp,
    eventType: params.eventType,
    actorDid: params.actorDid,
    loanId: params.loanId,
    ipfsCid: params.ipfsCid,
    payload: params.payload,
    previousHash,
    dataHash,
    txHash,
    nonce,
  };
}

/**
 * Full chain integrity verifier:
 * 1. Recalculates SHA-256 dataHash from each block's payload & metadata
 * 2. Recalculates SHA-256 txHash from block header + nonce
 * 3. Verifies previousHash === prior block's txHash
 * 4. Cross-checks off-chain loan storage amounts against anchored on-chain block payloads
 */
export async function verifyBlockchainIntegrity(
  chain: BlockchainBlock[],
  loans: LoanApplication[]
): Promise<ChainVerificationResult> {
  const details: BlockVerificationDetail[] = [];
  const compromisedBlockIndices: number[] = [];

  const loanMap = new Map<string, LoanApplication>();
  for (const loan of loans) {
    loanMap.set(loan.id, loan);
  }

  for (let i = 0; i < chain.length; i++) {
    const block = chain[i];
    const failureReasons: string[] = [];

    const expectedPrev =
      i === 0
        ? '0000000000000000000000000000000000000000000000000000000000000000'
        : chain[i - 1].txHash;
    const previousHashValid = block.previousHash === expectedPrev;
    if (!previousHashValid) {
      failureReasons.push(
        `Previous hash link broken (expected ${expectedPrev.slice(0, 12)}…, found ${block.previousHash.slice(0, 12)}…)`
      );
    }

    const expectedDataHash = await sha256Hex(
      buildBlockDataCanonical({
        timestamp: block.timestamp,
        eventType: block.eventType,
        actorDid: block.actorDid,
        loanId: block.loanId,
        ipfsCid: block.ipfsCid,
        payload: block.payload,
      })
    );
    const dataHashValid = expectedDataHash === block.dataHash;
    if (!dataHashValid) {
      failureReasons.push(
        `Payload SHA-256 mismatch (stored ${block.dataHash.slice(0, 12)}… vs computed ${expectedDataHash.slice(0, 12)}…)`
      );
    }

    const expectedTxHash = await sha256Hex(
      buildBlockTxCanonical({
        blockIndex: block.blockIndex,
        timestamp: block.timestamp,
        previousHash: block.previousHash,
        dataHash: block.dataHash,
        nonce: block.nonce,
      })
    );
    const txHashValid = expectedTxHash === block.txHash;
    if (!txHashValid) {
      failureReasons.push(
        `Block Tx Hash mismatch (stored ${block.txHash.slice(0, 12)}… vs computed ${expectedTxHash.slice(0, 12)}…)`
      );
    }

    // State anchor check against off-chain loan DB
    let stateAnchorValid = true;
    if (block.loanId && loanMap.has(block.loanId)) {
      const loan = loanMap.get(block.loanId)!;
      if (
        block.eventType === 'LOAN_SUBMITTED' &&
        typeof block.payload.requestedAmount === 'number' &&
        Math.abs(block.payload.requestedAmount - loan.requestedAmount) > 0.01
      ) {
        stateAnchorValid = false;
        failureReasons.push(
          `Off-chain loan principal mismatch: ledger anchored ₹${Number(block.payload.requestedAmount).toLocaleString('en-IN')}, database shows ₹${loan.requestedAmount.toLocaleString('en-IN')}`
        );
      }
      if (
        block.eventType === 'FUNDS_DISBURSED' &&
        typeof block.payload.amountDisbursed === 'number' &&
        Math.abs(block.payload.amountDisbursed - loan.amountDisbursed) > 0.01
      ) {
        stateAnchorValid = false;
        failureReasons.push(
          `Off-chain disbursement mismatch: ledger anchored ₹${Number(block.payload.amountDisbursed).toLocaleString('en-IN')}, database shows ₹${loan.amountDisbursed.toLocaleString('en-IN')}`
        );
      }
    }

    if (
      !previousHashValid ||
      !dataHashValid ||
      !txHashValid ||
      !stateAnchorValid
    ) {
      compromisedBlockIndices.push(block.blockIndex);
    }

    details.push({
      blockIndex: block.blockIndex,
      storedDataHash: block.dataHash,
      expectedDataHash,
      storedTxHash: block.txHash,
      expectedTxHash,
      previousHashValid,
      dataHashValid,
      txHashValid,
      stateAnchorValid,
      failureReasons,
    });
  }

  const isValid = compromisedBlockIndices.length === 0;
  return {
    isValid,
    checkedAt: new Date().toISOString(),
    checkedBlocks: chain.length,
    compromisedBlockIndices,
    details,
    summary: isValid
      ? `All ${chain.length} blocks passed SHA-256 hash-link and state anchor verification.`
      : `Integrity alert: ${compromisedBlockIndices.length} compromised block(s) detected (#${compromisedBlockIndices.join(', #')}).`,
  };
}
