export type Role = 'borrower' | 'lender' | 'sandbox' | 'auditor' | 'admin';

export type RiskTier = 'Low' | 'Medium' | 'High';

export type LoanStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'DISBURSED'
  | 'ACTIVE'
  | 'COMPLETED';

export type BlockchainEventType =
  | 'GENESIS'
  | 'DID_CREATED'
  | 'LOAN_SUBMITTED'
  | 'AI_SCORED'
  | 'LENDER_APPROVED'
  | 'LENDER_REJECTED'
  | 'FUNDS_DISBURSED'
  | 'EMI_REPAID'
  | 'LOAN_COMPLETED'
  | 'PARAM_UPDATED';

export interface VerifiableCredential {
  id: string;
  type: string[];
  issuer: string;
  issuanceDate: string;
  credentialSubject: {
    id: string;
    fullName: string;
    kycLevel: string;
    verifiedIncomeBand: string;
    jurisdiction: string;
    syntheticIdRef: string;
  };
  proof: {
    type: string;
    created: string;
    verificationMethod: string;
    signatureDigest: string;
  };
}

export interface BorrowerProfile {
  id: string;
  name: string;
  did: string;
  riskProfileLabel: string;
  defaultMonthlyIncome: number;
  defaultExistingDebt: number;
  defaultRepaymentScore: number;
  vc: VerifiableCredential;
  createdAt: string;
}

export interface MLFeatureContribution {
  featureKey: string;
  label: string;
  rawValueFormatted: string;
  normalizedValue: number;
  weight: number;
  /** Positive = improves safety / reduces default risk; Negative = increases default risk */
  safetyImpact: number;
}

export interface MLRiskAssessment {
  defaultProbability: number;
  creditScore: number;
  riskTier: RiskTier;
  logitZ: number;
  interceptBias: number;
  contributions: MLFeatureContribution[];
  modelVersion: string;
  evaluatedAt: string;
}

export interface ContractTransactionLog {
  id: string;
  timestamp: string;
  method: string;
  callerRole: Role;
  callerDid: string;
  status: 'SUCCESS' | 'REVERT';
  txHash?: string;
  gasUsed: number;
  message: string;
  previousState: LoanStatus;
  nextState: LoanStatus;
}

export interface LoanApplication {
  id: string;
  borrowerId: string;
  borrowerName: string;
  borrowerDid: string;
  monthlyIncome: number;
  existingDebt: number;
  repaymentHistoryScore: number;
  requestedAmount: number;
  tenureMonths: number;
  purpose: string;
  documentCid: string;
  documentName: string;
  createdAt: string;
  status: LoanStatus;
  interestRate: number;
  emiAmount: number;
  totalRepayable: number;
  amountDisbursed: number;
  amountRepaid: number;
  remainingBalance: number;
  emisPaid: number;
  lenderDecisionReason?: string;
  lenderDid?: string;
  mlAssessment: MLRiskAssessment;
  contractAddress: string;
  txHistory: ContractTransactionLog[];
}

export interface BlockchainBlock {
  blockIndex: number;
  timestamp: string;
  eventType: BlockchainEventType;
  actorDid: string;
  loanId?: string;
  ipfsCid?: string;
  payload: Record<string, unknown>;
  previousHash: string;
  dataHash: string;
  txHash: string;
  nonce: number;
}

export interface BlockVerificationDetail {
  blockIndex: number;
  storedDataHash: string;
  expectedDataHash: string;
  storedTxHash: string;
  expectedTxHash: string;
  previousHashValid: boolean;
  dataHashValid: boolean;
  txHashValid: boolean;
  stateAnchorValid: boolean;
  failureReasons: string[];
}

export interface ChainVerificationResult {
  isValid: boolean;
  checkedAt: string;
  checkedBlocks: number;
  compromisedBlockIndices: number[];
  details: BlockVerificationDetail[];
  summary: string;
}

export interface PlatformConfig {
  interestRates: Record<RiskTier, number>;
  maxLoanToIncomeMultiplier: number;
  minAutoScoreThreshold: number;
}

export interface IPFSRecord {
  cid: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  textPreview?: string;
  sha256Hex: string;
  uploadedAt: string;
}

export interface MLTrainingMetrics {
  datasetSize: number;
  trainSize: number;
  testSize: number;
  epochs: number;
  learningRate: number;
  trainAccuracy: number;
  testAccuracy: number;
  finalLogLoss: number;
  lossHistory: number[];
  bias: number;
  weights: {
    key: string;
    label: string;
    weight: number;
    mean: number;
    std: number;
  }[];
  trainedAt: string;
}
