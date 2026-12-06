'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Landmark,
  Layers,
  PlusCircle,
  Printer,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { getSocket } from '@/lib/socket-client';
import { formatPKR } from '@/lib/format';
import { buildReportData, exportToCsv, REPORT_CATALOG } from '@/lib/finance-reports';
import type { DateFilterKey, DedicatedLedgerKey } from '@/lib/finance-engine';
import type {
  BankReconciliationRecord,
  CustomerCreditRecord,
  FinanceAccountType,
  FinancialAuditLog,
  JournalEntry,
  LedgerAccount,
  SupplierRecord,
} from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FinanceApiPayload = Record<string, any> & {
  accounts: LedgerAccount[];
  profitAndLoss: {
    grossSales: number;
    staffFoodRecovery?: number;
    otherIncome?: number;
    discounts: number;
    netSales: number;
    cogs: number;
    grossProfit: number;
    operatingExpenses: number;
    staffSalariesExpense?: number;
    wastageExpense: number;
    operatingProfit?: number;
    netProfit: number;
  };
  balanceSheet: {
    assets: {
      cash: number;
      bank: number;
      jazzcash: number;
      easypaisa: number;
      raast: number;
      accountsReceivable: number;
      staffAdvancesAsset?: number;
      staffFoodReceivable?: number;
      inventoryAsset: number;
      fixedAssets?: number;
      totalAssets: number;
    };
    liabilities: {
      accountsPayable: number;
      salariesPayable?: number;
      taxesPayable?: number;
      shortTermLoans?: number;
    };
    equity: {
      openingEquity: number;
      retainedEarnings?: number;
      ownerDrawings?: number;
      currentNetProfit: number;
      totalEquity: number;
    };
    totalLiabilitiesAndEquity: number;
    isBalanced: boolean;
  };
  cashFlow: {
    operatingInflows: number;
    operatingOutflows: number;
    netCashFlow: number;
    closingLiquidCash: number;
  };
  journalEntries: JournalEntry[];
  customerCredits: CustomerCreditRecord[];
  suppliers: SupplierRecord[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  advanced: Record<string, any>;
};

type FinTab =
  | 'executive'
  | 'ledgers'
  | 'statements'
  | 'accounting'
  | 'reconciliation'
  | 'parties'
  | 'expenses'
  | 'reports';

const DATE_OPTIONS: { key: DateFilterKey; label: string }[] = [
  { key: 'TODAY', label: 'Today' },
  { key: 'YESTERDAY', label: 'Yesterday' },
  { key: 'THIS_WEEK', label: 'This Week' },
  { key: 'LAST_WEEK', label: 'Last Week' },
  { key: 'THIS_MONTH', label: 'This Month' },
  { key: 'PREVIOUS_MONTH', label: 'Previous Month' },
  { key: 'LAST_3_MONTHS', label: 'Last 3 Months' },
  { key: 'LAST_6_MONTHS', label: 'Last 6 Months' },
  { key: 'THIS_YEAR', label: 'This Year' },
  { key: 'PREVIOUS_YEAR', label: 'Previous Year' },
  { key: 'ALL_TIME', label: 'All Time' },
  { key: 'CUSTOM', label: 'Custom Date Range' },
];

const LEDGER_OPTIONS: { key: DedicatedLedgerKey; label: string }[] = [
  { key: 'GENERAL', label: 'General Ledger (All Accounts)' },
  { key: 'CASH', label: 'Cash Ledger' },
  { key: 'BANK', label: 'Bank Ledger' },
  { key: 'JAZZCASH', label: 'JazzCash Ledger' },
  { key: 'EASYPAISA', label: 'Easypaisa Ledger' },
  { key: 'RAAST', label: 'Raast Ledger' },
  { key: 'SALES', label: 'Sales & Revenue Ledger' },
  { key: 'PURCHASE', label: 'Purchase Ledger' },
  { key: 'EXPENSE', label: 'Expense Ledger' },
  { key: 'SUPPLIER', label: 'Supplier Ledger (A/P)' },
  { key: 'CUSTOMER', label: 'Customer Ledger (A/R)' },
  { key: 'EMPLOYEE_SALARY', label: 'Employee Salary Ledger' },
  { key: 'INVENTORY', label: 'Inventory Ledger' },
  { key: 'TAX', label: 'Tax Ledger' },
  { key: 'OWNER_CAPITAL', label: 'Owner Capital Ledger' },
  { key: 'OWNER_DRAWINGS', label: 'Owner Drawings Ledger' },
];

export default function FinanceLedgerPage() {
  const [data, setData] = useState<FinanceApiPayload | null>(null);
  const [tab, setTab] = useState<FinTab>('executive');
  const [rangeKey, setRangeKey] = useState<DateFilterKey>('THIS_MONTH');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [ledgerKey, setLedgerKey] = useState<DedicatedLedgerKey>('GENERAL');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [selectedVoucher, setSelectedVoucher] = useState<JournalEntry | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  // Forms
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAmt, setCustAmt] = useState('');
  const [collectId, setCollectId] = useState('');
  const [collectAmt, setCollectAmt] = useState('');
  const [collectMethod, setCollectMethod] = useState<FinanceAccountType>('CASH');

  const [incTitle, setIncTitle] = useState('');
  const [incAmt, setIncAmt] = useState('');
  const [incMethod, setIncMethod] = useState<FinanceAccountType>('CASH');

  const [capType, setCapType] = useState<'OWNER_CAPITAL' | 'OWNER_DRAWING' | 'FIXED_ASSET_PURCHASE'>('OWNER_CAPITAL');
  const [capAmt, setCapAmt] = useState('');
  const [capMethod, setCapMethod] = useState<FinanceAccountType>('CASH');
  const [capNotes, setCapNotes] = useState('');

  // Expense Form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Rent');
  const [expAmt, setExpAmt] = useState('');
  const [expAccount, setExpAccount] = useState<FinanceAccountType>('CASH');
  const [expPaidTo, setExpPaidTo] = useState('');
  const [expRef, setExpRef] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');

  // Reconciliation Form
  const [reconCode, setReconCode] = useState('1001');
  const [reconBal, setReconBal] = useState('');
  const [reconDate, setReconDate] = useState(new Date().toISOString().slice(0, 10));
  const [reconNotes, setReconNotes] = useState('');

  // Reports Center
  const [reportId, setReportId] = useState('4');
  const [reportSearch, setReportSearch] = useState('');

  const flash = (txt: string) => {
    setMsg(txt);
    setTimeout(() => setMsg(null), 5000);
  };

  const loadFinance = useCallback(async () => {
    const qs = new URLSearchParams({
      range: rangeKey,
      ledger: ledgerKey,
    });
    if (rangeKey === 'CUSTOM' && customStart && customEnd) {
      qs.set('startDate', customStart);
      qs.set('endDate', customEnd);
    }
    const res = await fetch(`/api/erp/finance?${qs.toString()}`);
    if (res.ok) {
      const json: FinanceApiPayload = await res.json();
      setData(json);
      const openCredits = (json.customerCredits || []).filter((c) => c.remainingBalance > 0);
      if (!collectId && openCredits[0]) {
        setCollectId(openCredits[0].id);
        setCollectAmt(String(openCredits[0].remainingBalance));
      }
    }
  }, [rangeKey, customStart, customEnd, ledgerKey, collectId]);

  useEffect(() => {
    void loadFinance();
    const socket = getSocket();
    const refresh = () => void loadFinance();
    socket.on('payment:completed', refresh);
    socket.on('order:created', refresh);
    socket.on('order:items-added', refresh);
    return () => {
      socket.off('payment:completed', refresh);
      socket.off('order:created', refresh);
      socket.off('order:items-added', refresh);
    };
  }, [loadFinance]);

  const postAction = async (payload: Record<string, unknown>, successMsg: string) => {
    const res = await fetch('/api/erp/finance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      flash(`Error: ${out.error || 'Operation failed'}`);
      return false;
    }
    flash(successMsg);
    await loadFinance();
    return true;
  };

  const activeReport = useMemo(() => {
    if (!data) return null;
    return buildReportData(reportId, data);
  }, [data, reportId]);

  if (!data || !data.advanced) {
    return (
      <StaffShell
        title="Complete Finance, Accounting & Ledger System"
        allowedRoles={['OWNER', 'ACCOUNTANT', 'CASHIER']}
      >
        <div className="h-44 animate-pulse rounded-3xl bg-[#EFE5D5] dark:bg-[#24160E]" />
      </StaffShell>
    );
  }

  const adv = data.advanced;
  const kpis = adv.kpis;
  const pnl = adv.periodProfitAndLoss;
  const cf = adv.detailedCashFlow;
  const tb = adv.trialBalance;
  const bs = data.balanceSheet;
  const activeLedger = adv.activeLedger;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filteredLedgerRows = (activeLedger.rows || []).filter((r: any) => {
    if (!ledgerSearch.trim()) return true;
    const q = ledgerSearch.toLowerCase();
    return (
      r.description.toLowerCase().includes(q) ||
      r.accountName.toLowerCase().includes(q) ||
      r.voucherNumber.toLowerCase().includes(q) ||
      r.accountCode.toLowerCase().includes(q)
    );
  });

  const maxTrendVal = Math.max(
    1,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ...(adv.analytics.dailyTrend || []).map((d: any) => Math.max(d.revenue, d.expenses + d.cogs))
  );

  const openCredits = (data.customerCredits || []).filter((c) => c.remainingBalance > 0);

  return (
    <StaffShell
      title="Complete Finance, Accounting & Ledger System"
      subtitle="Centralized Double-Entry ERP Engine — Executive KPIs, 16 Dedicated Ledgers, Statements, Reconciliation & 22 Reports"
      allowedRoles={['OWNER', 'ACCOUNTANT', 'CASHIER']}
    >
      {msg && (
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-[#C9A227]/60 bg-[#3B2314] px-4 py-3 text-sm font-semibold text-[#E8D28A]">
          <span>{msg}</span>
          <button onClick={() => setMsg(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* GLOBAL DATE RANGE FILTER BAR */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-3.5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-4 w-4 text-[#C9A227]" />
          <span className="text-xs font-bold text-[#3B2314] dark:text-[#E8D28A]">Period Filter:</span>
          <select
            value={rangeKey}
            onChange={(e) => setRangeKey(e.target.value as DateFilterKey)}
            className="rounded-xl border border-[#D8CCBA] bg-[#FAF6F0] px-3 py-1.5 text-xs font-bold text-[#3B2314] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#E8D28A]"
          >
            {DATE_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          {rangeKey === 'CUSTOM' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-xl border border-[#D8CCBA] px-2.5 py-1 text-xs"
              />
              <span className="text-xs">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-xl border border-[#D8CCBA] px-2.5 py-1 text-xs"
              />
            </div>
          )}
          <span className="rounded-full bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#6E5648] dark:bg-[#1A100A] dark:text-[#CFC0B5]">
            {adv.range.startDate} → {adv.range.endDate}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
              bs.isBalanced && tb.isBalanced
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-rose-100 text-rose-800'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            {bs.isBalanced && tb.isBalanced
              ? 'Trial Balance & Balance Sheet Balanced'
              : 'Accounting Imbalance Detected'}
          </span>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#D8CCBA] bg-[#FAF6F0] px-3 py-1.5 text-xs font-bold text-[#3B2314] hover:border-[#5C3620] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#E8D28A]"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      {/* 8 NAVIGATION TABS */}
      <div className="mb-6 flex flex-wrap gap-2">
        {[
          { key: 'executive', label: '1. Executive Dashboard' },
          { key: 'ledgers', label: '2. 16 Dedicated Ledgers' },
          { key: 'statements', label: '3. P&L, Balance Sheet, Cash Flow & Trial Balance' },
          { key: 'accounting', label: '4. COA, Capital & Auto Entries' },
          { key: 'reconciliation', label: '5. Bank & Wallet Reconciliation' },
          { key: 'parties', label: '6. Customer & Supplier Ledgers' },
          { key: 'expenses', label: '7. Expense & Categories' },
          { key: 'reports', label: '8. 22 Reports & Audit Trail' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as FinTab)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              tab === t.key
                ? 'border border-[#C9A227]/60 bg-[#5C3620] text-[#FFFDF9] shadow'
                : 'border border-[#D8CCBA] bg-[#FFFDF9] text-[#3B2314] hover:border-[#C9A227] dark:border-[#C9A227]/25 dark:bg-[#24160E] dark:text-[#E8D28A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: EXECUTIVE FINANCIAL DASHBOARD                                  */}
      {/* ===================================================================== */}
      {tab === 'executive' && (
        <div className="space-y-6">
          {/* Primary Performance Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Gross Sales', val: kpis.grossSales, tone: 'text-[#3B2314] dark:text-[#FFFDF9]' },
              { label: 'Net Sales / Revenue', val: kpis.netSales, tone: 'text-emerald-700 dark:text-emerald-400' },
              { label: 'Cost of Goods Sold (COGS)', val: kpis.cogs, tone: 'text-amber-700 dark:text-amber-400' },
              { label: 'Gross Profit', val: kpis.grossProfit, tone: kpis.grossProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700' },
              { label: 'Total Operating Expenses', val: kpis.totalExpenses, tone: 'text-rose-700 dark:text-rose-400' },
              { label: 'Operating Profit', val: kpis.operatingProfit, tone: kpis.operatingProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700' },
              { label: 'Net Profit (After COGS & Exp)', val: kpis.netProfit, tone: kpis.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700' },
              { label: "Today's Profit / Loss", val: kpis.todayProfitLoss, tone: kpis.todayProfitLoss >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700' },
            ].map((c) => (
              <div
                key={c.label}
                className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]"
              >
                <p className="text-[11px] font-semibold text-[#6E5648] dark:text-[#CFC0B5]">{c.label}</p>
                <p className={`mt-1 font-serif text-2xl font-bold ${c.tone}`}>{formatPKR(c.val)}</p>
              </div>
            ))}
          </div>

          {/* Liquidity, Receivables, Payables & Today's Cash */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Cash in Hand', val: kpis.cashInHand, icon: Banknote },
              { label: 'Meezan Bank Balance', val: kpis.bankBalance, icon: Building2 },
              { label: 'Digital Wallets (JC/EP/Raast)', val: kpis.digitalWalletBalance, icon: Smartphone },
              { label: 'Total Receivables (Customers)', val: kpis.totalReceivables, icon: ArrowDownLeft },
              { label: 'Total Payables (Sup + Salaries)', val: kpis.totalPayables, icon: ArrowUpRight },
            ].map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.label}
                  className="rounded-2xl border border-[#C9A227]/35 bg-gradient-to-br from-[#3B2314] to-[#5C3620] p-4 text-[#FFFDF9] shadow"
                >
                  <div className="flex items-center justify-between text-[11px] text-[#E8D28A]">
                    <span>{c.label}</span>
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="mt-1.5 font-serif text-xl font-bold">{formatPKR(c.val)}</p>
                </div>
              );
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
              <p className="font-semibold">Today&apos;s Cash &amp; Wallet Inflow</p>
              <p className="mt-1 font-serif text-xl font-bold">+{formatPKR(kpis.todayCashInflow)}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-950">
              <p className="font-semibold">Today&apos;s Cash &amp; Wallet Outflow</p>
              <p className="mt-1 font-serif text-xl font-bold">-{formatPKR(kpis.todayCashOutflow)}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
              <p className="font-semibold">Supplier Outstanding</p>
              <p className="mt-1 font-serif text-xl font-bold">{formatPKR(kpis.supplierOutstanding)}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-950">
              <p className="font-semibold">Inventory Asset Value</p>
              <p className="mt-1 font-serif text-xl font-bold">{formatPKR(adv.analytics.inventoryValue)}</p>
            </div>
          </div>

          {/* Visual Charts Row */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Revenue vs Expenses Bar Chart */}
            <div className="lg:col-span-7 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 flex items-center gap-2 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                <BarChart3 className="h-5 w-5 text-[#C9A227]" />
                Revenue vs COGS &amp; Expenses Trend
              </h3>
              {(adv.analytics.dailyTrend || []).length === 0 ? (
                <p className="py-10 text-center text-xs text-[#6E5648]">No transaction trend data in selected date range.</p>
              ) : (
                <div className="space-y-3">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {adv.analytics.dailyTrend.map((d: any) => (
                    <div key={d.date} className="space-y-1 text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>{d.date}</span>
                        <span>
                          Rev: <strong className="text-emerald-700">{formatPKR(d.revenue)}</strong> • Net:{' '}
                          <strong className={d.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                            {formatPKR(d.netProfit)}
                          </strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="h-2.5 overflow-hidden rounded-full bg-[#EFE5D5] dark:bg-[#1A100A]">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{ width: `${Math.min(100, Math.round((d.revenue / maxTrendVal) * 100))}%` }}
                          />
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-[#EFE5D5] dark:bg-[#1A100A]">
                          <div
                            className="h-full rounded-full bg-rose-500"
                            style={{
                              width: `${Math.min(100, Math.round(((d.cogs + d.expenses) / maxTrendVal) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  <p className="text-[10px] text-[#6E5648]">Green bar = Revenue | Red bar = COGS + Operating Expenses</p>
                </div>
              )}
            </div>

            {/* Payment Mix & Expense Breakdown */}
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
                <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  Payment Method Distribution
                </h3>
                <div className="space-y-2 text-xs">
                  {Object.entries(adv.analytics.paymentMix || {}).map(([method, amt]) => (
                    <div key={method} className="flex items-center justify-between rounded-xl bg-[#FAF6F0] px-3 py-2 dark:bg-[#1A100A]">
                      <span className="font-bold text-[#5C3620] dark:text-[#E8D28A]">{method}</span>
                      <span className="font-bold">{formatPKR(Number(amt))}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
                <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  Most Profitable Menu Items
                </h3>
                <div className="space-y-2 text-xs">
                  {(adv.analytics.productProfitability || []).length === 0 ? (
                    <p className="text-[#6E5648]">No menu sales recorded in this period yet.</p>
                  ) : (
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    adv.analytics.productProfitability.slice(0, 5).map((p: any) => (
                      <div key={p.name} className="flex items-center justify-between rounded-xl bg-[#FAF6F0] px-3 py-2 dark:bg-[#1A100A]">
                        <div>
                          <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{p.name}</p>
                          <p className="text-[10px] text-[#6E5648]">
                            {p.qty} sold • Rev {formatPKR(p.revenue)} • Cost {formatPKR(p.cost)}
                          </p>
                        </div>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          +{formatPKR(p.profit)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: 16 DEDICATED LEDGERS                                           */}
      {/* ===================================================================== */}
      {tab === 'ledgers' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <div className="flex flex-wrap items-center gap-3">
              <BookOpen className="h-5 w-5 text-[#C9A227]" />
              <select
                value={ledgerKey}
                onChange={(e) => setLedgerKey(e.target.value as DedicatedLedgerKey)}
                className="rounded-xl border border-[#D8CCBA] bg-[#FAF6F0] px-3 py-2 text-xs font-bold text-[#3B2314] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#E8D28A]"
              >
                {LEDGER_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6E5648]" />
                <input
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search voucher, account, description..."
                  className="rounded-xl border border-[#D8CCBA] bg-white pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <button
              onClick={() =>
                exportToCsv(
                  `${ledgerKey.toLowerCase()}-ledger.csv`,
                  ['Date', 'Voucher #', 'Account', 'Description', 'Debit', 'Credit', 'Running Balance', 'Payment Method', 'Created By', 'Status'],
                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                  filteredLedgerRows.map((r: any) => [
                    new Date(r.date).toLocaleString('en-PK'),
                    r.voucherNumber,
                    `${r.accountCode} ${r.accountName}`,
                    r.description,
                    r.debit,
                    r.credit,
                    r.runningBalance,
                    r.paymentMethod,
                    r.createdBy,
                    r.status,
                  ])
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3B2314] px-3.5 py-2 text-xs font-bold text-[#E8D28A]"
            >
              <Download className="h-3.5 w-3.5" /> Export Ledger CSV
            </button>
          </div>

          {/* Ledger Opening / Debit / Credit / Closing Summary */}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:bg-[#24160E]">
              <p className="text-[11px] font-semibold text-[#6E5648]">Opening Balance</p>
              <p className="font-serif text-xl font-bold">{formatPKR(activeLedger.openingBalance)}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
              <p className="text-[11px] font-semibold">Total Period Debit</p>
              <p className="font-serif text-xl font-bold">{formatPKR(activeLedger.totalDebit)}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-950">
              <p className="text-[11px] font-semibold">Total Period Credit</p>
              <p className="font-serif text-xl font-bold">{formatPKR(activeLedger.totalCredit)}</p>
            </div>
            <div className="rounded-2xl border border-[#C9A227]/40 bg-[#3B2314] p-4 text-[#E8D28A]">
              <p className="text-[11px] font-semibold">Closing / Current Balance</p>
              <p className="font-serif text-xl font-bold">{formatPKR(activeLedger.closingBalance)}</p>
            </div>
          </div>

          {/* Ledger Table */}
          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm overflow-x-auto dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              {activeLedger.title} ({filteredLedgerRows.length} entries — click any row to inspect/reverse)
            </h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6DAC8] text-[#6E5648] dark:border-[#C9A227]/20 dark:text-[#CFC0B5]">
                  <th className="py-2 pr-2">Date</th>
                  <th className="py-2 pr-2">Voucher #</th>
                  <th className="py-2 pr-2">Account</th>
                  <th className="py-2 pr-2">Description</th>
                  <th className="py-2 pr-2">Method</th>
                  <th className="py-2 pr-2 text-right">Debit</th>
                  <th className="py-2 pr-2 text-right">Credit</th>
                  <th className="py-2 pr-2 text-right">Running Bal</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE3D8] dark:divide-[#C9A227]/15">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {filteredLedgerRows.map((row: any) => (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedVoucher(row.rawEntry)}
                    className="cursor-pointer hover:bg-[#FAF6F0] dark:hover:bg-[#1A100A]"
                  >
                    <td className="py-2 pr-2 whitespace-nowrap text-[11px]">
                      {new Date(row.date).toLocaleDateString('en-PK')}
                    </td>
                    <td className="py-2 pr-2 font-mono font-bold text-[#5C3620] dark:text-[#E8D28A]">
                      {row.voucherNumber}
                    </td>
                    <td className="py-2 pr-2">
                      <span className="font-mono text-[10px] text-[#6E5648] mr-1">{row.accountCode}</span>
                      {row.accountName}
                    </td>
                    <td className="py-2 pr-2 max-w-xs truncate">{row.description}</td>
                    <td className="py-2 pr-2 text-[10px] font-bold">{row.paymentMethod}</td>
                    <td className="py-2 pr-2 text-right font-bold text-emerald-700">
                      {row.debit > 0 ? formatPKR(row.debit) : '—'}
                    </td>
                    <td className="py-2 pr-2 text-right font-bold text-rose-700">
                      {row.credit > 0 ? formatPKR(row.credit) : '—'}
                    </td>
                    <td className="py-2 pr-2 text-right font-bold">{formatPKR(row.runningBalance)}</td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          row.status === 'REVERSED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: P&L, BALANCE SHEET, 3-SECTION CASH FLOW & TRIAL BALANCE        */}
      {/* ===================================================================== */}
      {tab === 'statements' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Profit & Loss */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Profit &amp; Loss ({adv.range.label})
              </h2>
              <div className="space-y-1.5 text-xs">
                {[
                  ['Gross Sales Revenue', pnl.grossSales, false],
                  ['Other Income & Staff Food Recovery', pnl.otherIncome + pnl.staffFoodRecovery, false],
                  ['Less: Discounts & Returns', -(pnl.discounts + pnl.returns), false],
                  ['Net Sales', pnl.netSales, true],
                  ['Less: Cost of Goods Sold (COGS)', -pnl.cogs, false],
                  ['Gross Profit', pnl.grossProfit, true],
                  ['Less: Salaries Expense', -pnl.salaries, false],
                  ['Less: Rent Expense', -pnl.rent, false],
                  ['Less: Electricity, Gas & Water', -pnl.utilities, false],
                  ['Less: Internet & Maintenance', -pnl.maintenanceInternet, false],
                  ['Less: Marketing & Packaging', -pnl.marketingPackaging, false],
                  ['Less: Other Operating Expenses', -pnl.otherExpenses, false],
                  ['Operating Profit', pnl.operatingProfit, true],
                  ['Less: Stock Wastage Loss', -pnl.wastage, false],
                ].map(([lbl, val, bold]) => (
                  <div
                    key={String(lbl)}
                    className={`flex justify-between py-1 ${
                      bold
                        ? 'border-t border-[#E6DAC8] font-bold text-[#3B2314] dark:text-[#E8D28A]'
                        : 'text-[#5C4538] dark:text-[#CFC0B5]'
                    }`}
                  >
                    <span>{lbl}</span>
                    <span>{formatPKR(Number(val))}</span>
                  </div>
                ))}
                <div className="mt-2 flex justify-between rounded-xl bg-[#3B2314] p-3 font-bold text-[#E8D28A]">
                  <span>NET PROFIT AFTER TAX</span>
                  <span>{formatPKR(pnl.netProfitAfterTax)}</span>
                </div>
              </div>
            </div>

            {/* Balance Sheet */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">Balance Sheet</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    bs.isBalanced ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  <Scale className="h-3 w-3" /> {bs.isBalanced ? 'Balanced' : 'Imbalance'}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                <p className="font-bold uppercase text-[#5C3620] dark:text-[#E8D28A]">Assets</p>
                <div className="flex justify-between"><span>Cash &amp; Bank</span><span>{formatPKR(bs.assets.cash + bs.assets.bank)}</span></div>
                <div className="flex justify-between"><span>JazzCash / Easypaisa / Raast</span><span>{formatPKR(bs.assets.jazzcash + bs.assets.easypaisa + bs.assets.raast)}</span></div>
                <div className="flex justify-between"><span>Customer Receivables</span><span>{formatPKR(bs.assets.accountsReceivable)}</span></div>
                <div className="flex justify-between"><span>Staff Advances &amp; Food Rec.</span><span>{formatPKR((bs.assets.staffAdvancesAsset || 0) + (bs.assets.staffFoodReceivable || 0))}</span></div>
                <div className="flex justify-between"><span>Inventory Asset</span><span>{formatPKR(bs.assets.inventoryAsset)}</span></div>
                <div className="flex justify-between"><span>Equipment &amp; Furniture (Fixed)</span><span>{formatPKR(bs.assets.fixedAssets || 0)}</span></div>
                <div className="flex justify-between border-t border-[#E6DAC8] pt-1 font-bold">
                  <span>Total Assets</span><span>{formatPKR(bs.assets.totalAssets)}</span>
                </div>

                <p className="pt-3 font-bold uppercase text-[#5C3620] dark:text-[#E8D28A]">Liabilities &amp; Equity</p>
                <div className="flex justify-between"><span>Accounts Payable (Suppliers)</span><span>{formatPKR(bs.liabilities.accountsPayable)}</span></div>
                <div className="flex justify-between"><span>Salaries &amp; Taxes Payable</span><span>{formatPKR((bs.liabilities.salariesPayable || 0) + (bs.liabilities.taxesPayable || 0))}</span></div>
                <div className="flex justify-between"><span>Owner Capital</span><span>{formatPKR(bs.equity.openingEquity)}</span></div>
                <div className="flex justify-between text-rose-700"><span>Less: Owner Drawings</span><span>-{formatPKR(bs.equity.ownerDrawings || 0)}</span></div>
                <div className="flex justify-between"><span>Current Period Profit</span><span>{formatPKR(bs.equity.currentNetProfit)}</span></div>
                <div className="flex justify-between border-t border-[#E6DAC8] pt-1 font-bold">
                  <span>Total Liabilities + Equity</span><span>{formatPKR(bs.totalLiabilitiesAndEquity)}</span>
                </div>
              </div>
            </div>

            {/* 3-Section Cash Flow Statement */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Cash Flow ({adv.range.label})
              </h2>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between rounded-xl bg-[#FAF6F0] p-2.5 font-bold dark:bg-[#1A100A]">
                  <span>Opening Cash &amp; Wallets</span>
                  <span>{formatPKR(cf.openingCash)}</span>
                </div>
                <p className="font-bold text-[#5C3620] dark:text-[#E8D28A]">1. Operating Activities</p>
                <div className="flex justify-between"><span>Cash &amp; Digital Inflows</span><span className="text-emerald-700 font-bold">+{formatPKR(cf.operating.inflows)}</span></div>
                <div className="flex justify-between"><span>Operating Outflows (Stock/Exp/Pay)</span><span className="text-rose-700 font-bold">-{formatPKR(cf.operating.outflows)}</span></div>
                <div className="flex justify-between border-t border-[#E6DAC8] pt-1 font-bold"><span>Net Operating Cash</span><span>{formatPKR(cf.operating.net)}</span></div>

                <p className="pt-1 font-bold text-[#5C3620] dark:text-[#E8D28A]">2. Investing Activities (Fixed Assets)</p>
                <div className="flex justify-between"><span>Equipment / Asset Cash Outflow</span><span>{formatPKR(cf.investing.net)}</span></div>

                <p className="pt-1 font-bold text-[#5C3620] dark:text-[#E8D28A]">3. Financing Activities (Capital/Drawings)</p>
                <div className="flex justify-between"><span>Owner Capital / Drawings Net</span><span>{formatPKR(cf.financing.net)}</span></div>

                <div className="mt-2 flex justify-between rounded-xl bg-[#3B2314] p-3 font-bold text-[#E8D28A]">
                  <span>Closing Cash &amp; Wallet Balance</span>
                  <span>{formatPKR(cf.closingCash)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Full Trial Balance */}
          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm overflow-x-auto dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Trial Balance ({adv.range.label})
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                  tb.isBalanced ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}
              >
                {tb.isBalanced ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                Total Debit ({formatPKR(tb.totals.closingDebit)}) = Total Credit ({formatPKR(tb.totals.closingCredit)})
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6DAC8] text-[#6E5648]">
                  <th className="py-2 pr-2">Code</th>
                  <th className="py-2 pr-2">Account Name</th>
                  <th className="py-2 pr-2 text-right">Opening Dr</th>
                  <th className="py-2 pr-2 text-right">Opening Cr</th>
                  <th className="py-2 pr-2 text-right">Period Dr</th>
                  <th className="py-2 pr-2 text-right">Period Cr</th>
                  <th className="py-2 pr-2 text-right">Closing Dr</th>
                  <th className="py-2 text-right">Closing Cr</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE3D8]">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {tb.rows.map((r: any) => (
                  <tr key={r.code}>
                    <td className="py-1.5 pr-2 font-mono font-bold">{r.code}</td>
                    <td className="py-1.5 pr-2 font-semibold">{r.name}</td>
                    <td className="py-1.5 pr-2 text-right">{r.openingDebit > 0 ? formatPKR(r.openingDebit) : '—'}</td>
                    <td className="py-1.5 pr-2 text-right">{r.openingCredit > 0 ? formatPKR(r.openingCredit) : '—'}</td>
                    <td className="py-1.5 pr-2 text-right">{r.periodDebit > 0 ? formatPKR(r.periodDebit) : '—'}</td>
                    <td className="py-1.5 pr-2 text-right">{r.periodCredit > 0 ? formatPKR(r.periodCredit) : '—'}</td>
                    <td className="py-1.5 pr-2 text-right font-bold text-emerald-700">
                      {r.closingDebit > 0 ? formatPKR(r.closingDebit) : '—'}
                    </td>
                    <td className="py-1.5 text-right font-bold text-rose-700">
                      {r.closingCredit > 0 ? formatPKR(r.closingCredit) : '—'}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-[#3B2314] bg-[#FAF6F0] font-bold dark:bg-[#1A100A]">
                  <td className="py-2 pr-2" colSpan={2}>GRAND TOTAL</td>
                  <td className="py-2 pr-2 text-right">{formatPKR(tb.totals.openingDebit)}</td>
                  <td className="py-2 pr-2 text-right">{formatPKR(tb.totals.openingCredit)}</td>
                  <td className="py-2 pr-2 text-right">{formatPKR(tb.totals.periodDebit)}</td>
                  <td className="py-2 pr-2 text-right">{formatPKR(tb.totals.periodCredit)}</td>
                  <td className="py-2 pr-2 text-right text-emerald-700">{formatPKR(tb.totals.closingDebit)}</td>
                  <td className="py-2 text-right text-rose-700">{formatPKR(tb.totals.closingCredit)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: CHART OF ACCOUNTS, OWNER CAPITAL, DRAWINGS & OTHER INCOME      */}
      {/* ===================================================================== */}
      {tab === 'accounting' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-3 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              <Layers className="h-5 w-5 text-[#C9A227]" />
              Complete Chart of Accounts ({data.accounts.length} Accounts)
            </h2>
            <div className="max-h-[520px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6DAC8] text-[#6E5648]">
                    <th className="py-2 pr-2">Code</th>
                    <th className="py-2 pr-2">Account Name</th>
                    <th className="py-2 pr-2">Category</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE3D8]">
                  {data.accounts.map((acc) => (
                    <tr key={acc.code}>
                      <td className="py-2 pr-2 font-mono font-bold text-[#5C3620] dark:text-[#C9A227]">{acc.code}</td>
                      <td className="py-2 pr-2 font-semibold">{acc.name}</td>
                      <td className="py-2 pr-2">
                        <span className="rounded bg-[#FAF6F0] px-2 py-0.5 text-[10px] font-bold text-[#5C3620] dark:bg-[#1A100A] dark:text-[#E8D28A]">
                          {acc.category}
                        </span>
                      </td>
                      <td className="py-2 text-right font-bold">{formatPKR(acc.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            {/* Owner Capital, Drawings & Fixed Assets */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Owner Capital, Drawings &amp; Fixed Assets
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    {
                      action: capType,
                      amount: Number(capAmt),
                      method: capMethod,
                      notes: capNotes,
                      title: capNotes,
                    },
                    'Double-entry capital/asset voucher posted!'
                  );
                  if (ok) {
                    setCapAmt('');
                    setCapNotes('');
                  }
                }}
                className="space-y-2.5"
              >
                <select
                  value={capType}
                  onChange={(e) =>
                    setCapType(e.target.value as 'OWNER_CAPITAL' | 'OWNER_DRAWING' | 'FIXED_ASSET_PURCHASE')
                  }
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-bold"
                >
                  <option value="OWNER_CAPITAL">Owner Capital Investment (Dr Cash/Bank → Cr Capital)</option>
                  <option value="OWNER_DRAWING">Owner Withdrawal / Drawing (Dr Drawings → Cr Cash/Bank)</option>
                  <option value="FIXED_ASSET_PURCHASE">Equipment / Furniture Purchase (Dr Fixed Asset → Cr Cash/Bank)</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={capAmt}
                    onChange={(e) => setCapAmt(e.target.value)}
                    placeholder="Amount PKR"
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                    required
                  />
                  <select
                    value={capMethod}
                    onChange={(e) => setCapMethod(e.target.value as FinanceAccountType)}
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK">Meezan Bank</option>
                    <option value="RAAST">Raast</option>
                    <option value="JAZZCASH">JazzCash</option>
                    <option value="EASYPAISA">Easypaisa</option>
                  </select>
                </div>
                <input
                  value={capNotes}
                  onChange={(e) => setCapNotes(e.target.value)}
                  placeholder="Description / Reason (e.g. New Espresso Machine)"
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                  required
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#5C3620] py-2.5 text-xs font-bold text-white hover:bg-[#3B2314]"
                >
                  Post Double-Entry Voucher
                </button>
              </form>
            </div>

            {/* Other Income */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Record Other Income / Catering
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    { action: 'MANUAL_INCOME', title: incTitle, amount: Number(incAmt), method: incMethod },
                    'Other income posted to General Ledger!'
                  );
                  if (ok) {
                    setIncTitle('');
                    setIncAmt('');
                  }
                }}
                className="space-y-2.5"
              >
                <input
                  value={incTitle}
                  onChange={(e) => setIncTitle(e.target.value)}
                  placeholder="e.g. Private Birthday Catering Booking"
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={incAmt}
                    onChange={(e) => setIncAmt(e.target.value)}
                    placeholder="Amount PKR"
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                    required
                  />
                  <select
                    value={incMethod}
                    onChange={(e) => setIncMethod(e.target.value as FinanceAccountType)}
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CASH">Cash</option>
                    <option value="BANK">Bank</option>
                    <option value="RAAST">Raast</option>
                    <option value="JAZZCASH">JazzCash</option>
                    <option value="EASYPAISA">Easypaisa</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  Post Income (Auto Debit/Credit)
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: BANK & DIGITAL WALLET RECONCILIATION                           */}
      {/* ===================================================================== */}
      {tab === 'reconciliation' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                <Landmark className="h-5 w-5 text-[#C9A227]" />
                Cash, Bank &amp; Digital Wallet Accounts Status
              </h2>
              <div className="space-y-3">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {adv.reconciliation.accounts.map((ra: any) => (
                  <div
                    key={ra.accountCode}
                    className="rounded-2xl border border-[#E6DAC8] bg-white p-4 text-xs dark:border-[#C9A227]/20 dark:bg-[#1A100A]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                          {ra.accountCode} • {ra.accountName}
                        </p>
                        <p className="text-[11px] text-[#6E5648]">
                          Opening: {formatPKR(ra.openingBalance)} • In: +{formatPKR(ra.totalCreditsIn)} • Out: -
                          {formatPKR(ra.totalDebitsOut)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-serif text-lg font-bold text-[#5C3620] dark:text-[#E8D28A]">
                          {formatPKR(ra.closingBalance)}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            ra.status === 'MATCHED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : ra.status === 'DISCREPANCY'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {ra.status} {ra.pendingTransactions > 0 ? `(${ra.pendingTransactions} pending verify)` : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold">Reconciliation History</h3>
              <div className="space-y-2 text-xs">
                {adv.reconciliation.history.length === 0 ? (
                  <p className="text-[#6E5648]">No statement reconciliations recorded yet.</p>
                ) : (
                  adv.reconciliation.history.map((h: BankReconciliationRecord) => (
                    <div key={h.id} className="flex items-center justify-between rounded-xl bg-[#FAF6F0] p-3 dark:bg-[#1A100A]">
                      <div>
                        <p className="font-bold">{h.accountName} ({h.statementDate})</p>
                        <p className="text-[11px] text-[#6E5648]">
                          System: {formatPKR(h.systemBalance)} vs Statement: {formatPKR(h.statementBalance)} • By {h.reconciledBy}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          h.status === 'MATCHED' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {h.status} ({formatPKR(h.difference)})
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Compare &amp; Verify Against Bank / Wallet Statement
              </h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    {
                      action: 'RECONCILE_ACCOUNT',
                      accountCode: reconCode,
                      statementBalance: Number(reconBal),
                      statementDate: reconDate,
                      notes: reconNotes,
                    },
                    'Account statement reconciliation saved!'
                  );
                  if (ok) {
                    setReconBal('');
                    setReconNotes('');
                  }
                }}
                className="space-y-3"
              >
                <select
                  value={reconCode}
                  onChange={(e) => setReconCode(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-bold"
                >
                  <option value="1001">1001 — Cash in Hand</option>
                  <option value="1010">1010 — Meezan Bank Account</option>
                  <option value="1020">1020 — JazzCash Business Wallet</option>
                  <option value="1030">1030 — Easypaisa Business Wallet</option>
                  <option value="1040">1040 — Raast Instant Account</option>
                </select>
                <input
                  type="date"
                  value={reconDate}
                  onChange={(e) => setReconDate(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={reconBal}
                  onChange={(e) => setReconBal(e.target.value)}
                  placeholder="Actual Bank / Wallet Statement Balance (PKR)"
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                  required
                />
                <textarea
                  rows={2}
                  value={reconNotes}
                  onChange={(e) => setReconNotes(e.target.value)}
                  placeholder="Statement reference or discrepancy notes..."
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#5C3620] py-2.5 text-xs font-bold text-white hover:bg-[#3B2314]"
                >
                  Verify &amp; Log Reconciliation
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: CUSTOMER & SUPPLIER LEDGERS                                    */}
      {/* ===================================================================== */}
      {tab === 'parties' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Customer Credit &amp; Receivables (Udhaar)
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    { action: 'ADD_CUSTOMER_CREDIT', customerName: custName, phone: custPhone, amount: Number(custAmt) },
                    'Customer Credit Sale posted to Accounts Receivable!'
                  );
                  if (ok) {
                    setCustName('');
                    setCustPhone('');
                    setCustAmt('');
                  }
                }}
                className="mb-4 grid gap-2 sm:grid-cols-4"
              >
                <input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Customer Name" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" required />
                <input value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="Phone" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" />
                <input type="number" value={custAmt} onChange={(e) => setCustAmt(e.target.value)} placeholder="Amount PKR" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" required />
                <button type="submit" className="rounded-xl bg-[#5C3620] px-3 py-2 text-xs font-bold text-white">+ Credit Sale</button>
              </form>

              <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                {data.customerCredits.length === 0 ? (
                  <p className="py-6 text-center text-[#6E5648]">No customer credit balances yet.</p>
                ) : (
                  data.customerCredits.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#E6DAC8] bg-white p-3 dark:bg-[#1A100A]">
                      <div>
                        <p className="font-bold">{c.customerName} {c.phone ? `• ${c.phone}` : ''}</p>
                        <p className="text-[11px] text-[#6E5648]">
                          Total: {formatPKR(c.originalAmount)} • Paid: {formatPKR(c.paidAmount)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-rose-700">{formatPKR(c.remainingBalance)}</p>
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          {c.status}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {openCredits.length > 0 && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postAction(
                      { action: 'COLLECT_CUSTOMER_CREDIT', creditId: collectId, amount: Number(collectAmt), method: collectMethod },
                      'Customer Udhaar collected & General Ledger updated!'
                    );
                  }}
                  className="mt-4 space-y-2 border-t border-[#E6DAC8] pt-3"
                >
                  <p className="text-xs font-bold text-emerald-800">Receive Customer Credit Payment</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <select value={collectId} onChange={(e) => setCollectId(e.target.value)} className="rounded-xl border border-[#D8CCBA] px-2.5 py-2 text-xs">
                      {openCredits.map((c) => (
                        <option key={c.id} value={c.id}>{c.customerName} ({formatPKR(c.remainingBalance)})</option>
                      ))}
                    </select>
                    <input type="number" value={collectAmt} onChange={(e) => setCollectAmt(e.target.value)} className="rounded-xl border border-[#D8CCBA] px-2.5 py-2 text-xs" required />
                    <select value={collectMethod} onChange={(e) => setCollectMethod(e.target.value as FinanceAccountType)} className="rounded-xl border border-[#D8CCBA] px-2.5 py-2 text-xs">
                      <option value="CASH">Cash</option>
                      <option value="JAZZCASH">JazzCash</option>
                      <option value="EASYPAISA">Easypaisa</option>
                      <option value="RAAST">Raast</option>
                      <option value="BANK">Bank</option>
                    </select>
                  </div>
                  <button type="submit" className="w-full rounded-xl bg-emerald-700 py-2 text-xs font-bold text-white">
                    Collect Customer Balance
                  </button>
                </form>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  Supplier &amp; Vendor Ledgers
                </h2>
                <button
                  onClick={() =>
                    exportToCsv(
                      'supplier-ledgers.csv',
                      ['Supplier', 'Category', 'Phone', 'Total Purchased', 'Total Paid', 'Balance Owed'],
                      data.suppliers.map((s) => [s.name, s.category, s.phone, s.totalPurchased, s.totalPaid, s.balanceOwed])
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#3B2314] px-3 py-1.5 text-xs font-bold text-[#E8D28A]"
                >
                  <Download className="h-3.5 w-3.5" /> CSV Statement
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                {data.suppliers.map((sup) => (
                  <div key={sup.id} className="flex items-center justify-between rounded-2xl border border-[#E6DAC8] bg-white p-3.5 dark:bg-[#1A100A]">
                    <div>
                      <p className="font-bold">{sup.name}</p>
                      <p className="text-[11px] text-[#6E5648]">
                        {sup.category} • {sup.phone} • Purchased {formatPKR(sup.totalPurchased)} • Paid {formatPKR(sup.totalPaid)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`font-serif text-base font-bold ${sup.balanceOwed > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {formatPKR(sup.balanceOwed)}
                      </p>
                      <p className="text-[10px] text-[#6E5648]">Payable</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 7: EXPENSES & CUSTOM CATEGORIES                                   */}
      {/* ===================================================================== */}
      {tab === 'expenses' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Record Operating Expense
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    {
                      action: 'RECORD_EXPENSE',
                      title: expTitle,
                      category: expCategory,
                      amount: Number(expAmt),
                      paymentAccount: expAccount,
                      paidTo: expPaidTo,
                      referenceNumber: expRef,
                    },
                    'Expense recorded & auto-posted to Expense Ledger!'
                  );
                  if (ok) {
                    setExpTitle('');
                    setExpAmt('');
                    setExpPaidTo('');
                    setExpRef('');
                  }
                }}
                className="space-y-2.5 text-xs"
              >
                <input value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="Description (e.g. November WAPDA Electricity Bill)" className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2" required />
                <div className="grid grid-cols-2 gap-2">
                  <select value={expCategory} onChange={(e) => setExpCategory(e.target.value)} className="rounded-xl border border-[#D8CCBA] px-3 py-2 font-semibold">
                    {adv.expenseCategories.map((c: string) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select value={expAccount} onChange={(e) => setExpAccount(e.target.value as FinanceAccountType)} className="rounded-xl border border-[#D8CCBA] px-3 py-2 font-semibold">
                    <option value="CASH">Cash</option>
                    <option value="BANK">Meezan Bank</option>
                    <option value="JAZZCASH">JazzCash</option>
                    <option value="EASYPAISA">Easypaisa</option>
                    <option value="RAAST">Raast</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} placeholder="Amount PKR" className="rounded-xl border border-[#D8CCBA] px-3 py-2" required />
                  <input value={expPaidTo} onChange={(e) => setExpPaidTo(e.target.value)} placeholder="Paid To (Vendor/Person)" className="rounded-xl border border-[#D8CCBA] px-3 py-2" />
                </div>
                <input value={expRef} onChange={(e) => setExpRef(e.target.value)} placeholder="Bill / Reference Number" className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2" />
                <button type="submit" className="w-full rounded-xl bg-[#5C3620] py-2.5 font-bold text-white hover:bg-[#3B2314]">
                  Save Expense &amp; Post Journal Entry
                </button>
              </form>
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-2 font-serif text-base font-bold">Add Custom Expense Category</h3>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await postAction(
                    { action: 'CREATE_EXPENSE_CATEGORY', name: newCategoryName },
                    `Category "${newCategoryName}" added!`
                  );
                  if (ok) setNewCategoryName('');
                }}
                className="flex gap-2"
              >
                <input value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="e.g. Generator Fuel" className="flex-1 rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" required />
                <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-[#3B2314] px-3.5 py-2 text-xs font-bold text-[#E8D28A]">
                  <PlusCircle className="h-3.5 w-3.5" /> Add
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold">Category-Wise Expense Breakdown ({adv.range.label})</h3>
              <div className="space-y-2 text-xs">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {adv.analytics.expenseByCategory.map((row: any) => (
                  <div key={row.category} className="flex items-center justify-between rounded-xl bg-[#FAF6F0] px-3 py-2 dark:bg-[#1A100A]">
                    <span className="font-bold">{row.category}</span>
                    <span className="font-bold text-rose-700">{formatPKR(row.amount)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold">Recorded Expenses ({adv.expenses.length})</h3>
              <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {adv.expenses.map((ex: any) => (
                  <div key={ex.id} className="flex items-center justify-between rounded-xl border border-[#E6DAC8] bg-white p-3 dark:bg-[#1A100A]">
                    <div>
                      <p className="font-bold">{ex.title}</p>
                      <p className="text-[11px] text-[#6E5648]">
                        {ex.category} • {ex.paymentAccount || 'CASH'} {ex.paidTo ? `• To: ${ex.paidTo}` : ''} • By {ex.recordedBy}
                      </p>
                    </div>
                    <span className="font-bold text-rose-700">{formatPKR(ex.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 8: 22 FINANCIAL REPORTS CENTER & AUDIT TRAIL                      */}
      {/* ===================================================================== */}
      {tab === 'reports' && activeReport && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-[#C9A227]" />
                <select
                  value={reportId}
                  onChange={(e) => setReportId(e.target.value)}
                  className="rounded-xl border border-[#D8CCBA] bg-[#FAF6F0] px-3 py-2 text-xs font-bold text-[#3B2314] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#E8D28A]"
                >
                  {REPORT_CATALOG.map((rep) => (
                    <option key={rep.id} value={rep.id}>{rep.name}</option>
                  ))}
                </select>
                <input
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Filter report rows..."
                  className="rounded-xl border border-[#D8CCBA] px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    exportToCsv(
                      `cafe-time-report-${activeReport.id}.csv`,
                      activeReport.columns,
                      activeReport.rows
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C3620] px-3.5 py-2 text-xs font-bold text-white"
                >
                  <Download className="h-3.5 w-3.5" /> Export Excel / CSV
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8CCBA] px-3.5 py-2 text-xs font-bold"
                >
                  <Printer className="h-3.5 w-3.5" /> Print / PDF
                </button>
              </div>
            </div>

            <h3 className="mb-3 font-serif text-lg font-bold">{activeReport.title}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6DAC8] text-[#6E5648]">
                    {activeReport.columns.map((c) => (
                      <th key={c} className="py-2 pr-3">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE3D8]">
                  {activeReport.rows
                    .filter((r) =>
                      !reportSearch.trim()
                        ? true
                        : r.some((cell) => String(cell).toLowerCase().includes(reportSearch.toLowerCase()))
                    )
                    .map((r, i) => (
                      <tr key={i}>
                        {r.map((cell, ci) => (
                          <td key={ci} className="py-2 pr-3">
                            {typeof cell === 'number' && !String(activeReport.columns[ci]).includes('Qty')
                              ? formatPKR(cell)
                              : String(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Immutable Audit Trail */}
          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h3 className="mb-3 flex items-center gap-2 font-serif text-lg font-bold">
              <History className="h-5 w-5 text-[#C9A227]" />
              Immutable Financial Audit Trail ({adv.auditLogs.length} records)
            </h3>
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {adv.auditLogs.length === 0 ? (
                <p className="text-[#6E5648]">All new capital, expense, reversal, credit, and reconciliation actions appear here permanently.</p>
              ) : (
                adv.auditLogs.map((log: FinancialAuditLog) => (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF6F0] p-3 dark:bg-[#1A100A]">
                    <div>
                      <span className="mr-2 rounded bg-[#3B2314] px-2 py-0.5 text-[10px] font-bold text-[#E8D28A]">
                        {log.action}
                      </span>
                      <span className="font-bold">{log.actorName} ({log.actorRole})</span>
                      <p className="mt-1 text-[11px] text-[#6E5648]">
                        {log.previousValue ? `Prev: ${log.previousValue} → ` : ''}
                        {log.updatedValue} {log.reason ? `• Reason: ${log.reason}` : ''}
                      </p>
                    </div>
                    <span className="text-[11px] text-[#6E5648]">
                      {new Date(log.createdAt).toLocaleString('en-PK')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CLICKABLE VOUCHER DETAIL & REVERSAL MODAL */}
      {selectedVoucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-[#C9A227]/50 bg-[#FFFDF9] p-6 text-[#24140B] shadow-2xl dark:bg-[#24160E] dark:text-[#FAF6F0]">
            <div className="mb-4 flex items-center justify-between border-b border-[#E5DAC8] pb-3 dark:border-[#C9A227]/25">
              <div>
                <p className="font-mono text-xs font-bold text-[#C9A227]">
                  {selectedVoucher.voucherNumber || selectedVoucher.entryNumber} • {selectedVoucher.eventType}
                </p>
                <h3 className="font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  Transaction Voucher Details
                </h3>
              </div>
              <button onClick={() => setSelectedVoucher(null)} className="rounded-lg p-1 hover:bg-black/10">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p><strong>Description:</strong> {selectedVoucher.description}</p>
              <p><strong>Created By:</strong> {selectedVoucher.createdBy || 'System'}</p>
              <p><strong>Date:</strong> {new Date(selectedVoucher.createdAt).toLocaleString('en-PK')}</p>
              <p><strong>Status:</strong> {selectedVoucher.status || 'POSTED'}</p>

              <table className="w-full border-t border-[#E6DAC8] pt-2 text-left">
                <thead>
                  <tr className="text-[#6E5648]">
                    <th className="py-1">Account</th>
                    <th className="py-1 text-right">Debit</th>
                    <th className="py-1 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedVoucher.lines.map((l, idx) => (
                    <tr key={idx}>
                      <td className="py-1 font-semibold">{l.accountCode} • {l.accountName}</td>
                      <td className="py-1 text-right font-bold text-emerald-700">{l.debit > 0 ? formatPKR(l.debit) : '—'}</td>
                      <td className="py-1 text-right font-bold text-rose-700">{l.credit > 0 ? formatPKR(l.credit) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {selectedVoucher.status !== 'REVERSED' && selectedVoucher.eventType !== 'OPENING_BALANCE' && (
                <div className="space-y-2 border-t border-[#E6DAC8] pt-3">
                  <p className="flex items-center gap-1 font-bold text-rose-700">
                    <ShieldCheck className="h-4 w-4" />
                    Immutable Accounting: Post a Reversal Entry (Original Preserved)
                  </p>
                  <input
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    placeholder="Reason for reversal adjustment..."
                    className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-xs text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                  />
                  <button
                    onClick={async () => {
                      const ok = await postAction(
                        {
                          action: 'REVERSE_JOURNAL_ENTRY',
                          entryId: selectedVoucher.id,
                          reason: reversalReason || 'Correction reversal',
                        },
                        `Reversal entry posted for ${selectedVoucher.entryNumber}!`
                      );
                      if (ok) {
                        setReversalReason('');
                        setSelectedVoucher(null);
                      }
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-700 py-2 text-xs font-bold text-white hover:bg-rose-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Post Reversing Journal Entry
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
