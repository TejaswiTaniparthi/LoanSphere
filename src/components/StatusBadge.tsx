import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { LoanStatus, RiskTier } from '../types/finchain';

export function LoanStatusLabel({ status }: { status: LoanStatus }) {
  const styles: Record<
    LoanStatus,
    { text: string; bg: string; border: string; icon: typeof CheckCircle2 }
  > = {
    PENDING: {
      text: 'text-amber-800',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      icon: Clock,
    },
    APPROVED: {
      text: 'text-indigo-800',
      bg: 'bg-indigo-50',
      border: 'border-indigo-200',
      icon: CheckCircle2,
    },
    REJECTED: {
      text: 'text-red-800',
      bg: 'bg-red-50',
      border: 'border-red-200',
      icon: XCircle,
    },
    DISBURSED: {
      text: 'text-emerald-800',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      icon: CheckCircle2,
    },
    ACTIVE: {
      text: 'text-emerald-800',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      icon: CheckCircle2,
    },
    COMPLETED: {
      text: 'text-slate-800',
      bg: 'bg-slate-100',
      border: 'border-slate-300',
      icon: CheckCircle2,
    },
  };

  const cfg = styles[status];
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.border} ${cfg.text}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function RiskTierLabel({ tier }: { tier: RiskTier }) {
  const styles: Record<
    RiskTier,
    { text: string; bg: string; border: string; icon: typeof CheckCircle2 }
  > = {
    Low: {
      text: 'text-emerald-800',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      icon: CheckCircle2,
    },
    Medium: {
      text: 'text-amber-800',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      icon: AlertTriangle,
    },
    High: {
      text: 'text-red-800',
      bg: 'bg-red-50',
      border: 'border-red-200',
      icon: ShieldAlert,
    },
  };

  const cfg = styles[tier];
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.border} ${cfg.text}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{tier} Risk</span>
    </span>
  );
}
