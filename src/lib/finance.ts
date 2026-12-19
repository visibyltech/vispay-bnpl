import type { Currency, ProviderConfig, ProviderId, SettlementMode } from './types.ts';

export const VISPAY_COMMISSION_RATE = 0.025; // 2.5% strictly on funded transactions

export const DEFAULT_PROVIDERS: ProviderConfig[] = [
  {
    id: 'credpal',
    name: 'CredPal',
    code: 'CREDPAL',
    enabled: true,
    sandboxAvailable: true,
    minAmount: 10000,
    maxAmount: 5000000,
    maxTenorMonths: 12,
    interestRateMonthly: 0.03,
    providerFeeRate: 0.015,
    approvalRate: 78.4,
    avgFundingTime: '2 - 6 hrs',
    description: 'Consumer credit cards and instant point-of-sale BNPL financing across Nigeria.',
  },
  {
    id: 'credit_direct',
    name: 'Credit Direct',
    code: 'CREDIT_DIRECT',
    enabled: true,
    sandboxAvailable: true,
    minAmount: 25000,
    maxAmount: 10000000,
    maxTenorMonths: 18,
    interestRateMonthly: 0.028,
    providerFeeRate: 0.012,
    approvalRate: 71.2,
    avgFundingTime: 'T+0 / T+1',
    description: 'Salary-backed and retail consumer financing powered by FCMB Group credit rails.',
  },
  {
    id: 'vispay_flex',
    name: 'VisPay Flex',
    code: 'VISPAY_FLEX',
    enabled: true,
    sandboxAvailable: true,
    minAmount: 5000,
    maxAmount: 1500000,
    maxTenorMonths: 6,
    interestRateMonthly: 0.025,
    providerFeeRate: 0.01,
    approvalRate: 82.6,
    avgFundingTime: 'Instant (Sandbox)',
    description: 'Modular adapter slot ready for upcoming African BNPL partners and private-label credit.',
  },
];

export const SUBSCRIPTION_PLANS = [
  {
    id: 'starter' as const,
    name: 'Starter',
    audience: 'For early-stage stores',
    monthlyPrice: 0,
    currency: 'NGN' as Currency,
    commissionLabel: '2.5% per funded transaction',
    settlementSummary: 'Standard T+2 or Hybrid (50% instant)',
    limits: [
      'Up to ₦5,000,000 monthly BNPL volume',
      '2 team members (Owner + Developer)',
      'CredPal & Credit Direct sandbox access',
      'Hosted checkout & HMAC webhook logs',
    ],
  },
  {
    id: 'growth' as const,
    name: 'Growth',
    audience: 'For scaling African retailers',
    monthlyPrice: 35000,
    currency: 'NGN' as Currency,
    commissionLabel: '2.5% per funded transaction',
    settlementSummary: 'Hybrid (70% instant, 30% T+1)',
    limits: [
      'Up to ₦50,000,000 monthly BNPL volume',
      '10 team members with role permissions',
      'Live CredPal & Credit Direct routing',
      'Custom checkout branding & priority webhook retries',
    ],
  },
  {
    id: 'enterprise' as const,
    name: 'Enterprise',
    audience: 'For multi-branch operations',
    monthlyPrice: 120000,
    currency: 'NGN' as Currency,
    commissionLabel: '2.5% standard (custom volume SLA)',
    settlementSummary: 'Hybrid Instant (up to 90% T+0)',
    limits: [
      'Unlimited BNPL volume & dedicated failover',
      'Unlimited team access & audit exports',
      'Custom provider adapters & dedicated ledger API',
      'Dedicated Visibyl Technologies integration engineer',
    ],
  },
];

export const NIGERIAN_BANKS = [
  'Access Bank',
  'GTBank (Guaranty Trust)',
  'Zenith Bank',
  'First Bank of Nigeria',
  'UBA (United Bank for Africa)',
  'FCMB',
  'Fidelity Bank',
  'Kuda Microfinance Bank',
  'Moniepoint MFB',
  'Providus Bank',
  'Stanbic IBTC Bank',
  'Wema Bank',
];

export function formatMoney(amount: number, currency: Currency = 'NGN'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const symbolMap: Record<Currency, string> = {
    NGN: '₦',
    USD: '$',
    GHS: 'GH₵',
    KES: 'KSh ',
  };
  const formatted = new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${symbolMap[currency] ?? ''}${formatted}`;
}

export function formatCompactMoney(amount: number, currency: Currency = 'NGN'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sym = currency === 'NGN' ? '₦' : currency === 'USD' ? '$' : currency === 'GHS' ? 'GH₵' : 'KSh ';
  if (safe >= 1_000_000) return `${sym}${(safe / 1_000_000).toFixed(2)}M`;
  if (safe >= 1_000) return `${sym}${(safe / 1_000).toFixed(1)}K`;
  return formatMoney(safe, currency);
}

export function formatTimestamp(value: unknown): string {
  if (!value) return 'Just now';
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    const d = (value as { toDate: () => Date }).toDate();
    return d.toLocaleString('en-NG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  if (value instanceof Date) {
    return value.toLocaleString('en-NG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  if (typeof value === 'string') {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('en-NG', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    }
    return value;
  }
  return 'Just now';
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateBnplBreakdown(
  grossAmount: number,
  provider: ProviderConfig,
  tenorMonths: number,
  instantPercent = 70
) {
  const safeGross = Math.max(0, round2(grossAmount));
  const safeTenor = Math.max(1, Math.min(tenorMonths, provider.maxTenorMonths));
  const totalInterest = round2(safeGross * provider.interestRateMonthly * safeTenor);
  const totalRepayable = round2(safeGross + totalInterest);
  const monthlyInstallment = round2(totalRepayable / safeTenor);
  const commissionAmount = round2(safeGross * VISPAY_COMMISSION_RATE);
  const providerFee = round2(safeGross * provider.providerFeeRate);
  const netSettlementAmount = Math.max(0, round2(safeGross - commissionAmount - providerFee));
  const instantTranche = round2(netSettlementAmount * (instantPercent / 100));
  const deferredTranche = Math.max(0, round2(netSettlementAmount - instantTranche));

  return {
    grossAmount: safeGross,
    tenorMonths: safeTenor,
    totalInterest,
    totalRepayable,
    monthlyInstallment,
    commissionRate: VISPAY_COMMISSION_RATE,
    commissionAmount,
    providerFee,
    netSettlementAmount,
    instantTranche,
    deferredTranche,
  };
}

export function getProviderById(providers: ProviderConfig[], id: ProviderId): ProviderConfig {
  return providers.find((p) => p.id === id) || DEFAULT_PROVIDERS.find((p) => p.id === id) || DEFAULT_PROVIDERS[0];
}

export function settlementModeLabel(mode: SettlementMode): string {
  switch (mode) {
    case 'hybrid_instant':
      return 'Hybrid Instant (T+0 / T+1)';
    case 'hybrid_t1':
      return 'Hybrid Split (T+1 / T+2)';
    case 'standard_t2':
      return 'Standard Settlement (T+2)';
  }
}

export function txStatusLabel(status: string): string {
  const map: Record<string, string> = {
    initiated: 'Initiated',
    application_submitted: 'In Review',
    approved: 'Approved (Unfunded)',
    funded: 'Funded',
    declined: 'Declined',
    refunded: 'Refunded',
    reversed: 'Reversed',
  };
  return map[status] ?? status;
}

export function sanitizeId(prefix: string): string {
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

export function generateCode(prefix: string): string {
  const arr = new Uint8Array(3);
  crypto.getRandomValues(arr);
  const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${prefix}-${hex}`;
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
