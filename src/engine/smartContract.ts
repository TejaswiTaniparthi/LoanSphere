import type {
  ContractTransactionLog,
  LoanApplication,
  LoanStatus,
  Role,
} from '../types/finchain';

export class SmartContractRevertError extends Error {
  public readonly revertReason: string;
  public readonly requiredState: string;
  public readonly actualState: LoanStatus;
  public readonly method: string;
  public readonly gasUsed: number;

  constructor(params: {
    method: string;
    revertReason: string;
    requiredState: string;
    actualState: LoanStatus;
    gasUsed?: number;
  }) {
    super(`REVERT [${params.method}]: ${params.revertReason}`);
    this.name = 'SmartContractRevertError';
    this.method = params.method;
    this.revertReason = params.revertReason;
    this.requiredState = params.requiredState;
    this.actualState = params.actualState;
    this.gasUsed = params.gasUsed ?? 24180;
  }
}

export function calculateMonthlyEmi(
  principal: number,
  annualRatePercent: number,
  tenureMonths: number
): { emi: number; totalRepayable: number } {
  if (tenureMonths <= 0 || principal <= 0) {
    return { emi: 0, totalRepayable: 0 };
  }
  const monthlyRate = annualRatePercent / 12 / 100;
  if (monthlyRate === 0) {
    const emi = Math.round(principal / tenureMonths);
    return { emi, totalRepayable: emi * tenureMonths };
  }
  const factor = Math.pow(1 + monthlyRate, tenureMonths);
  const emi = Math.round(
    (principal * monthlyRate * factor) / (factor - 1)
  );
  return {
    emi,
    totalRepayable: emi * tenureMonths,
  };
}

/**
 * Deterministic Smart Contract State Machine modeling Solidity behavior:
 * PENDING -> APPROVED / REJECTED -> DISBURSED -> ACTIVE -> COMPLETED
 */
export class LoanAgreementContract {
  public static approveLoan(
    loan: LoanApplication,
    callerRole: Role,
    callerDid: string,
    reason: string,
    txHash: string
  ): { updatedLoan: LoanApplication; log: ContractTransactionLog } {
    if (callerRole !== 'lender') {
      throw new SmartContractRevertError({
        method: 'approveLoan',
        revertReason:
          'AccessControl: caller does not hold LENDER_ROLE permission',
        requiredState: 'PENDING (Lender)',
        actualState: loan.status,
      });
    }
    if (loan.status !== 'PENDING') {
      throw new SmartContractRevertError({
        method: 'approveLoan',
        revertReason: `InvalidStateTransition: loan is in ${loan.status} state, expected PENDING`,
        requiredState: 'PENDING',
        actualState: loan.status,
      });
    }
    if (!reason.trim()) {
      throw new SmartContractRevertError({
        method: 'approveLoan',
        revertReason:
          'UnderwritingGuard: mandatory underwriting rationale cannot be empty',
        requiredState: 'PENDING',
        actualState: loan.status,
      });
    }

    const log: ContractTransactionLog = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      method: 'approveLoan(uint256 loanId, string reason)',
      callerRole,
      callerDid,
      status: 'SUCCESS',
      txHash,
      gasUsed: 68420,
      message: `Approved by lender. Rationale: "${reason.trim()}"`,
      previousState: loan.status,
      nextState: 'APPROVED',
    };

    return {
      updatedLoan: {
        ...loan,
        status: 'APPROVED',
        lenderDecisionReason: reason.trim(),
        lenderDid: callerDid,
        txHistory: [...loan.txHistory, log],
      },
      log,
    };
  }

  public static rejectLoan(
    loan: LoanApplication,
    callerRole: Role,
    callerDid: string,
    reason: string,
    txHash: string
  ): { updatedLoan: LoanApplication; log: ContractTransactionLog } {
    if (callerRole !== 'lender') {
      throw new SmartContractRevertError({
        method: 'rejectLoan',
        revertReason:
          'AccessControl: caller does not hold LENDER_ROLE permission',
        requiredState: 'PENDING (Lender)',
        actualState: loan.status,
      });
    }
    if (loan.status !== 'PENDING') {
      throw new SmartContractRevertError({
        method: 'rejectLoan',
        revertReason: `InvalidStateTransition: loan is in ${loan.status} state, expected PENDING`,
        requiredState: 'PENDING',
        actualState: loan.status,
      });
    }
    if (!reason.trim()) {
      throw new SmartContractRevertError({
        method: 'rejectLoan',
        revertReason:
          'UnderwritingGuard: mandatory rejection reason must be logged on-chain',
        requiredState: 'PENDING',
        actualState: loan.status,
      });
    }

    const log: ContractTransactionLog = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      method: 'rejectLoan(uint256 loanId, string reason)',
      callerRole,
      callerDid,
      status: 'SUCCESS',
      txHash,
      gasUsed: 54210,
      message: `Rejected by lender. Rationale: "${reason.trim()}"`,
      previousState: loan.status,
      nextState: 'REJECTED',
    };

    return {
      updatedLoan: {
        ...loan,
        status: 'REJECTED',
        lenderDecisionReason: reason.trim(),
        lenderDid: callerDid,
        txHistory: [...loan.txHistory, log],
      },
      log,
    };
  }

  public static disburseFunds(
    loan: LoanApplication,
    callerRole: Role,
    callerDid: string,
    txHash: string
  ): { updatedLoan: LoanApplication; log: ContractTransactionLog } {
    if (callerRole !== 'lender') {
      throw new SmartContractRevertError({
        method: 'disburseFunds',
        revertReason:
          'AccessControl: only authorized LENDER_ROLE may release escrow principal',
        requiredState: 'APPROVED (Lender)',
        actualState: loan.status,
      });
    }
    if (
      loan.status === 'DISBURSED' ||
      loan.status === 'ACTIVE' ||
      loan.status === 'COMPLETED'
    ) {
      throw new SmartContractRevertError({
        method: 'disburseFunds',
        revertReason:
          'ReentrancyAndDoubleSpendGuard: principal already disbursed for this contract',
        requiredState: 'APPROVED',
        actualState: loan.status,
        gasUsed: 29450,
      });
    }
    if (loan.status !== 'APPROVED') {
      throw new SmartContractRevertError({
        method: 'disburseFunds',
        revertReason: `StateMachineGuard: cannot disburse while loan status is ${loan.status} (must be APPROVED)`,
        requiredState: 'APPROVED',
        actualState: loan.status,
        gasUsed: 26120,
      });
    }

    // Transitions APPROVED -> DISBURSED -> ACTIVE in deterministic settlement
    const log: ContractTransactionLog = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      method: 'disburseFunds(uint256 loanId)',
      callerRole,
      callerDid,
      status: 'SUCCESS',
      txHash,
      gasUsed: 91340,
      message: `Disbursed ₹${loan.requestedAmount.toLocaleString('en-IN')} to borrower DID ${loan.borrowerDid.slice(0, 16)}…; contract transitioned DISBURSED -> ACTIVE`,
      previousState: loan.status,
      nextState: 'ACTIVE',
    };

    return {
      updatedLoan: {
        ...loan,
        status: 'ACTIVE',
        amountDisbursed: loan.requestedAmount,
        remainingBalance: loan.totalRepayable,
        txHistory: [...loan.txHistory, log],
      },
      log,
    };
  }

  public static repayEMI(
    loan: LoanApplication,
    callerRole: Role,
    callerDid: string,
    amount: number,
    txHash: string
  ): { updatedLoan: LoanApplication; log: ContractTransactionLog } {
    if (callerRole !== 'borrower') {
      throw new SmartContractRevertError({
        method: 'repayEMI',
        revertReason:
          'UnauthorizedCaller: caller role is not BORROWER_ROLE',
        requiredState: 'ACTIVE (Borrower)',
        actualState: loan.status,
      });
    }
    if (callerDid !== loan.borrowerDid) {
      throw new SmartContractRevertError({
        method: 'repayEMI',
        revertReason: `IdentityMismatch: caller DID ${callerDid.slice(0, 16)}… does not match contract borrower ${loan.borrowerDid.slice(0, 16)}…`,
        requiredState: 'ACTIVE (Contract Borrower)',
        actualState: loan.status,
      });
    }
    if (loan.status !== 'DISBURSED' && loan.status !== 'ACTIVE') {
      throw new SmartContractRevertError({
        method: 'repayEMI',
        revertReason: `StateMachineGuard: cannot accept EMI while contract state is ${loan.status}`,
        requiredState: 'DISBURSED | ACTIVE',
        actualState: loan.status,
      });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new SmartContractRevertError({
        method: 'repayEMI',
        revertReason: 'ValueGuard: repayment amount must be strictly positive',
        requiredState: 'ACTIVE',
        actualState: loan.status,
      });
    }
    if (amount > loan.remainingBalance + 0.01) {
      throw new SmartContractRevertError({
        method: 'repayEMI',
        revertReason: `OverpaymentGuard: amount ₹${amount.toLocaleString('en-IN')} exceeds remaining balance ₹${loan.remainingBalance.toLocaleString('en-IN')}`,
        requiredState: 'ACTIVE',
        actualState: loan.status,
      });
    }

    const newAmountRepaid = Math.round((loan.amountRepaid + amount) * 100) / 100;
    const newRemaining = Math.max(
      0,
      Math.round((loan.remainingBalance - amount) * 100) / 100
    );
    const nextState: LoanStatus = newRemaining <= 0.01 ? 'COMPLETED' : 'ACTIVE';

    const log: ContractTransactionLog = {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      method: 'repayEMI(uint256 loanId, uint256 amount)',
      callerRole,
      callerDid,
      status: 'SUCCESS',
      txHash,
      gasUsed: 74880,
      message:
        nextState === 'COMPLETED'
          ? `Final installment of ₹${amount.toLocaleString('en-IN')} settled. Contract marked COMPLETED.`
          : `EMI payment of ₹${amount.toLocaleString('en-IN')} settled. Remaining balance: ₹${newRemaining.toLocaleString('en-IN')}.`,
      previousState: loan.status,
      nextState,
    };

    return {
      updatedLoan: {
        ...loan,
        status: nextState,
        amountRepaid: newAmountRepaid,
        remainingBalance: newRemaining,
        emisPaid: loan.emisPaid + 1,
        txHistory: [...loan.txHistory, log],
      },
      log,
    };
  }
}

export const SOLIDITY_SMART_CONTRACT_SOURCE = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title LoanSphereLoanAgreement
 * @notice Deterministic smart lending escrow & repayment state machine
 * @dev Enforces W3C DID borrower binding, IPFS CID anchoring, and strict state guards.
 */
contract LoanSphereLoanAgreement {
    enum LoanStatus {
        PENDING,
        APPROVED,
        REJECTED,
        DISBURSED,
        ACTIVE,
        COMPLETED
    }

    struct Loan {
        uint256 loanId;
        address borrower;
        string borrowerDid;
        string documentCid;
        uint256 principalAmount;
        uint256 interestRateBps;
        uint256 tenureMonths;
        uint256 totalRepayable;
        uint256 amountDisbursed;
        uint256 amountRepaid;
        uint16 aiCreditScore;
        LoanStatus status;
        string decisionReason;
    }

    address public immutable lender;
    uint256 public nextLoanId;
    mapping(uint256 => Loan) public loans;
    mapping(uint256 => bool) private disbursementLock;

    event LoanSubmitted(uint256 indexed loanId, address indexed borrower, string borrowerDid, string documentCid, uint256 principal);
    event LoanApproved(uint256 indexed loanId, uint256 interestRateBps, string reason);
    event LoanRejected(uint256 indexed loanId, string reason);
    event FundsDisbursed(uint256 indexed loanId, address indexed borrower, uint256 amount);
    event EmiRepaid(uint256 indexed loanId, address indexed borrower, uint256 amount, uint256 remainingBalance);
    event LoanCompleted(uint256 indexed loanId);

    error UnauthorizedRole(address caller, string requiredRole);
    error InvalidStateTransition(LoanStatus current, LoanStatus required);
    error DoubleDisbursementBlocked(uint256 loanId);
    error RepaymentExceedsBalance(uint256 sent, uint256 remaining);
    error EmptyReasonNotAllowed();

    modifier onlyLender() {
        if (msg.sender != lender) revert UnauthorizedRole(msg.sender, "LENDER_ROLE");
        _;
    }

    modifier onlyBorrower(uint256 loanId) {
        if (msg.sender != loans[loanId].borrower) revert UnauthorizedRole(msg.sender, "BORROWER_ROLE");
        _;
    }

    constructor(address _lender) {
        require(_lender != address(0), "Invalid lender address");
        lender = _lender;
    }

    function submitLoan(
        string calldata borrowerDid,
        string calldata documentCid,
        uint256 principalAmount,
        uint256 interestRateBps,
        uint256 tenureMonths,
        uint256 totalRepayable,
        uint16 aiCreditScore
    ) external returns (uint256 loanId) {
        require(principalAmount > 0 && tenureMonths > 0, "Invalid loan terms");
        loanId = ++nextLoanId;
        loans[loanId] = Loan({
            loanId: loanId,
            borrower: msg.sender,
            borrowerDid: borrowerDid,
            documentCid: documentCid,
            principalAmount: principalAmount,
            interestRateBps: interestRateBps,
            tenureMonths: tenureMonths,
            totalRepayable: totalRepayable,
            amountDisbursed: 0,
            amountRepaid: 0,
            aiCreditScore: aiCreditScore,
            status: LoanStatus.PENDING,
            decisionReason: ""
        });

        emit LoanSubmitted(loanId, msg.sender, borrowerDid, documentCid, principalAmount);
    }

    function approveLoan(uint256 loanId, string calldata reason) external onlyLender {
        Loan storage loan = loans[loanId];
        if (loan.status != LoanStatus.PENDING) {
            revert InvalidStateTransition(loan.status, LoanStatus.PENDING);
        }
        if (bytes(reason).length == 0) revert EmptyReasonNotAllowed();

        loan.status = LoanStatus.APPROVED;
        loan.decisionReason = reason;
        emit LoanApproved(loanId, loan.interestRateBps, reason);
    }

    function rejectLoan(uint256 loanId, string calldata reason) external onlyLender {
        Loan storage loan = loans[loanId];
        if (loan.status != LoanStatus.PENDING) {
            revert InvalidStateTransition(loan.status, LoanStatus.PENDING);
        }
        if (bytes(reason).length == 0) revert EmptyReasonNotAllowed();

        loan.status = LoanStatus.REJECTED;
        loan.decisionReason = reason;
        emit LoanRejected(loanId, reason);
    }

    function disburseFunds(uint256 loanId) external payable onlyLender {
        Loan storage loan = loans[loanId];
        if (disbursementLock[loanId]) revert DoubleDisbursementBlocked(loanId);
        if (loan.status != LoanStatus.APPROVED) {
            revert InvalidStateTransition(loan.status, LoanStatus.APPROVED);
        }
        require(msg.value == loan.principalAmount, "Principal funding mismatch");

        disbursementLock[loanId] = true;
        loan.status = LoanStatus.DISBURSED;
        loan.amountDisbursed = msg.value;
        loan.status = LoanStatus.ACTIVE;

        (bool sent, ) = payable(loan.borrower).call{value: msg.value}("");
        require(sent, "Escrow transfer failed");

        emit FundsDisbursed(loanId, loan.borrower, msg.value);
    }

    function repayEMI(uint256 loanId) external payable onlyBorrower(loanId) {
        Loan storage loan = loans[loanId];
        if (loan.status != LoanStatus.ACTIVE && loan.status != LoanStatus.DISBURSED) {
            revert InvalidStateTransition(loan.status, LoanStatus.ACTIVE);
        }
        uint256 remaining = loan.totalRepayable - loan.amountRepaid;
        if (msg.value == 0 || msg.value > remaining) {
            revert RepaymentExceedsBalance(msg.value, remaining);
        }

        loan.amountRepaid += msg.value;
        uint256 updatedRemaining = loan.totalRepayable - loan.amountRepaid;

        (bool settled, ) = payable(lender).call{value: msg.value}("");
        require(settled, "Repayment transfer failed");

        emit EmiRepaid(loanId, msg.sender, msg.value, updatedRemaining);

        if (updatedRemaining == 0) {
            loan.status = LoanStatus.COMPLETED;
            emit LoanCompleted(loanId);
        }
    }
}
`;
