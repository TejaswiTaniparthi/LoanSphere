import type {
  BlockchainBlock,
  BorrowerProfile,
  IPFSRecord,
  LoanApplication,
  PlatformConfig,
  VerifiableCredential,
} from '../types/finchain';
import {
  generateContractAddress,
  generateDidFromSeed,
  mineNextBlock,
  sha256Hex,
  stableStringify,
} from './blockchain';
import { createSyntheticIpfsDocument } from './ipfs';
import type { LogisticRegressionCreditModel } from './mlModel';
import { calculateMonthlyEmi, LoanAgreementContract } from './smartContract';

export const STORAGE_KEY = 'loansphere_platform_state_v1';

export const INSTITUTION_DIDS = {
  lender: 'did:ethr:0x9b01f4a2e7c83019d55a2b8e110c4f78d931e4c7',
  auditor: 'did:ethr:0x5d4088c1b9e24a03f71d9c6e4402b8a17e55a119',
  admin: 'did:ethr:0x1e8823f9a0d17c65b48e2a903c77f1d45b80c304',
  issuer: 'did:ethr:0xfc2026a9b4e11d8803c75a66e92b10d47f880001',
};

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  interestRates: {
    Low: 8.5,
    Medium: 13.75,
    High: 21.5,
  },
  maxLoanToIncomeMultiplier: 18,
  minAutoScoreThreshold: 720,
};

export interface PersistedPlatformState {
  borrowers: BorrowerProfile[];
  loans: LoanApplication[];
  chain: BlockchainBlock[];
  ipfsStore: Record<string, IPFSRecord>;
  config: PlatformConfig;
}

export async function createSignedVerifiableCredential(params: {
  did: string;
  fullName: string;
  kycLevel: string;
  verifiedIncomeBand: string;
  syntheticIdRef: string;
  issuanceDate?: string;
}): Promise<VerifiableCredential> {
  const issuanceDate = params.issuanceDate ?? new Date().toISOString();
  const credentialSubject = {
    id: params.did,
    fullName: params.fullName,
    kycLevel: params.kycLevel,
    verifiedIncomeBand: params.verifiedIncomeBand,
    jurisdiction: 'IN-SYNTHETIC-SANDBOX',
    syntheticIdRef: params.syntheticIdRef,
  };
  const signatureDigest = await sha256Hex(
    stableStringify({
      issuer: INSTITUTION_DIDS.issuer,
      issuanceDate,
      credentialSubject,
    })
  );

  return {
    id: `urn:uuid:${signatureDigest.slice(0, 8)}-${signatureDigest.slice(8, 12)}-4000-8000-${signatureDigest.slice(12, 24)}`,
    type: ['VerifiableCredential', 'SyntheticCreditIdentityCredential'],
    issuer: INSTITUTION_DIDS.issuer,
    issuanceDate,
    credentialSubject,
    proof: {
      type: 'Sha256CanonicalAttestation2026',
      created: issuanceDate,
      verificationMethod: `${INSTITUTION_DIDS.issuer}#key-1`,
      signatureDigest: `0x${signatureDigest}`,
    },
  };
}

export async function buildSeedPlatformState(
  model: LogisticRegressionCreditModel
): Promise<PersistedPlatformState> {
  const config: PlatformConfig = {
    interestRates: { ...DEFAULT_PLATFORM_CONFIG.interestRates },
    maxLoanToIncomeMultiplier:
      DEFAULT_PLATFORM_CONFIG.maxLoanToIncomeMultiplier,
    minAutoScoreThreshold: DEFAULT_PLATFORM_CONFIG.minAutoScoreThreshold,
  };

  const aliceDid = await generateDidFromSeed('alice-sharma-2026');
  const priyaDid = await generateDidFromSeed('priya-deshmukh-2026');
  const rohanDid = await generateDidFromSeed('rohan-verma-2026');

  const t0 = '2026-12-15T09:00:00.000Z';
  const aliceVc = await createSignedVerifiableCredential({
    did: aliceDid,
    fullName: 'Alice Sharma',
    kycLevel: 'Tier-1 Verified (Synthetic)',
    verifiedIncomeBand: '₹1,25,000 – ₹1,75,000 / mo',
    syntheticIdRef: 'SYN-KYC-ALICE-001',
    issuanceDate: t0,
  });

  const priyaVc = await createSignedVerifiableCredential({
    did: priyaDid,
    fullName: 'Priya Deshmukh',
    kycLevel: 'Tier-1 Verified (Synthetic)',
    verifiedIncomeBand: '₹75,000 – ₹1,10,000 / mo',
    syntheticIdRef: 'SYN-KYC-PRIYA-002',
    issuanceDate: '2026-12-16T08:30:00.000Z',
  });

  const rohanVc = await createSignedVerifiableCredential({
    did: rohanDid,
    fullName: 'Rohan Verma',
    kycLevel: 'Tier-1 Verified (Synthetic)',
    verifiedIncomeBand: '₹35,000 – ₹55,000 / mo',
    syntheticIdRef: 'SYN-KYC-ROHAN-003',
    issuanceDate: '2026-12-16T10:15:00.000Z',
  });

  const borrowers: BorrowerProfile[] = [
    {
      id: 'borrower-alice',
      name: 'Alice Sharma',
      did: aliceDid,
      riskProfileLabel: 'Low Risk Profile',
      defaultMonthlyIncome: 155000,
      defaultExistingDebt: 140000,
      defaultRepaymentScore: 95,
      vc: aliceVc,
      createdAt: t0,
    },
    {
      id: 'borrower-rohan',
      name: 'Rohan Verma',
      did: rohanDid,
      riskProfileLabel: 'High Risk Profile',
      defaultMonthlyIncome: 42000,
      defaultExistingDebt: 490000,
      defaultRepaymentScore: 42,
      vc: rohanVc,
      createdAt: '2026-12-16T10:15:00.000Z',
    },
    {
      id: 'borrower-priya',
      name: 'Priya Deshmukh',
      did: priyaDid,
      riskProfileLabel: 'Medium Risk Profile',
      defaultMonthlyIncome: 88000,
      defaultExistingDebt: 340000,
      defaultRepaymentScore: 71,
      vc: priyaVc,
      createdAt: '2026-12-16T08:30:00.000Z',
    },
  ];

  const ipfsStore: Record<string, IPFSRecord> = {};

  const docAlice = await createSyntheticIpfsDocument({
    fileName: 'alice_sharma_solar_equipment_attestation.svg',
    borrowerName: 'Alice Sharma',
    borrowerDid: aliceDid,
    docTitle: 'Commercial Solar Microgrid Invoice & Income Proof',
    monthlyIncome: 155000,
    existingDebt: 140000,
    purpose: 'Solar Microgrid & Workshop Equipment',
  });
  ipfsStore[docAlice.cid] = docAlice;

  const docPriya = await createSyntheticIpfsDocument({
    fileName: 'priya_deshmukh_working_capital_statement.svg',
    borrowerName: 'Priya Deshmukh',
    borrowerDid: priyaDid,
    docTitle: 'Retail Inventory Cashflow & Bank Statement Summary',
    monthlyIncome: 88000,
    existingDebt: 340000,
    purpose: 'Retail Inventory Working Capital',
  });
  ipfsStore[docPriya.cid] = docPriya;

  const docRohan = await createSyntheticIpfsDocument({
    fileName: 'rohan_verma_debt_consolidation_declaration.svg',
    borrowerName: 'Rohan Verma',
    borrowerDid: rohanDid,
    docTitle: 'Personal Liability & Income Declaration',
    monthlyIncome: 42000,
    existingDebt: 490000,
    purpose: 'Unsecured Debt Consolidation Bridge',
  });
  ipfsStore[docRohan.cid] = docRohan;

  // Build real SHA-256 chain from Genesis
  const chain: BlockchainBlock[] = [];
  chain.push(
    await mineNextBlock(chain, {
      eventType: 'GENESIS',
      actorDid: INSTITUTION_DIDS.admin,
      timestamp: '2026-12-15T08:55:00.000Z',
      payload: {
        network: 'LoanSphere-Local-Chain',
        consensus: 'WebCrypto-SHA256-PoW',
        mlModelVersion: `LogReg-GD-${model.metrics.epochs}e`,
      },
    })
  );

  for (const b of borrowers) {
    chain.push(
      await mineNextBlock(chain, {
        eventType: 'DID_CREATED',
        actorDid: b.did,
        timestamp: b.createdAt,
        payload: {
          name: b.name,
          vcId: b.vc.id,
          signatureDigest: b.vc.proof.signatureDigest,
        },
      })
    );
  }

  // --- LOAN 1: Alice Sharma (Low Risk, Approved -> Disbursed -> Active with 1 EMI repaid) ---
  const mlAlice = model.evaluate({
    monthlyIncome: 155000,
    existingDebt: 140000,
    repaymentHistoryScore: 95,
    requestedAmount: 360000,
    tenureMonths: 24,
  });
  const rateAlice = config.interestRates[mlAlice.riskTier];
  const emiAlice = calculateMonthlyEmi(360000, rateAlice, 24);
  const loan1Id = 'LN-2026-1001';
  let loan1: LoanApplication = {
    id: loan1Id,
    borrowerId: 'borrower-alice',
    borrowerName: 'Alice Sharma',
    borrowerDid: aliceDid,
    monthlyIncome: 155000,
    existingDebt: 140000,
    repaymentHistoryScore: 95,
    requestedAmount: 360000,
    tenureMonths: 24,
    purpose: 'Solar Microgrid & Workshop Equipment',
    documentCid: docAlice.cid,
    documentName: docAlice.fileName,
    createdAt: '2026-12-16T11:00:00.000Z',
    status: 'PENDING',
    interestRate: rateAlice,
    emiAmount: emiAlice.emi,
    totalRepayable: emiAlice.totalRepayable,
    amountDisbursed: 0,
    amountRepaid: 0,
    remainingBalance: emiAlice.totalRepayable,
    emisPaid: 0,
    mlAssessment: mlAlice,
    contractAddress: await generateContractAddress(loan1Id),
    txHistory: [],
  };

  const bSubmit1 = await mineNextBlock(chain, {
    eventType: 'LOAN_SUBMITTED',
    actorDid: aliceDid,
    loanId: loan1Id,
    ipfsCid: docAlice.cid,
    timestamp: '2026-12-16T11:00:00.000Z',
    payload: {
      requestedAmount: 360000,
      tenureMonths: 24,
      purpose: loan1.purpose,
      documentCid: docAlice.cid,
    },
  });
  chain.push(bSubmit1);

  const bScore1 = await mineNextBlock(chain, {
    eventType: 'AI_SCORED',
    actorDid: INSTITUTION_DIDS.admin,
    loanId: loan1Id,
    timestamp: '2026-12-16T11:00:05.000Z',
    payload: {
      creditScore: mlAlice.creditScore,
      riskTier: mlAlice.riskTier,
      defaultProbability: Number(mlAlice.defaultProbability.toFixed(4)),
    },
  });
  chain.push(bScore1);

  const bApprove1 = await mineNextBlock(chain, {
    eventType: 'LENDER_APPROVED',
    actorDid: INSTITUTION_DIDS.lender,
    loanId: loan1Id,
    timestamp: '2026-12-16T14:20:00.000Z',
    payload: {
      interestRate: rateAlice,
      reason: 'Strong repayment score (95/100) and low debt-to-income ratio verified via IPFS attestation.',
    },
  });
  chain.push(bApprove1);
  loan1 = LoanAgreementContract.approveLoan(
    loan1,
    'lender',
    INSTITUTION_DIDS.lender,
    'Strong repayment score (95/100) and low debt-to-income ratio verified via IPFS attestation.',
    bApprove1.txHash
  ).updatedLoan;

  const bDisburse1 = await mineNextBlock(chain, {
    eventType: 'FUNDS_DISBURSED',
    actorDid: INSTITUTION_DIDS.lender,
    loanId: loan1Id,
    timestamp: '2026-12-16T15:00:00.000Z',
    payload: {
      amountDisbursed: 360000,
      contractAddress: loan1.contractAddress,
    },
  });
  chain.push(bDisburse1);
  loan1 = LoanAgreementContract.disburseFunds(
    loan1,
    'lender',
    INSTITUTION_DIDS.lender,
    bDisburse1.txHash
  ).updatedLoan;

  const bRepay1 = await mineNextBlock(chain, {
    eventType: 'EMI_REPAID',
    actorDid: aliceDid,
    loanId: loan1Id,
    timestamp: '2026-12-17T09:30:00.000Z',
    payload: {
      emiNumber: 1,
      amountPaid: loan1.emiAmount,
      remainingBalance: loan1.remainingBalance - loan1.emiAmount,
    },
  });
  chain.push(bRepay1);
  loan1 = LoanAgreementContract.repayEMI(
    loan1,
    'borrower',
    aliceDid,
    loan1.emiAmount,
    bRepay1.txHash
  ).updatedLoan;

  // --- LOAN 2: Priya Deshmukh (Medium Risk, Pending Underwriting Review) ---
  const mlPriya = model.evaluate({
    monthlyIncome: 88000,
    existingDebt: 340000,
    repaymentHistoryScore: 71,
    requestedAmount: 450000,
    tenureMonths: 36,
  });
  const ratePriya = config.interestRates[mlPriya.riskTier];
  const emiPriya = calculateMonthlyEmi(450000, ratePriya, 36);
  const loan2Id = 'LN-2026-1002';
  const loan2: LoanApplication = {
    id: loan2Id,
    borrowerId: 'borrower-priya',
    borrowerName: 'Priya Deshmukh',
    borrowerDid: priyaDid,
    monthlyIncome: 88000,
    existingDebt: 340000,
    repaymentHistoryScore: 71,
    requestedAmount: 450000,
    tenureMonths: 36,
    purpose: 'Retail Inventory Working Capital',
    documentCid: docPriya.cid,
    documentName: docPriya.fileName,
    createdAt: '2026-12-17T11:45:00.000Z',
    status: 'PENDING',
    interestRate: ratePriya,
    emiAmount: emiPriya.emi,
    totalRepayable: emiPriya.totalRepayable,
    amountDisbursed: 0,
    amountRepaid: 0,
    remainingBalance: emiPriya.totalRepayable,
    emisPaid: 0,
    mlAssessment: mlPriya,
    contractAddress: await generateContractAddress(loan2Id),
    txHistory: [],
  };

  chain.push(
    await mineNextBlock(chain, {
      eventType: 'LOAN_SUBMITTED',
      actorDid: priyaDid,
      loanId: loan2Id,
      ipfsCid: docPriya.cid,
      timestamp: '2026-12-17T11:45:00.000Z',
      payload: {
        requestedAmount: 450000,
        tenureMonths: 36,
        purpose: loan2.purpose,
        documentCid: docPriya.cid,
      },
    })
  );
  chain.push(
    await mineNextBlock(chain, {
      eventType: 'AI_SCORED',
      actorDid: INSTITUTION_DIDS.admin,
      loanId: loan2Id,
      timestamp: '2026-12-17T11:45:04.000Z',
      payload: {
        creditScore: mlPriya.creditScore,
        riskTier: mlPriya.riskTier,
        defaultProbability: Number(mlPriya.defaultProbability.toFixed(4)),
      },
    })
  );

  // --- LOAN 3: Rohan Verma (High Risk, Rejected by Lender) ---
  const mlRohan = model.evaluate({
    monthlyIncome: 42000,
    existingDebt: 490000,
    repaymentHistoryScore: 42,
    requestedAmount: 650000,
    tenureMonths: 48,
  });
  const rateRohan = config.interestRates[mlRohan.riskTier];
  const emiRohan = calculateMonthlyEmi(650000, rateRohan, 48);
  const loan3Id = 'LN-2026-1003';
  let loan3: LoanApplication = {
    id: loan3Id,
    borrowerId: 'borrower-rohan',
    borrowerName: 'Rohan Verma',
    borrowerDid: rohanDid,
    monthlyIncome: 42000,
    existingDebt: 490000,
    repaymentHistoryScore: 42,
    requestedAmount: 650000,
    tenureMonths: 48,
    purpose: 'Unsecured Debt Consolidation Bridge',
    documentCid: docRohan.cid,
    documentName: docRohan.fileName,
    createdAt: '2026-12-17T16:10:00.000Z',
    status: 'PENDING',
    interestRate: rateRohan,
    emiAmount: emiRohan.emi,
    totalRepayable: emiRohan.totalRepayable,
    amountDisbursed: 0,
    amountRepaid: 0,
    remainingBalance: emiRohan.totalRepayable,
    emisPaid: 0,
    mlAssessment: mlRohan,
    contractAddress: await generateContractAddress(loan3Id),
    txHistory: [],
  };

  chain.push(
    await mineNextBlock(chain, {
      eventType: 'LOAN_SUBMITTED',
      actorDid: rohanDid,
      loanId: loan3Id,
      ipfsCid: docRohan.cid,
      timestamp: '2026-12-17T16:10:00.000Z',
      payload: {
        requestedAmount: 650000,
        tenureMonths: 48,
        purpose: loan3.purpose,
        documentCid: docRohan.cid,
      },
    })
  );
  chain.push(
    await mineNextBlock(chain, {
      eventType: 'AI_SCORED',
      actorDid: INSTITUTION_DIDS.admin,
      loanId: loan3Id,
      timestamp: '2026-12-17T16:10:03.000Z',
      payload: {
        creditScore: mlRohan.creditScore,
        riskTier: mlRohan.riskTier,
        defaultProbability: Number(mlRohan.defaultProbability.toFixed(4)),
      },
    })
  );

  const bReject3 = await mineNextBlock(chain, {
    eventType: 'LENDER_REJECTED',
    actorDid: INSTITUTION_DIDS.lender,
    loanId: loan3Id,
    timestamp: '2026-12-17T17:30:00.000Z',
    payload: {
      reason:
        'Excessive existing debt-to-income ratio (97.2%) and low repayment history score (42/100) exceed underwriting risk appetite.',
    },
  });
  chain.push(bReject3);
  loan3 = LoanAgreementContract.rejectLoan(
    loan3,
    'lender',
    INSTITUTION_DIDS.lender,
    'Excessive existing debt-to-income ratio (97.2%) and low repayment history score (42/100) exceed underwriting risk appetite.',
    bReject3.txHash
  ).updatedLoan;

  return {
    borrowers,
    loans: [loan2, loan1, loan3],
    chain,
    ipfsStore,
    config,
  };
}

export function loadPersistedState(): PersistedPlatformState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedPlatformState;
    if (
      !Array.isArray(parsed.borrowers) ||
      !Array.isArray(parsed.loans) ||
      !Array.isArray(parsed.chain) ||
      !parsed.ipfsStore ||
      !parsed.config
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedState(state: PersistedPlatformState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota overflow in extreme edge cases
  }
}
