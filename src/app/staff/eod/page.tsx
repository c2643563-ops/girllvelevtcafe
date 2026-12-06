'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { formatPKR } from '@/lib/format';
import type { EODReportRecord } from '@/lib/types';

interface LiveEODSummary {
  businessDate: string;
  openingCash: number;
  grossSales: number;
  discounts: number;
  netSales: number;
  cashSales: number;
  onlineSales: number;
  onlineBreakdown: {
    jazzcash: number;
    easypaisa: number;
    raast: number;
    bank: number;
  };
  creditSales: number;
  totalExpenses: number;
  purchases: number;
  supplierPayments: number;
  stockWastage: number;
  cogs: number;
  grossProfit: number;
  netProfit: number;
  expectedCashInHand: number;
  actualCashCounted: number;
  cashDifference: number;
  ordersCount: number;
  cancellationSummary?: {
    totalOrdersReceived: number;
    acceptedOrders: number;
    completedOrders: number;
    pendingOrders: number;
    cancelledOrders: number;
    cancelledBeforePrep: number;
    cancelledAfterPrep: number;
    partiallyCancelledOrders: number;
    cancellationRequests: number;
    rejectedCancellationRequests: number;
    grossOrderValue: number;
    completedSales: number;
    cancelledOrderValue: number;
    totalRefunds: number;
    cashRefunds: number;
    cancellationCharges: number;
    wastageCostDueToCancellation: number;
    netSalesAfterReturns: number;
  };
}

export default function EODReportPage() {
  const [businessDate, setBusinessDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [openingCash, setOpeningCash] = useState('25000');
  const [actualCash, setActualCash] = useState('');
  const [notes, setNotes] = useState('');
  const [live, setLive] = useState<LiveEODSummary | null>(null);
  const [history, setHistory] = useState<EODReportRecord[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  const loadEod = useCallback(async () => {
    const q = new URLSearchParams({ date: businessDate });
    if (actualCash !== '') q.set('actualCash', actualCash);
    const res = await fetch(`/api/erp/eod?${q.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setLive(data.liveEod);
      setHistory(data.history || []);
      if (actualCash === '' && data.liveEod) {
        setActualCash(String(data.liveEod.expectedCashInHand));
      }
      if (data.liveEod?.openingCash !== undefined) {
        setOpeningCash(String(data.liveEod.openingCash));
      }
    }
  }, [actualCash, businessDate]);

  useEffect(() => {
    void loadEod();
  }, [loadEod]);

  const handleCloseDay = async (e: React.FormEvent) => {
    e.preventDefault();
    setClosing(true);
    try {
      const res = await fetch('/api/erp/eod', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessDate,
          openingCash: Number(openingCash || 0),
          actualCashCounted: Number(actualCash || 0),
          notes,
        }),
      });
      if (res.ok) {
        setNotes('');
        setMsg(`Business Day ${businessDate} closed & EOD Financial Report archived!`);
        setTimeout(() => setMsg(null), 5000);
        await loadEod();
      }
    } finally {
      setClosing(false);
    }
  };

  const handleReopenEod = async (reportId: string) => {
    const reason = window.prompt('Owner/Manager Audit Reason to reopen closed EOD cash report:');
    if (!reason || !reason.trim()) return;
    const res = await fetch('/api/erp/eod', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportId, reason: reason.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error || 'Only Owner/Manager can reopen a closed EOD report.');
    } else {
      setMsg(`EOD Report reopened with audit trail.`);
      await loadEod();
    }
    setTimeout(() => setMsg(null), 5000);
  };

  const expectedCash = live ? live.expectedCashInHand : 0;
  const actualVal = actualCash === '' ? expectedCash : Number(actualCash || 0);
  const diff = actualVal - expectedCash;

  const rows: { label: string; detail: string; value: number; highlight?: 'gold' | 'green' | 'red' }[] = live
    ? [
        { label: 'Gross Sales', detail: `Total sales before discounts (${live.ordersCount} orders)`, value: live.grossSales },
        { label: 'Net Sales', detail: `Total sales after discounts (${formatPKR(live.discounts)} discount)`, value: live.netSales, highlight: 'gold' },
        { label: 'Cash Sales', detail: 'Counter cash collection', value: live.cashSales },
        {
          label: 'Online Sales',
          detail: `JazzCash ${formatPKR(live.onlineBreakdown.jazzcash)} • Easypaisa ${formatPKR(live.onlineBreakdown.easypaisa)} • Raast ${formatPKR(live.onlineBreakdown.raast)} • Bank ${formatPKR(live.onlineBreakdown.bank)}`,
          value: live.onlineSales,
        },
        { label: 'Credit Sales (Udhaar)', detail: 'Sales recorded on customer credit', value: live.creditSales },
        { label: 'Total Expenses', detail: 'Operating & daily expenses today', value: live.totalExpenses },
        { label: 'Purchases', detail: 'Stock purchases received today', value: live.purchases },
        { label: 'Supplier Payments', detail: 'Payments made to suppliers today', value: live.supplierPayments },
        { label: 'Stock Wastage', detail: 'Cost of expired/damaged/wasted inventory', value: live.stockWastage },
        { label: 'Cost of Goods Sold (COGS)', detail: 'Actual recipe & packaging cost of sold items', value: live.cogs },
        { label: 'Gross Profit', detail: 'Net Sales − COGS', value: live.grossProfit, highlight: 'green' },
        { label: 'Net Profit', detail: 'Gross Profit − Expenses − Wastage', value: live.netProfit, highlight: live.netProfit >= 0 ? 'green' : 'red' },
        { label: 'Cash in Hand (Expected)', detail: `Opening float (${formatPKR(live.openingCash)}) + Cash inflows − Cash outflows`, value: expectedCash, highlight: 'gold' },
        { label: 'Cash Difference', detail: `Actual Counted (${formatPKR(actualVal)}) vs System Expected (${formatPKR(expectedCash)})`, value: diff, highlight: diff === 0 ? 'green' : 'red' },
      ]
    : [];

  return (
    <StaffShell
      title="Complete End-of-Day Report (EOD)"
      subtitle="Daily sales, online breakdown, COGS, profit, stock wastage & counter cash reconciliation"
      allowedRoles={['OWNER', 'ACCOUNTANT', 'CASHIER']}
    >
      {msg && (
        <div className="no-print mb-4 rounded-2xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
          {msg}
        </div>
      )}

      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase text-[#6E5648] dark:text-[#CFC0B5]">Business Date</label>
            <input
              type="date"
              value={businessDate}
              onChange={(e) => {
                setBusinessDate(e.target.value);
                setActualCash('');
              }}
              className="rounded-xl border border-[#D8CCBA] px-3 py-1.5 text-xs font-bold"
            />
          </div>
          <button
            onClick={() => void loadEod()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#D8CCBA] bg-[#FAF6F0] px-3 py-2 text-xs font-bold text-[#3B2314] dark:bg-[#2B1B12] dark:text-[#E8D28A]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Live Figures
          </button>
        </div>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#5C3620] px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-[#3B2314]"
        >
          <Printer className="h-4 w-4 text-[#E8D28A]" />
          Print / Save EOD PDF
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Complete EOD Structure Table */}
        <div className="lg:col-span-8 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-6 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
          <div className="mb-4 flex items-center justify-between border-b border-[#E6DAC8] pb-3 dark:border-[#C9A227]/20">
            <div>
              <h2 className="font-serif text-2xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                CAFE TIME — End-of-Day Statement
              </h2>
              <p className="text-xs text-[#6E5648] dark:text-[#CFC0B5]">Business Date: {businessDate}</p>
            </div>
            <CalendarCheck2 className="h-6 w-6 text-[#C9A227]" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6DAC8] text-[#6E5648] dark:border-[#C9A227]/20 dark:text-[#CFC0B5]">
                  <th className="py-2 pr-3">Report Metric</th>
                  <th className="py-2 pr-3">Details</th>
                  <th className="py-2 text-right">Amount (PKR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE3D8] dark:divide-[#C9A227]/15">
                {rows.map((r) => (
                  <tr
                    key={r.label}
                    className={
                      r.highlight === 'gold'
                        ? 'bg-[#FAF6F0] dark:bg-[#2B1B12]'
                        : r.highlight === 'green'
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                        : r.highlight === 'red'
                        ? 'bg-rose-50/70 dark:bg-rose-950/30'
                        : ''
                    }
                  >
                    <td className="py-3 pr-3 font-bold text-[#3B2314] dark:text-[#FFFDF9]">{r.label}</td>
                    <td className="py-3 pr-3 text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">{r.detail}</td>
                    <td
                      className={`py-3 text-right font-serif text-sm font-bold ${
                        r.highlight === 'green'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : r.highlight === 'red'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-[#3B2314] dark:text-[#E8D28A]'
                      }`}
                    >
                      {formatPKR(r.value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {live?.cancellationSummary && (
            <div className="mt-6 rounded-2xl border border-[#C9A227]/35 bg-[#FAF6F0] p-4 dark:bg-[#1A100A]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#E8D28A]">
                Order Cancellation &amp; Refund Reconciliation
              </h3>
              <div className="grid gap-4 md:grid-cols-2 text-xs">
                <div className="space-y-1.5 rounded-xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#24160E]">
                  <p className="font-bold uppercase tracking-wider text-[#5C3620] dark:text-[#E8D28A]">
                    Daily Order Summary
                  </p>
                  <div className="flex justify-between">
                    <span>Total Orders Received</span>
                    <strong>{live.cancellationSummary.totalOrdersReceived}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Completed Orders</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {live.cancellationSummary.completedOrders}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Cancelled Orders (Before Prep)</span>
                    <strong>{live.cancellationSummary.cancelledBeforePrep}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Cancelled Orders (After Prep)</span>
                    <strong className="text-amber-700 dark:text-amber-300">
                      {live.cancellationSummary.cancelledAfterPrep}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Partially Cancelled Orders</span>
                    <strong>{live.cancellationSummary.partiallyCancelledOrders}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Rejected Cancellation Requests</span>
                    <strong>{live.cancellationSummary.rejectedCancellationRequests}</strong>
                  </div>
                </div>

                <div className="space-y-1.5 rounded-xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#24160E]">
                  <p className="font-bold uppercase tracking-wider text-[#5C3620] dark:text-[#E8D28A]">
                    Financial Reconciliation Summary
                  </p>
                  <div className="flex justify-between">
                    <span>Gross Order Value</span>
                    <strong>{formatPKR(live.cancellationSummary.grossOrderValue)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Completed Sales</span>
                    <strong>{formatPKR(live.cancellationSummary.completedSales)}</strong>
                  </div>
                  <div className="flex justify-between text-rose-700 dark:text-rose-400">
                    <span>Cancelled Order Value</span>
                    <strong>-{formatPKR(live.cancellationSummary.cancelledOrderValue)}</strong>
                  </div>
                  <div className="flex justify-between text-rose-700 dark:text-rose-400">
                    <span>Total Refunds Issued (Cash: {formatPKR(live.cancellationSummary.cashRefunds)})</span>
                    <strong>-{formatPKR(live.cancellationSummary.totalRefunds)}</strong>
                  </div>
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>Cancellation Charges Retained</span>
                    <strong>+{formatPKR(live.cancellationSummary.cancellationCharges)}</strong>
                  </div>
                  <div className="flex justify-between text-amber-700 dark:text-amber-300">
                    <span>Wastage Cost due to Cancellation</span>
                    <strong>{formatPKR(live.cancellationSummary.wastageCostDueToCancellation)}</strong>
                  </div>
                  <div className="flex justify-between border-t border-[#E6DAC8] pt-1 font-bold dark:border-[#C9A227]/20">
                    <span>Net Sales (After Returns)</span>
                    <span className="text-[#5C3620] dark:text-[#E8D28A]">
                      {formatPKR(live.cancellationSummary.netSalesAfterReturns)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Counter Cash Close & Archive History */}
        <div className="no-print lg:col-span-4 space-y-5">
          <div className="rounded-3xl border border-[#C9A227]/40 bg-[#FFFDF9] p-5 shadow-sm dark:bg-[#24160E]">
            <h3 className="mb-3 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Close Business Day &amp; Count Cash
            </h3>
            <form onSubmit={handleCloseDay} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5C4538] dark:text-[#E8D28A]">
                  Opening Counter Cash Float (PKR)
                </label>
                <input
                  type="number"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5C4538] dark:text-[#E8D28A]">
                  Actual Physical Cash Counted in Drawer (PKR)
                </label>
                <input
                  type="number"
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  placeholder={String(expectedCash)}
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-sm font-bold"
                  required
                />
              </div>
              <div className={`rounded-xl p-3 text-xs font-bold ${diff === 0 ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-950'}`}>
                Cash Difference: {formatPKR(diff)} {diff === 0 ? '(Exact Match ✓)' : diff > 0 ? '(Over)' : '(Short)'}
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Shift closing remarks (optional)"
                className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={closing}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#5C3620] py-3 text-xs font-bold text-white shadow hover:bg-[#3B2314]"
              >
                <CheckCircle2 className="h-4 w-4 text-[#E8D28A]" />
                {closing ? 'Closing Day...' : 'Close Business Day & Save EOD'}
              </button>
            </form>
          </div>

          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Closed EOD History ({history.length})
            </h3>
            {history.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6E5648] dark:text-[#CFC0B5]">
                No days closed yet. Click &quot;Close Business Day&quot; to archive today&apos;s EOD.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                {history.map((h) => (
                  <div key={h.id} className="rounded-xl border border-[#E6DAC8] bg-white p-3 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <div className="flex items-center justify-between font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                      <span>
                        {h.businessDate}{' '}
                        <span
                          className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${
                            h.status === 'REOPENED'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {h.status || 'CLOSED'}
                        </span>
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400">Net: {formatPKR(h.netProfit)}</span>
                    </div>
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                      Sales: {formatPKR(h.netSales)} • Cash Diff: {formatPKR(h.cashDifference)} • By {h.closedBy}
                    </p>
                    {h.status !== 'REOPENED' ? (
                      <button
                        type="button"
                        onClick={() => void handleReopenEod(h.id)}
                        className="mt-1.5 rounded-lg border border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-200"
                      >
                        Owner/Manager Reopen
                      </button>
                    ) : (
                      <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-300">
                        Reopened by {h.reopenedBy}: {h.reopenReason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </StaffShell>
  );
}
