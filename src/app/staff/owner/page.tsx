'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Banknote,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Database,
  Flame,
  TrendingUp,
  Truck,
  Users,
  XCircle,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { getSocket } from '@/lib/socket-client';
import { formatPKR, formatPaymentMethod } from '@/lib/format';
import type { DateFilterKey } from '@/lib/finance-engine';
import type { InventoryItem, OrderCancellationRequest, PaymentRecord } from '@/lib/types';

interface CancellationAnalyticsPayload {
  range: { key: DateFilterKey; label: string; startDate: string; endDate: string };
  totalOrdersInRange: number;
  totalCancelledOrders: number;
  totalCancelledValue: number;
  cancellationPercentage: number;
  totalRefundedAmount: number;
  totalCancellationCharges: number;
  wastageDueToCancellation: number;
  mostCancelledProducts: { name: string; count: number; value: number }[];
  mostCommonReasons: { reason: string; count: number }[];
  byTimeOfDay: { slot: string; count: number }[];
  byStaff: { staff: string; count: number }[];
  monthlyTrend: { month: string; count: number; value: number }[];
  requests: OrderCancellationRequest[];
}

interface AnalyticsData {
  totalRevenue: number;
  pendingAmount: number;
  totalOrders: number;
  paidOrdersCount: number;
  occupiedTables: number;
  totalTables: number;
  totalExpenses: number;
  cogs?: number;
  grossProfit?: number;
  netProfit: number;
  accountsReceivable?: number;
  accountsPayable?: number;
  wastageTotal?: number;
  paymentBreakdown: {
    CASH: number;
    EASYPAISA: number;
    JAZZCASH: number;
    BANK_TRANSFER: number;
    CREDIT?: number;
  };
  topDishes: { name: string; count: number; revenue: number }[];
  lowStockItems: InventoryItem[];
  lowMaterialsCount?: number;
  supabaseEnabled: boolean;
  recentPayments: PaymentRecord[];
}

export default function OwnerDashboardPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [cancelRange, setCancelRange] = useState<DateFilterKey>('THIS_MONTH');
  const [customStart, setCustomStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [cancelAnalytics, setCancelAnalytics] = useState<CancellationAnalyticsPayload | null>(null);

  const loadAnalytics = useCallback(async () => {
    const q = new URLSearchParams({ range: cancelRange });
    if (cancelRange === 'CUSTOM') {
      q.set('startDate', customStart);
      q.set('endDate', customEnd);
    }
    const [res, canRes] = await Promise.all([
      fetch('/api/analytics'),
      fetch(`/api/cancellations?${q.toString()}`),
    ]);
    if (res.ok) {
      setData(await res.json());
    }
    if (canRes.ok) {
      const cd = await canRes.json();
      setCancelAnalytics(cd.analytics || null);
    }
  }, [cancelRange, customEnd, customStart]);

  useEffect(() => {
    void loadAnalytics();
    const socket = getSocket();
    socket.emit('join:role', 'owner');
    const refresh = () => void loadAnalytics();
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('payment:completed', refresh);
    socket.on('inventory:updated', refresh);
    socket.on('order:cancellation-requested', refresh);
    socket.on('order:cancellation-resolved', refresh);
    return () => {
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
      socket.off('payment:completed', refresh);
      socket.off('inventory:updated', refresh);
      socket.off('order:cancellation-requested', refresh);
      socket.off('order:cancellation-resolved', refresh);
    };
  }, [loadAnalytics]);

  return (
    <StaffShell
      title="Owner Executive Mobile Dashboard"
      subtitle="Live revenue, Pakistani gateway breakdown, net profit & inventory health"
      allowedRoles={['OWNER']}
    >
      {!data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-[#EFE5D5]" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#C9A227]/40 bg-gradient-to-br from-[#3B2314] to-[#5C3620] p-5 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#E8D28A]">Collected Revenue</span>
                <TrendingUp className="h-5 w-5 text-[#E8D28A]" />
              </div>
              <p className="mt-2 font-serif text-3xl font-bold">{formatPKR(data.totalRevenue)}</p>
              <p className="mt-1 text-[11px] text-[#EFE3D8]">
                {data.paidOrdersCount} paid orders • Pending: {formatPKR(data.pendingAmount)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6E5648]">Net Profit</span>
                <Banknote className="h-5 w-5 text-emerald-600" />
              </div>
              <p className="mt-2 font-serif text-3xl font-bold text-[#3B2314]">
                {formatPKR(data.netProfit)}
              </p>
              <p className="mt-1 text-[11px] text-[#6E5648]">
                Expenses recorded: {formatPKR(data.totalExpenses)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6E5648]">Live Floor Occupancy</span>
                <Users className="h-5 w-5 text-[#5C3620]" />
              </div>
              <p className="mt-2 font-serif text-3xl font-bold text-[#3B2314]">
                {data.occupiedTables} / {data.totalTables}
              </p>
              <p className="mt-1 text-[11px] text-[#6E5648]">
                Total orders today: {data.totalOrders}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6E5648]">Database &amp; Alerts</span>
                <Database className="h-5 w-5 text-[#C9A227]" />
              </div>
              <p className="mt-2 font-serif text-xl font-bold text-[#3B2314]">
                {data.supabaseEnabled ? 'Supabase Live Sync' : 'Local Engine Active'}
              </p>
              <p className="mt-1 text-[11px] text-[#6E5648]">
                Low stock warnings: {data.lowStockItems.length} • Raw alerts: {data.lowMaterialsCount || 0}
              </p>
            </div>
          </div>

          {/* ERP Financial & Supply Chain Strip */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 shadow-sm">
              <p className="text-[11px] font-semibold text-[#6E5648]">Gross Profit (Sales − COGS)</p>
              <p className="mt-1 font-serif text-xl font-bold text-emerald-700">{formatPKR(data.grossProfit ?? data.totalRevenue)}</p>
              <p className="text-[10px] text-[#6E5648]">COGS: {formatPKR(data.cogs ?? 0)}</p>
            </div>
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 shadow-sm">
              <p className="text-[11px] font-semibold text-[#6E5648]">Customer Receivables</p>
              <p className="mt-1 font-serif text-xl font-bold text-[#3B2314]">{formatPKR(data.accountsReceivable ?? 0)}</p>
              <p className="text-[10px] text-[#6E5648]">Credit Sales (Udhaar)</p>
            </div>
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 shadow-sm">
              <p className="text-[11px] font-semibold text-[#6E5648]">Supplier Payables</p>
              <p className="mt-1 font-serif text-xl font-bold text-rose-700">{formatPKR(data.accountsPayable ?? 0)}</p>
              <p className="text-[10px] text-[#6E5648]">Wastage: {formatPKR(data.wastageTotal ?? 0)}</p>
            </div>
            <Link href="/staff/supply-chain" className="rounded-2xl border border-[#C9A227]/40 bg-[#FAF6F0] p-4 hover:border-[#5C3620] transition">
              <Truck className="h-5 w-5 text-[#5C3620]" />
              <p className="mt-1.5 text-xs font-bold text-[#3B2314]">Supply Chain &amp; Recipes →</p>
              <p className="text-[10px] text-[#6E5648]">Food costing, transfers &amp; POs</p>
            </Link>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/staff/finance" className="rounded-2xl border border-[#C9A227]/40 bg-[#3B2314] p-3 text-white hover:bg-[#5C3620] transition">
                <BookOpen className="h-4 w-4 text-[#E8D28A]" />
                <p className="mt-1 text-[11px] font-bold">Ledger &amp; P&amp;L</p>
              </Link>
              <Link href="/staff/eod" className="rounded-2xl border border-[#C9A227]/40 bg-[#5C3620] p-3 text-white hover:bg-[#3B2314] transition">
                <CalendarCheck2 className="h-4 w-4 text-[#E8D28A]" />
                <p className="mt-1 text-[11px] font-bold">EOD Report</p>
              </Link>
            </div>
          </div>

          {/* Payment Methods & Top Dishes */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm">
              <h2 className="mb-4 font-serif text-xl font-bold text-[#3B2314]">
                Payment Gateway Breakdown
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Easypaisa', val: data.paymentBreakdown.EASYPAISA, color: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
                  { label: 'JazzCash', val: data.paymentBreakdown.JAZZCASH, color: 'border-rose-300 bg-rose-50 text-rose-900' },
                  { label: 'Bank / Raast', val: data.paymentBreakdown.BANK_TRANSFER, color: 'border-[#5C3620]/30 bg-[#FAF6F0] text-[#3B2314]' },
                  { label: 'Cash on Counter', val: data.paymentBreakdown.CASH, color: 'border-[#C9A227]/50 bg-amber-50 text-amber-950' },
                ].map((box) => (
                  <div key={box.label} className={`rounded-2xl border p-4 ${box.color}`}>
                    <p className="text-xs font-semibold">{box.label}</p>
                    <p className="mt-1 font-serif text-xl font-bold">{formatPKR(box.val)}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314]">
                <Flame className="h-5 w-5 text-[#5C3620]" />
                Top Selling Dishes
              </h2>
              {data.topDishes.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#6E5648]">
                  Place your first order to see top dishes here.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.topDishes.map((dish, idx) => (
                    <div
                      key={dish.name}
                      className="flex items-center justify-between rounded-xl border border-[#E6DAC8] bg-white px-4 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#5C3620] text-[11px] font-bold text-[#E8D28A]">
                          {idx + 1}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-[#3B2314]">{dish.name}</p>
                          <p className="text-[10px] text-[#6E5648]">{dish.count} ordered</p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#5C3620]">
                        {formatPKR(dish.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Low Stock + Recent Payments */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 font-serif text-lg font-bold text-[#3B2314]">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                Low Stock Watch (Threshold ≤ 25 pieces)
              </h2>
              {data.lowStockItems.length === 0 ? (
                <p className="rounded-xl bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
                  ✓ All packaging items (Burger boxes, Fries cups, Cold drink cups, Lids, Straws, Takeaway bags, Tissues) are well stocked!
                </p>
              ) : (
                <div className="space-y-2">
                  {data.lowStockItems.map((i) => (
                    <div
                      key={i.id}
                      className="flex justify-between rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-900"
                    >
                      <span>{i.name}</span>
                      <span>
                        {i.quantity} {i.unit} remaining
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm">
              <h2 className="mb-3 flex items-center gap-2 font-serif text-lg font-bold text-[#3B2314]">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                Recent Verified Payments
              </h2>
              {data.recentPayments.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6E5648]">
                  No completed payments recorded yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.recentPayments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-[#E6DAC8] bg-white px-3.5 py-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#3B2314]">
                          Table {p.tableNumber} • {p.orderNumber}
                        </p>
                        <p className="text-[10px] text-[#6E5648]">
                          {formatPaymentMethod(p.method)} • {p.referenceId}
                        </p>
                      </div>
                      <span className="font-bold text-emerald-700">{formatPKR(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Order Cancellation & Refund Analytics Dashboard */}
          <div className="rounded-3xl border border-[#C9A227]/40 bg-[#FFFDF9] p-6 shadow-sm dark:bg-[#24160E]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E6DAC8] pb-3 dark:border-[#C9A227]/20">
              <div>
                <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  <XCircle className="h-5 w-5 text-rose-600" />
                  Order Cancellation &amp; Wastage Analytics
                </h2>
                <p className="text-xs text-[#6E5648] dark:text-[#CFC0B5]">
                  Track cancelled order value, refunds, wastage loss, top reasons, and shift/time patterns
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(
                  [
                    ['TODAY', 'Today'],
                    ['YESTERDAY', 'Yesterday'],
                    ['THIS_WEEK', 'This Week'],
                    ['THIS_MONTH', 'This Month'],
                    ['PREVIOUS_MONTH', 'Previous Month'],
                    ['THIS_YEAR', 'This Year'],
                    ['CUSTOM', 'Custom Range'],
                  ] as [DateFilterKey, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setCancelRange(key)}
                    className={`rounded-xl px-3 py-1.5 font-bold transition ${
                      cancelRange === key
                        ? 'bg-[#5C3620] text-[#E8D28A]'
                        : 'border border-[#D8CCBA] bg-white text-[#3B2314] hover:bg-[#FAF6F0] dark:border-[#C9A227]/30 dark:bg-[#1A100A] dark:text-[#FAF6F0]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {cancelRange === 'CUSTOM' && (
              <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-1.5 font-bold text-[#111111]"
                />
                <span>to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-1.5 font-bold text-[#111111]"
                />
              </div>
            )}

            {cancelAnalytics && (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">Cancelled Orders</p>
                    <p className="mt-1 font-serif text-xl font-bold text-rose-700 dark:text-rose-400">
                      {cancelAnalytics.totalCancelledOrders} / {cancelAnalytics.totalOrdersInRange}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">Cancellation Rate</p>
                    <p className="mt-1 font-serif text-xl font-bold text-[#3B2314] dark:text-[#E8D28A]">
                      {cancelAnalytics.cancellationPercentage}%
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">Cancelled Value</p>
                    <p className="mt-1 font-serif text-xl font-bold text-rose-700 dark:text-rose-400">
                      {formatPKR(cancelAnalytics.totalCancelledValue)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">Total Refunded</p>
                    <p className="mt-1 font-serif text-xl font-bold text-[#5C3620] dark:text-[#E8D28A]">
                      {formatPKR(cancelAnalytics.totalRefundedAmount)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">Cancel Fees Retained</p>
                    <p className="mt-1 font-serif text-xl font-bold text-emerald-700 dark:text-emerald-400">
                      {formatPKR(cancelAnalytics.totalCancellationCharges)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-3.5 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">Wastage Loss</p>
                    <p className="mt-1 font-serif text-xl font-bold text-amber-700 dark:text-amber-300">
                      {formatPKR(cancelAnalytics.wastageDueToCancellation)}
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-3 text-xs">
                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-4 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <h3 className="mb-2 font-bold text-[#3B2314] dark:text-[#E8D28A]">
                      Most Cancelled Items
                    </h3>
                    {cancelAnalytics.mostCancelledProducts.length === 0 ? (
                      <p className="text-[#6E5648] dark:text-[#CFC0B5]">No cancelled items in period.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {cancelAnalytics.mostCancelledProducts.map((p) => (
                          <div key={p.name} className="flex justify-between">
                            <span>{p.name} ({p.count}x)</span>
                            <strong>{formatPKR(p.value)}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-4 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <h3 className="mb-2 font-bold text-[#3B2314] dark:text-[#E8D28A]">
                      Most Common Reasons
                    </h3>
                    {cancelAnalytics.mostCommonReasons.length === 0 ? (
                      <p className="text-[#6E5648] dark:text-[#CFC0B5]">No reasons recorded in period.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {cancelAnalytics.mostCommonReasons.map((r) => (
                          <div key={r.reason} className="flex justify-between">
                            <span>{r.reason}</span>
                            <strong>{r.count}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-[#E6DAC8] bg-white p-4 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <h3 className="mb-2 font-bold text-[#3B2314] dark:text-[#E8D28A]">
                      By Time of Day &amp; Staff
                    </h3>
                    <div className="space-y-1">
                      {cancelAnalytics.byTimeOfDay.map((t) => (
                        <div key={t.slot} className="flex justify-between">
                          <span>{t.slot}</span>
                          <strong>{t.count}</strong>
                        </div>
                      ))}
                    </div>
                    {cancelAnalytics.byStaff.length > 0 && (
                      <div className="mt-3 border-t border-[#E6DAC8] pt-2 dark:border-[#C9A227]/20">
                        <p className="mb-1 font-bold text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                          Reviewed By Staff
                        </p>
                        {cancelAnalytics.byStaff.map((s) => (
                          <div key={s.staff} className="flex justify-between">
                            <span>{s.staff}</span>
                            <strong>{s.count}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </StaffShell>
  );
}
