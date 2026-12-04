'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Building2,
  CheckCircle2,
  Scale,
  Smartphone,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { getSocket } from '@/lib/socket-client';
import { formatPKR } from '@/lib/format';
import type {
  CustomerCreditRecord,
  FinanceAccountType,
  JournalEntry,
  LedgerAccount,
  SupplierRecord,
} from '@/lib/types';

interface FinanceData {
  accounts: LedgerAccount[];
  profitAndLoss: {
    grossSales: number;
    staffFoodRecovery?: number;
    discounts: number;
    netSales: number;
    cogs: number;
    grossProfit: number;
    operatingExpenses: number;
    staffSalariesExpense?: number;
    wastageExpense: number;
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
      totalAssets: number;
    };
    liabilities: { accountsPayable: number; salariesPayable?: number };
    equity: { openingEquity: number; currentNetProfit: number; totalEquity: number };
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
}

type FinTab = 'overview' | 'statements' | 'ledger' | 'credits';

export default function FinanceLedgerPage() {
  const [data, setData] = useState<FinanceData | null>(null);
  const [tab, setTab] = useState<FinTab>('overview');
  const [eventFilter, setEventFilter] = useState('ALL');
  const [msg, setMsg] = useState<string | null>(null);

  // Customer Credit (Udhaar) Form
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAmt, setCustAmt] = useState('');

  // Collect Udhaar Form
  const [collectId, setCollectId] = useState('');
  const [collectAmt, setCollectAmt] = useState('');
  const [collectMethod, setCollectMethod] = useState<FinanceAccountType>('CASH');

  // Direct Income Form
  const [incTitle, setIncTitle] = useState('');
  const [incAmt, setIncAmt] = useState('');
  const [incMethod, setIncMethod] = useState<FinanceAccountType>('CASH');

  const flash = (txt: string) => {
    setMsg(txt);
    setTimeout(() => setMsg(null), 4000);
  };

  const loadFinance = useCallback(async () => {
    const res = await fetch('/api/erp/finance');
    if (res.ok) {
      const json: FinanceData = await res.json();
      setData(json);
      const openCredits = json.customerCredits.filter((c) => c.remainingBalance > 0);
      if (!collectId && openCredits[0]) {
        setCollectId(openCredits[0].id);
        setCollectAmt(String(openCredits[0].remainingBalance));
      }
    }
  }, [collectId]);

  useEffect(() => {
    void loadFinance();
    const socket = getSocket();
    const refresh = () => void loadFinance();
    socket.on('payment:completed', refresh);
    socket.on('order:created', refresh);
    return () => {
      socket.off('payment:completed', refresh);
      socket.off('order:created', refresh);
    };
  }, [loadFinance]);

  const handleAddCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/erp/finance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ADD_CUSTOMER_CREDIT',
        customerName: custName,
        phone: custPhone,
        amount: Number(custAmt),
      }),
    });
    if (res.ok) {
      setCustName('');
      setCustPhone('');
      setCustAmt('');
      flash('Customer Credit Sale (Udhaar) posted to Accounts Receivable!');
      await loadFinance();
    }
  };

  const handleCollectCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/erp/finance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'COLLECT_CUSTOMER_CREDIT',
        creditId: collectId,
        amount: Number(collectAmt),
        method: collectMethod,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      flash(`Error: ${out.error}`);
      return;
    }
    flash('Customer Udhaar collected & General Ledger updated!');
    await loadFinance();
  };

  const handleManualIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/erp/finance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'MANUAL_INCOME',
        title: incTitle,
        amount: Number(incAmt),
        method: incMethod,
      }),
    });
    if (res.ok) {
      setIncTitle('');
      setIncAmt('');
      flash('Income recorded in Double-Entry Ledger!');
      await loadFinance();
    }
  };

  if (!data) {
    return (
      <StaffShell title="Financial Management & Ledger" allowedRoles={['OWNER', 'CASHIER']}>
        <div className="h-40 animate-pulse rounded-3xl bg-[#EFE5D5]" />
      </StaffShell>
    );
  }

  const { assets } = data.balanceSheet;
  const openCredits = data.customerCredits.filter((c) => c.remainingBalance > 0);
  const filteredEntries =
    eventFilter === 'ALL'
      ? data.journalEntries
      : data.journalEntries.filter((j) => j.eventType === eventFilter);

  return (
    <StaffShell
      title="Complete Financial Management & Double-Entry Ledger"
      subtitle="Cash, Bank, JazzCash, Easypaisa, Raast, Receivables/Payables, P&L, Balance Sheet & Auto Debit/Credit"
      allowedRoles={['OWNER', 'ACCOUNTANT', 'CASHIER']}
    >
      {msg && (
        <div className="mb-4 rounded-2xl border border-[#C9A227]/60 bg-[#3B2314] px-4 py-3 text-sm font-semibold text-[#E8D28A]">
          {msg}
        </div>
      )}

      {/* Account Balance Strip */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Cash in Hand', val: assets.cash, icon: Banknote, accent: 'text-amber-700 dark:text-amber-400' },
          { label: 'Bank Account', val: assets.bank, icon: Building2, accent: 'text-[#5C3620] dark:text-[#E8D28A]' },
          { label: 'JazzCash Wallet', val: assets.jazzcash, icon: Smartphone, accent: 'text-rose-700 dark:text-rose-400' },
          { label: 'Easypaisa Wallet', val: assets.easypaisa, icon: Wallet, accent: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Raast Account', val: assets.raast, icon: TrendingUp, accent: 'text-sky-700 dark:text-sky-400' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6E5648] dark:text-[#CFC0B5]">
                <span>{card.label}</span>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
              <p className="mt-1.5 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                {formatPKR(card.val)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {[
          { key: 'overview', label: 'Accounts, Income & Receivables' },
          { key: 'statements', label: 'P&L, Balance Sheet & Cash Flow' },
          { key: 'ledger', label: `General Ledger (${data.journalEntries.length} Double Entries)` },
          { key: 'credits', label: `Customer & Supplier Balances` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as FinTab)}
            className={`rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              tab === t.key
                ? 'bg-[#5C3620] text-white shadow border border-[#C9A227]/50'
                : 'border border-[#D8CCBA] bg-[#FFFDF9] text-[#3B2314] dark:border-[#C9A227]/25 dark:bg-[#24160E] dark:text-[#E8D28A]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-4 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              <BookOpen className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
              Live Chart of Accounts
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6DAC8] text-[#6E5648] dark:border-[#C9A227]/20 dark:text-[#CFC0B5]">
                    <th className="py-2 pr-3">Code</th>
                    <th className="py-2 pr-3">Account Name</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE3D8] dark:divide-[#C9A227]/15">
                  {data.accounts.map((acc) => (
                    <tr key={acc.code}>
                      <td className="py-2.5 pr-3 font-mono font-bold text-[#6E5648] dark:text-[#C9A227]">{acc.code}</td>
                      <td className="py-2.5 pr-3 font-semibold text-[#3B2314] dark:text-[#FFFDF9]">{acc.name}</td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded bg-[#FAF6F0] px-2 py-0.5 text-[10px] font-bold text-[#5C3620] dark:bg-[#1A100A] dark:text-[#E8D28A]">
                          {acc.category}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                        {formatPKR(acc.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Receivables vs Payables Snapshot
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-950">
                  <p className="font-semibold flex items-center gap-1">
                    <ArrowDownLeft className="h-3.5 w-3.5" /> Accounts Receivable
                  </p>
                  <p className="mt-1 font-serif text-xl font-bold">{formatPKR(assets.accountsReceivable)}</p>
                  <p className="text-[10px]">Customer Udhaar owed to cafe</p>
                </div>
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-rose-950">
                  <p className="font-semibold flex items-center gap-1">
                    <ArrowUpRight className="h-3.5 w-3.5" /> Accounts Payable
                  </p>
                  <p className="mt-1 font-serif text-xl font-bold">{formatPKR(data.balanceSheet.liabilities.accountsPayable)}</p>
                  <p className="text-[10px]">Owed to suppliers</p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Record Other Income / Catering Deposit
              </h3>
              <form onSubmit={handleManualIncome} className="space-y-2.5">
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
                  className="w-full rounded-xl bg-[#5C3620] py-2.5 text-xs font-bold text-white hover:bg-[#3B2314]"
                >
                  Post Income (Auto Debit/Credit)
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: P&L, BALANCE SHEET, CASH FLOW */}
      {tab === 'statements' && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Profit & Loss */}
          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-4 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Profit &amp; Loss (P&amp;L)
            </h2>
            <div className="space-y-2.5 text-xs">
              {[
                ['Gross Sales Revenue', data.profitAndLoss.grossSales, false],
                ['Staff Food Recovery', data.profitAndLoss.staffFoodRecovery || 0, false],
                ['Less: Discounts', -data.profitAndLoss.discounts, false],
                ['Net Sales', data.profitAndLoss.netSales, true],
                ['Less: Cost of Goods Sold (COGS)', -data.profitAndLoss.cogs, false],
                ['Gross Profit', data.profitAndLoss.grossProfit, true],
                ['Less: Operating Expenses', -data.profitAndLoss.operatingExpenses, false],
                ['Less: Staff Salaries Expense', -(data.profitAndLoss.staffSalariesExpense || 0), false],
                ['Less: Stock Wastage Loss', -data.profitAndLoss.wastageExpense, false],
              ].map(([lbl, val, bold]) => (
                <div key={String(lbl)} className={`flex justify-between py-1 ${bold ? 'border-t border-[#E6DAC8] font-bold text-[#3B2314] dark:text-[#E8D28A]' : 'text-[#5C4538] dark:text-[#CFC0B5]'}`}>
                  <span>{lbl}</span>
                  <span>{formatPKR(Number(val))}</span>
                </div>
              ))}
              <div className="mt-3 flex justify-between rounded-xl bg-[#3B2314] p-3 font-bold text-[#E8D28A]">
                <span>NET PROFIT</span>
                <span>{formatPKR(data.profitAndLoss.netProfit)}</span>
              </div>
            </div>
          </div>

          {/* Balance Sheet */}
          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">Balance Sheet</h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                <Scale className="h-3 w-3" /> {data.balanceSheet.isBalanced ? 'Balanced' : 'Check'}
              </span>
            </div>
            <div className="space-y-1.5 text-xs">
              <p className="font-bold uppercase text-[#5C3620] dark:text-[#E8D28A]">Assets</p>
              <div className="flex justify-between"><span>Cash &amp; Bank</span><span>{formatPKR(assets.cash + assets.bank)}</span></div>
              <div className="flex justify-between"><span>JazzCash / Easypaisa / Raast</span><span>{formatPKR(assets.jazzcash + assets.easypaisa + assets.raast)}</span></div>
              <div className="flex justify-between"><span>Accounts Receivable</span><span>{formatPKR(assets.accountsReceivable)}</span></div>
              <div className="flex justify-between"><span>Employee Advances &amp; Staff Food Rec.</span><span>{formatPKR((assets.staffAdvancesAsset || 0) + (assets.staffFoodReceivable || 0))}</span></div>
              <div className="flex justify-between"><span>Inventory Asset</span><span>{formatPKR(assets.inventoryAsset)}</span></div>
              <div className="flex justify-between border-t border-[#E6DAC8] pt-1 font-bold">
                <span>Total Assets</span><span>{formatPKR(assets.totalAssets)}</span>
              </div>

              <p className="pt-3 font-bold uppercase text-[#5C3620] dark:text-[#E8D28A]">Liabilities &amp; Equity</p>
              <div className="flex justify-between"><span>Accounts Payable (Suppliers)</span><span>{formatPKR(data.balanceSheet.liabilities.accountsPayable)}</span></div>
              <div className="flex justify-between"><span>Salaries Payable</span><span>{formatPKR(data.balanceSheet.liabilities.salariesPayable || 0)}</span></div>
              <div className="flex justify-between"><span>Opening Capital</span><span>{formatPKR(data.balanceSheet.equity.openingEquity)}</span></div>
              <div className="flex justify-between"><span>Current Net Profit</span><span>{formatPKR(data.balanceSheet.equity.currentNetProfit)}</span></div>
              <div className="flex justify-between border-t border-[#E6DAC8] pt-1 font-bold">
                <span>Total Liabilities + Equity</span><span>{formatPKR(data.balanceSheet.totalLiabilitiesAndEquity)}</span>
              </div>
            </div>
          </div>

          {/* Cash Flow Statement */}
          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-4 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Cash Flow Statement
            </h2>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-950">
                <span className="font-semibold">Operating Cash &amp; Digital Inflows</span>
                <span className="font-bold">+{formatPKR(data.cashFlow.operatingInflows)}</span>
              </div>
              <div className="flex justify-between rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-950">
                <span className="font-semibold">Operating Cash &amp; Wallet Outflows</span>
                <span className="font-bold">-{formatPKR(data.cashFlow.operatingOutflows)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E6DAC8] pt-2 font-bold">
                <span>Net Operating Cash Flow</span>
                <span>{formatPKR(data.cashFlow.netCashFlow)}</span>
              </div>
              <div className="rounded-xl bg-[#3B2314] p-3 text-[#E8D28A] flex justify-between font-bold">
                <span>Total Liquid Cash &amp; Wallets</span>
                <span>{formatPKR(data.cashFlow.closingLiquidCash)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GENERAL LEDGER (AUTO DOUBLE-ENTRY) */}
      {tab === 'ledger' && (
        <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Automatic Double-Entry General Ledger
              </h2>
              <p className="text-xs text-[#6E5648] dark:text-[#CFC0B5]">
                Every QR order, payment, purchase, supplier payment, wastage &amp; expense auto-posts Debit = Credit
              </p>
            </div>
            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value)}
              className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-bold"
            >
              <option value="ALL">All Transactions</option>
              <option value="ORDER_SALE">Order Sales</option>
              <option value="COGS_DEDUCTION">COGS Deductions</option>
              <option value="CREDIT_SALE">Credit Sales (Udhaar)</option>
              <option value="CREDIT_COLLECTION">Udhaar Collections</option>
              <option value="STOCK_PURCHASE">Stock Purchases</option>
              <option value="SUPPLIER_PAYMENT">Supplier Payments</option>
              <option value="EXPENSE_ENTRY">Expenses</option>
              <option value="STOCK_WASTAGE">Stock Wastage</option>
              <option value="STAFF_ADVANCE">Staff Salary Advances</option>
              <option value="STAFF_FOOD_EXPENSE">Staff Personal Food</option>
              <option value="STAFF_SALARY_PAYMENT">Staff Salary Payouts</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredEntries.map((je) => (
              <div key={je.id} className="rounded-2xl border border-[#E6DAC8] bg-white p-4 text-xs dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#E6DAC8] pb-2 dark:border-[#C9A227]/20">
                  <div>
                    <span className="font-mono font-bold text-[#5C3620] dark:text-[#E8D28A]">{je.entryNumber}</span>
                    <span className="mx-2 rounded bg-[#FAF6F0] px-2 py-0.5 text-[10px] font-bold text-[#6E5648] dark:bg-[#2B1B12] dark:text-[#C9A227]">
                      {je.eventType}
                    </span>
                    <span className="font-semibold text-[#3B2314] dark:text-[#FFFDF9]">{je.description}</span>
                  </div>
                  <span className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                    {new Date(je.createdAt).toLocaleString('en-PK')}
                  </span>
                </div>
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="text-[#6E5648] dark:text-[#CFC0B5]">
                      <th className="py-1">Account</th>
                      <th className="py-1 text-right">Debit (PKR)</th>
                      <th className="py-1 text-right">Credit (PKR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {je.lines.map((line, i) => (
                      <tr key={i}>
                        <td className="py-0.5 font-medium text-[#3B2314] dark:text-[#FAF6F0]">
                          <span className="font-mono text-[10px] text-[#6E5648] mr-1.5">{line.accountCode}</span>
                          {line.accountName}
                        </td>
                        <td className="py-0.5 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          {line.debit > 0 ? formatPKR(line.debit) : '—'}
                        </td>
                        <td className="py-0.5 text-right font-bold text-rose-700 dark:text-rose-400">
                          {line.credit > 0 ? formatPKR(line.credit) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: CUSTOMER & SUPPLIER BALANCES */}
      {tab === 'credits' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Customer Outstanding Balances (Credit / Udhaar)
              </h2>
              <form onSubmit={handleAddCredit} className="mb-4 grid gap-2 sm:grid-cols-4">
                <input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Customer Name" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" required />
                <input value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="Phone" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" />
                <input type="number" value={custAmt} onChange={(e) => setCustAmt(e.target.value)} placeholder="Amount PKR" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" required />
                <button type="submit" className="rounded-xl bg-[#5C3620] px-3 py-2 text-xs font-bold text-white">+ Credit Sale</button>
              </form>

              <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                {data.customerCredits.length === 0 ? (
                  <p className="py-6 text-center text-[#6E5648] dark:text-[#CFC0B5]">No customer credit balances yet.</p>
                ) : (
                  data.customerCredits.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#E6DAC8] bg-white p-3 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                      <div>
                        <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                          {c.customerName} {c.orderNumber ? `(${c.orderNumber})` : ''}
                        </p>
                        <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                          {c.status} • Paid: {formatPKR(c.paidAmount)} / {formatPKR(c.originalAmount)}
                        </p>
                      </div>
                      <span className={`font-bold ${c.remainingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {c.remainingBalance > 0 ? `Due: ${formatPKR(c.remainingBalance)}` : 'SETTLED ✓'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {openCredits.length > 0 && (
              <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
                <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  Collect Customer Credit Payment
                </h3>
                <form onSubmit={handleCollectCredit} className="grid gap-2 sm:grid-cols-3">
                  <select value={collectId} onChange={(e) => setCollectId(e.target.value)} className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold">
                    {openCredits.map((c) => (
                      <option key={c.id} value={c.id}>{c.customerName} ({formatPKR(c.remainingBalance)})</option>
                    ))}
                  </select>
                  <input type="number" value={collectAmt} onChange={(e) => setCollectAmt(e.target.value)} placeholder="Amount" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" required />
                  <select value={collectMethod} onChange={(e) => setCollectMethod(e.target.value as FinanceAccountType)} className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold">
                    <option value="CASH">Cash</option>
                    <option value="JAZZCASH">JazzCash</option>
                    <option value="EASYPAISA">Easypaisa</option>
                    <option value="RAAST">Raast</option>
                    <option value="BANK">Bank</option>
                  </select>
                  <button type="submit" className="sm:col-span-3 rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white">
                    <CheckCircle2 className="inline h-4 w-4 mr-1" /> Collect Payment &amp; Update Ledger
                  </button>
                </form>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-3 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Supplier Outstanding Balances (Payables)
            </h2>
            <div className="space-y-2.5 text-xs">
              {data.suppliers.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                  <div>
                    <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{s.name}</p>
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                      Total Purchased: {formatPKR(s.totalPurchased)} • Total Paid: {formatPKR(s.totalPaid)}
                    </p>
                  </div>
                  <span className={`font-bold ${s.balanceOwed > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {s.balanceOwed > 0 ? `Payable: ${formatPKR(s.balanceOwed)}` : 'Clear ✓'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
