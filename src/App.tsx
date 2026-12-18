import {
  FileCode2,
  RotateCcw,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminView } from './components/AdminView';
import { AuditorView } from './components/AuditorView';
import { BorrowerView } from './components/BorrowerView';
import { IpfsPreviewModal } from './components/IpfsPreviewModal';
import { LenderView } from './components/LenderView';
import { RegisterBorrowerModal } from './components/RegisterBorrowerModal';
import { SandboxView } from './components/SandboxView';
import { SolidityModal } from './components/SolidityModal';
import {
  generateContractAddress,
  generateDidFromSeed,
  mineNextBlock,
  verifyBlockchainIntegrity,
} from './engine/blockchain';
import { createSyntheticIpfsDocument } from './engine/ipfs';
import { LogisticRegressionCreditModel } from './engine/mlModel';
import {
  buildSeedPlatformState,
  createSignedVerifiableCredential,
  INSTITUTION_DIDS,
  loadPersistedState,
  type PersistedPlatformState,
  savePersistedState,
  STORAGE_KEY,
} from './engine/seedData';
import {
  calculateMonthlyEmi,
  LoanAgreementContract,
} from './engine/smartContract';
import type {
  BlockchainBlock,
  BorrowerProfile,
  ChainVerificationResult,
  ContractTransactionLog,
  IPFSRecord,
  LoanApplication,
  PlatformConfig,
  Role,
} from './types/finchain';

const ROLE_TABS: { id: Role; label: string }[] = [
  { id: 'borrower', label: 'Borrower' },
  { id: 'lender', label: 'Lender' },
  { id: 'sandbox', label: 'Contract Sandbox' },
  { id: 'auditor', label: 'Auditor' },
  { id: 'admin', label: 'Platform Admin' },
];

export default function App() {
  const [mlModel, setMlModel] = useState<LogisticRegressionCreditModel>(() =>
    LogisticRegressionCreditModel.trainFromSyntheticData()
  );
  const [platformState, setPlatformState] =
    useState<PersistedPlatformState | null>(null);
  const [activeRole, setActiveRole] = useState<Role>('borrower');
  const [activeBorrowerId, setActiveBorrowerId] =
    useState<string>('borrower-alice');
  const [previewCid, setPreviewCid] = useState<string | null>(null);
  const [solidityOpen, setSolidityOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [tamperedActive, setTamperedActive] = useState(false);
  const [verificationResult, setVerificationResult] =
    useState<ChainVerificationResult | null>(null);
  const [resetting, setResetting] = useState(false);

  const initializePlatform = useCallback(
    async (forceReset = false) => {
      if (!forceReset) {
        const cached = loadPersistedState();
        if (cached) {
          setPlatformState(cached);
          setActiveBorrowerId(cached.borrowers[0]?.id ?? 'borrower-alice');
          return;
        }
      }
      const seeded = await buildSeedPlatformState(mlModel);
      savePersistedState(seeded);
      setPlatformState(seeded);
      setActiveBorrowerId(seeded.borrowers[0]?.id ?? 'borrower-alice');
      setTamperedActive(false);
      setVerificationResult(null);
    },
    [mlModel]
  );

  useEffect(() => {
    void initializePlatform(false);
  }, [initializePlatform]);

  const commitState = (next: PersistedPlatformState) => {
    setPlatformState(next);
    savePersistedState(next);
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      const freshModel = LogisticRegressionCreditModel.trainFromSyntheticData();
      setMlModel(freshModel);
      const seeded = await buildSeedPlatformState(freshModel);
      savePersistedState(seeded);
      setPlatformState(seeded);
      setActiveBorrowerId(seeded.borrowers[0]?.id ?? 'borrower-alice');
      setTamperedActive(false);
      setVerificationResult(null);
    } finally {
      setResetting(false);
    }
  };

  const handleRegisterBorrower = async (input: {
    name: string;
    monthlyIncome: number;
    existingDebt: number;
    repaymentScore: number;
  }) => {
    if (!platformState) return;
    const id = `borrower-${Date.now()}`;
    const did = await generateDidFromSeed(`${input.name}-${Date.now()}`);
    const incomeLow = Math.max(10000, Math.round(input.monthlyIncome * 0.85));
    const incomeHigh = Math.round(input.monthlyIncome * 1.15);
    const vc = await createSignedVerifiableCredential({
      did,
      fullName: input.name,
      kycLevel: 'Tier-1 Verified (Synthetic)',
      verifiedIncomeBand: `₹${incomeLow.toLocaleString('en-IN')} – ₹${incomeHigh.toLocaleString('en-IN')} / mo`,
      syntheticIdRef: `SYN-KYC-${Date.now().toString().slice(-4)}`,
    });

    const newBorrower: BorrowerProfile = {
      id,
      name: input.name,
      did,
      riskProfileLabel:
        input.repaymentScore >= 75
          ? 'Low Risk Profile'
          : input.repaymentScore >= 55
            ? 'Medium Risk Profile'
            : 'High Risk Profile',
      defaultMonthlyIncome: input.monthlyIncome,
      defaultExistingDebt: input.existingDebt,
      defaultRepaymentScore: input.repaymentScore,
      vc,
      createdAt: new Date().toISOString(),
    };

    const block = await mineNextBlock(platformState.chain, {
      eventType: 'DID_CREATED',
      actorDid: did,
      payload: {
        name: input.name,
        vcId: vc.id,
        signatureDigest: vc.proof.signatureDigest,
      },
    });

    commitState({
      ...platformState,
      borrowers: [...platformState.borrowers, newBorrower],
      chain: [...platformState.chain, block],
    });
    setActiveBorrowerId(id);
    setActiveRole('borrower');
  };

  const handleSubmitLoan = async (input: {
    borrower: BorrowerProfile;
    monthlyIncome: number;
    existingDebt: number;
    repaymentHistoryScore: number;
    requestedAmount: number;
    tenureMonths: number;
    purpose: string;
    uploadedIpfsRecord: IPFSRecord | null;
  }) => {
    if (!platformState) return;
    const loanId = `LN-2026-${1001 + platformState.loans.length}`;
    const docRecord =
      input.uploadedIpfsRecord ??
      (await createSyntheticIpfsDocument({
        fileName: `${input.borrower.name.toLowerCase().replace(/\s+/g, '_')}_${loanId.toLowerCase()}.svg`,
        borrowerName: input.borrower.name,
        borrowerDid: input.borrower.did,
        docTitle: `${input.purpose} — Verification Attestation`,
        monthlyIncome: input.monthlyIncome,
        existingDebt: input.existingDebt,
        purpose: input.purpose,
      }));

    const mlAssessment = mlModel.evaluate({
      monthlyIncome: input.monthlyIncome,
      existingDebt: input.existingDebt,
      repaymentHistoryScore: input.repaymentHistoryScore,
      requestedAmount: input.requestedAmount,
      tenureMonths: input.tenureMonths,
    });

    const interestRate =
      platformState.config.interestRates[mlAssessment.riskTier];
    const { emi, totalRepayable } = calculateMonthlyEmi(
      input.requestedAmount,
      interestRate,
      input.tenureMonths
    );
    const contractAddress = await generateContractAddress(loanId);

    const newLoan: LoanApplication = {
      id: loanId,
      borrowerId: input.borrower.id,
      borrowerName: input.borrower.name,
      borrowerDid: input.borrower.did,
      monthlyIncome: input.monthlyIncome,
      existingDebt: input.existingDebt,
      repaymentHistoryScore: input.repaymentHistoryScore,
      requestedAmount: input.requestedAmount,
      tenureMonths: input.tenureMonths,
      purpose: input.purpose,
      documentCid: docRecord.cid,
      documentName: docRecord.fileName,
      createdAt: new Date().toISOString(),
      status: 'PENDING',
      interestRate,
      emiAmount: emi,
      totalRepayable,
      amountDisbursed: 0,
      amountRepaid: 0,
      remainingBalance: totalRepayable,
      emisPaid: 0,
      mlAssessment,
      contractAddress,
      txHistory: [],
    };

    const nextChain: BlockchainBlock[] = [...platformState.chain];
    nextChain.push(
      await mineNextBlock(nextChain, {
        eventType: 'LOAN_SUBMITTED',
        actorDid: input.borrower.did,
        loanId,
        ipfsCid: docRecord.cid,
        payload: {
          requestedAmount: input.requestedAmount,
          tenureMonths: input.tenureMonths,
          purpose: input.purpose,
          documentCid: docRecord.cid,
        },
      })
    );
    nextChain.push(
      await mineNextBlock(nextChain, {
        eventType: 'AI_SCORED',
        actorDid: INSTITUTION_DIDS.admin,
        loanId,
        payload: {
          creditScore: mlAssessment.creditScore,
          riskTier: mlAssessment.riskTier,
          defaultProbability: Number(
            mlAssessment.defaultProbability.toFixed(4)
          ),
        },
      })
    );

    commitState({
      ...platformState,
      loans: [newLoan, ...platformState.loans],
      chain: nextChain,
      ipfsStore: {
        ...platformState.ipfsStore,
        [docRecord.cid]: docRecord,
      },
    });
    setVerificationResult(null);
  };

  const handleApproveLoan = async (
    loanId: string,
    reason: string
  ): Promise<ContractTransactionLog> => {
    if (!platformState) throw new Error('Platform not initialized');
    const loan = platformState.loans.find((l) => l.id === loanId);
    if (!loan) throw new Error('Loan not found');

    // Run deterministic validation first by testing state machine before mining
    LoanAgreementContract.approveLoan(
      loan,
      'lender',
      INSTITUTION_DIDS.lender,
      reason,
      'pending-tx'
    );

    const block = await mineNextBlock(platformState.chain, {
      eventType: 'LENDER_APPROVED',
      actorDid: INSTITUTION_DIDS.lender,
      loanId,
      payload: {
        interestRate: loan.interestRate,
        reason,
      },
    });

    const { updatedLoan, log } = LoanAgreementContract.approveLoan(
      loan,
      'lender',
      INSTITUTION_DIDS.lender,
      reason,
      block.txHash
    );

    commitState({
      ...platformState,
      loans: platformState.loans.map((l) =>
        l.id === loanId ? updatedLoan : l
      ),
      chain: [...platformState.chain, block],
    });
    setVerificationResult(null);
    return log;
  };

  const handleRejectLoan = async (loanId: string, reason: string) => {
    if (!platformState) return;
    const loan = platformState.loans.find((l) => l.id === loanId);
    if (!loan) return;

    LoanAgreementContract.rejectLoan(
      loan,
      'lender',
      INSTITUTION_DIDS.lender,
      reason,
      'pending-tx'
    );

    const block = await mineNextBlock(platformState.chain, {
      eventType: 'LENDER_REJECTED',
      actorDid: INSTITUTION_DIDS.lender,
      loanId,
      payload: { reason },
    });

    const { updatedLoan } = LoanAgreementContract.rejectLoan(
      loan,
      'lender',
      INSTITUTION_DIDS.lender,
      reason,
      block.txHash
    );

    commitState({
      ...platformState,
      loans: platformState.loans.map((l) =>
        l.id === loanId ? updatedLoan : l
      ),
      chain: [...platformState.chain, block],
    });
    setVerificationResult(null);
  };

  const handleDisburseFunds = async (
    loanId: string
  ): Promise<ContractTransactionLog> => {
    if (!platformState) throw new Error('Platform not initialized');
    const loan = platformState.loans.find((l) => l.id === loanId);
    if (!loan) throw new Error('Loan not found');

    LoanAgreementContract.disburseFunds(
      loan,
      'lender',
      INSTITUTION_DIDS.lender,
      'pending-tx'
    );

    const block = await mineNextBlock(platformState.chain, {
      eventType: 'FUNDS_DISBURSED',
      actorDid: INSTITUTION_DIDS.lender,
      loanId,
      payload: {
        amountDisbursed: loan.requestedAmount,
        contractAddress: loan.contractAddress,
      },
    });

    const { updatedLoan, log } = LoanAgreementContract.disburseFunds(
      loan,
      'lender',
      INSTITUTION_DIDS.lender,
      block.txHash
    );

    commitState({
      ...platformState,
      loans: platformState.loans.map((l) =>
        l.id === loanId ? updatedLoan : l
      ),
      chain: [...platformState.chain, block],
    });
    setVerificationResult(null);
    return log;
  };

  const handleRepayEmi = async (
    loanId: string,
    amount: number
  ): Promise<ContractTransactionLog> => {
    if (!platformState) throw new Error('Platform not initialized');
    const loan = platformState.loans.find((l) => l.id === loanId);
    if (!loan) throw new Error('Loan not found');

    LoanAgreementContract.repayEMI(
      loan,
      'borrower',
      loan.borrowerDid,
      amount,
      'pending-tx'
    );

    const nextChain: BlockchainBlock[] = [...platformState.chain];
    const repayBlock = await mineNextBlock(nextChain, {
      eventType: 'EMI_REPAID',
      actorDid: loan.borrowerDid,
      loanId,
      payload: {
        emiNumber: loan.emisPaid + 1,
        amountPaid: amount,
        remainingBalance: Math.max(0, loan.remainingBalance - amount),
      },
    });
    nextChain.push(repayBlock);

    const { updatedLoan, log } = LoanAgreementContract.repayEMI(
      loan,
      'borrower',
      loan.borrowerDid,
      amount,
      repayBlock.txHash
    );

    if (updatedLoan.status === 'COMPLETED') {
      nextChain.push(
        await mineNextBlock(nextChain, {
          eventType: 'LOAN_COMPLETED',
          actorDid: loan.borrowerDid,
          loanId,
          payload: {
            totalRepaid: updatedLoan.amountRepaid,
            emisPaid: updatedLoan.emisPaid,
          },
        })
      );
    }

    commitState({
      ...platformState,
      loans: platformState.loans.map((l) =>
        l.id === loanId ? updatedLoan : l
      ),
      chain: nextChain,
    });
    setVerificationResult(null);
    return log;
  };

  const handleSimulateTamper = () => {
    if (!platformState) return;
    // Pick the first LOAN_SUBMITTED block and silently alter its requestedAmount without re-mining SHA-256
    const targetBlockIdx = platformState.chain.findIndex(
      (b) => b.eventType === 'LOAN_SUBMITTED'
    );
    if (targetBlockIdx === -1) return;

    const targetBlock = platformState.chain[targetBlockIdx];
    const originalAmt = Number(targetBlock.payload.requestedAmount ?? 360000);
    const tamperedAmt = originalAmt + 500000;

    const tamperedChain = platformState.chain.map((blk, idx) =>
      idx === targetBlockIdx
        ? {
            ...blk,
            payload: {
              ...blk.payload,
              requestedAmount: tamperedAmt,
            },
          }
        : blk
    );

    const tamperedLoans = platformState.loans.map((loan) =>
      loan.id === targetBlock.loanId
        ? { ...loan, requestedAmount: tamperedAmt }
        : loan
    );

    commitState({
      ...platformState,
      chain: tamperedChain,
      loans: tamperedLoans,
    });
    setTamperedActive(true);
    setVerificationResult(null);
  };

  const handleRunVerification = async () => {
    if (!platformState) return;
    const result = await verifyBlockchainIntegrity(
      platformState.chain,
      platformState.loans
    );
    setVerificationResult(result);
  };

  const handleSaveConfig = async (nextConfig: PlatformConfig) => {
    if (!platformState) return;
    const block = await mineNextBlock(platformState.chain, {
      eventType: 'PARAM_UPDATED',
      actorDid: INSTITUTION_DIDS.admin,
      payload: {
        interestRates: nextConfig.interestRates,
        maxLoanToIncomeMultiplier: nextConfig.maxLoanToIncomeMultiplier,
        minAutoScoreThreshold: nextConfig.minAutoScoreThreshold,
      },
    });
    commitState({
      ...platformState,
      config: nextConfig,
      chain: [...platformState.chain, block],
    });
  };

  const handleRetrainModel = (epochs: number, learningRate: number) => {
    const nextModel = LogisticRegressionCreditModel.trainFromSyntheticData({
      epochs,
      learningRate,
    });
    setMlModel(nextModel);
  };

  if (!platformState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Initializing SHA-256 ledger and training Gradient Descent credit model…
      </div>
    );
  }

  const activeBorrower =
    platformState.borrowers.find((b) => b.id === activeBorrowerId) ??
    platformState.borrowers[0];

  const previewIpfsRecord = previewCid
    ? platformState.ipfsStore[previewCid] ?? null
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Brand Title (single line wordmark) */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveRole('borrower');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            LoanSphere
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Platform roles"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {ROLE_TABS.map((tab) => {
              const active = activeRole === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveRole(tab.id)}
                  className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b-2 ${
                    active
                      ? 'border-indigo-600 text-indigo-700'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setSolidityOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              View Solidity
            </button>
          </div>
        </div>

        {/* Mobile Role Switcher Row */}
        <div className="flex overflow-x-auto border-t border-slate-100 px-4 py-2 gap-4 md:hidden">
          {ROLE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveRole(tab.id)}
              className={`whitespace-nowrap shrink-0 text-xs font-medium ${
                activeRole === tab.id ? 'text-indigo-700' : 'text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Workspace Persona & Demo Toolbar */}
      <div className="border-b border-slate-200 bg-slate-100/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 mr-1">
              1-Click Persona:
            </span>
            {platformState.borrowers.map((b) => {
              const isSelected =
                activeRole === 'borrower' && activeBorrower.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setActiveBorrowerId(b.id);
                    setActiveRole('borrower');
                  }}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {b.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveRole('lender')}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                activeRole === 'lender'
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Apex FinTrust Bank
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="hidden sm:inline text-xs text-slate-500 font-mono">
              {platformState.chain.length} Blocks · ML Val Acc{' '}
              {(mlModel.metrics.testAccuracy * 100).toFixed(1)}%
            </span>
            <button
              type="button"
              onClick={() => setRegisterOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5 text-indigo-600" />
              Register User
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-600" />
              {resetting ? 'Resetting…' : 'Reset Demo Data'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activeRole === 'borrower' && activeBorrower && (
          <BorrowerView
            borrower={activeBorrower}
            loans={platformState.loans}
            config={platformState.config}
            onSubmitLoan={handleSubmitLoan}
            onRepayEmi={async (loanId, amount) => {
              await handleRepayEmi(loanId, amount);
            }}
            onPreviewCid={(cid) => setPreviewCid(cid)}
          />
        )}

        {activeRole === 'lender' && (
          <LenderView
            loans={platformState.loans}
            onApprove={async (loanId, reason) => {
              await handleApproveLoan(loanId, reason);
            }}
            onReject={handleRejectLoan}
            onDisburse={async (loanId) => {
              await handleDisburseFunds(loanId);
            }}
            onPreviewCid={(cid) => setPreviewCid(cid)}
          />
        )}

        {activeRole === 'sandbox' && (
          <SandboxView
            loans={platformState.loans}
            onValidApprove={handleApproveLoan}
            onValidDisburse={handleDisburseFunds}
            onValidRepay={handleRepayEmi}
            onOpenSolidity={() => setSolidityOpen(true)}
          />
        )}

        {activeRole === 'auditor' && (
          <AuditorView
            chain={platformState.chain}
            verificationResult={verificationResult}
            tamperedActive={tamperedActive}
            onSimulateTamper={handleSimulateTamper}
            onRunVerification={handleRunVerification}
            onPreviewCid={(cid) => setPreviewCid(cid)}
          />
        )}

        {activeRole === 'admin' && (
          <AdminView
            config={platformState.config}
            mlMetrics={mlModel.metrics}
            onSaveConfig={handleSaveConfig}
            onRetrainModel={handleRetrainModel}
          />
        )}
      </main>

      {/* Persistent Footer Disclaimer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>
            LoanSphere — Smart Lending & Financial Trust Prototype
          </span>
          <span>
            Disclaimer: All identities, Verifiable Credentials, ML credit
            scores, smart contracts, and ledger blocks are 100% synthetic and
            simulated in-browser for hackathon demonstration.
          </span>
        </div>
      </footer>

      {/* Modals */}
      <IpfsPreviewModal
        record={previewIpfsRecord}
        onClose={() => setPreviewCid(null)}
      />
      <SolidityModal
        open={solidityOpen}
        onClose={() => setSolidityOpen(false)}
      />
      <RegisterBorrowerModal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        onRegister={handleRegisterBorrower}
      />
    </div>
  );
}
