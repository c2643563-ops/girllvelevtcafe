'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  PlusCircle,
  Printer,
  Sparkles,
  UtensilsCrossed,
  ArrowLeft,
} from 'lucide-react';
import type { Order, OrderItemStatus } from '@/lib/types';
import { getSocket } from '@/lib/socket-client';
import { formatPKR } from '@/lib/format';
import { PaymentGatewayPanel } from '@/components/PaymentGatewayPanel';
import { ThermalReceiptModal } from '@/components/ThermalReceiptModal';
import { ThemeToggle } from '@/components/ThemeToggle';

const STEPS = [
  { key: 'PENDING', label: 'Order Placed', desc: 'Received at Kitchen & Cashier' },
  { key: 'PREPARING', label: 'In Kitchen', desc: 'Chefs are preparing your meal' },
  { key: 'READY', label: 'Ready / Served', desc: 'Served to your table' },
  { key: 'COMPLETED', label: 'Completed', desc: 'Order completed — settle bill' },
];

function formatItemStatusBadge(st?: OrderItemStatus) {
  switch (st) {
    case 'PREPARING':
      return { label: 'In Kitchen', cls: 'bg-amber-100 text-amber-900 border-amber-300' };
    case 'READY':
      return { label: 'Ready', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
    case 'SERVED':
      return { label: 'Served', cls: 'bg-[#3B2314] text-[#E8D28A] border-[#C9A227]/40' };
    case 'CANCELLED':
      return { label: 'Cancelled', cls: 'bg-rose-100 text-rose-800 border-rose-300' };
    case 'PENDING':
    default:
      return { label: 'Pending', cls: 'bg-neutral-100 text-neutral-700 border-neutral-300' };
  }
}

export default function OrderTrackerPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [showReceipt, setShowReceipt] = useState(false);

  useEffect(() => {
    fetch(`/api/orders/${orderId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.order) setOrder(d.order);
      })
      .finally(() => setLoading(false));

    const socket = getSocket();
    socket.emit('join:order', orderId);

    const handleUpdate = (updated: Order) => {
      if (updated.id === orderId) {
        setOrder(updated);
      }
    };

    const handleItemsAdded = (payload: { order?: Order }) => {
      if (payload?.order && payload.order.id === orderId) {
        setOrder(payload.order);
      }
    };

    socket.on('order:updated', handleUpdate);
    socket.on('order:items-added', handleItemsAdded);

    const poll = setInterval(() => {
      if (!socket.connected) {
        fetch(`/api/orders/${orderId}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.order) setOrder(d.order);
          })
          .catch(() => {});
      }
    }, 3000);

    return () => {
      clearInterval(poll);
      socket.off('order:updated', handleUpdate);
      socket.off('order:items-added', handleItemsAdded);
    };
  }, [orderId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF6F0] text-[#3B2314]">
        <div className="text-center space-y-2">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#5C3620] border-t-transparent" />
          <p className="font-serif text-lg">Loading your live order...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF6F0] p-6">
        <div className="max-w-md rounded-3xl border border-[#E3D7C5] bg-white p-8 text-center shadow-lg">
          <h1 className="font-serif text-2xl font-bold text-[#3B2314]">Order Not Found</h1>
          <p className="mt-2 text-sm text-[#6E5648]">
            This order reference could not be located.
          </p>
          <Link
            href="/menu?table=1"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#5C3620] px-5 py-2.5 text-sm font-bold text-white"
          >
            Back to Menu
          </Link>
        </div>
      </div>
    );
  }

  const activeStepIdx = Math.max(
    0,
    STEPS.findIndex((s) => s.key === order.status)
  );

  const paidAmount =
    typeof order.paidAmount === 'number'
      ? order.paidAmount
      : order.paymentStatus === 'PAID'
      ? order.total
      : 0;
  const remainingBalance = Math.max(0, order.total - paidAmount);
  const canAddMoreItems = order.status !== 'CANCELLED' && !order.isSettledClosed;

  // Group items by batch / kitchen ticket
  const batches = Array.from(
    new Set(order.items.map((i) => i.batchNumber || 1))
  ).sort((a, b) => a - b);

  return (
    <div className="min-h-screen bg-[#FAF6F0] pb-16 text-[#24140B] dark:bg-[#140C07] dark:text-[#FAF6F0] transition-colors">
      <header className="border-b border-[#C9A227]/30 bg-[#FFFDF9] dark:bg-[#1A100A] dark:border-[#C9A227]/20">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5">
          <Link
            href={`/menu?table=${order.tableNumber}${canAddMoreItems ? `&orderId=${order.id}` : ''}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C3620] dark:text-[#E8D28A] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Table {order.tableNumber} Menu
          </Link>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#C9A227]" />
            <span className="font-serif text-base font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Cafe Time
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowReceipt(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8CCBA] bg-[#FAF6F0] px-3 py-1.5 text-xs font-bold text-[#3B2314] dark:border-[#C9A227]/40 dark:bg-[#2B1B12] dark:text-[#E8D28A]"
            >
              <Printer className="h-3.5 w-3.5" />
              Receipt
            </button>
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        {/* Order Header Card */}
        <div className="rounded-3xl border border-[#C9A227]/40 bg-gradient-to-br from-[#3B2314] to-[#5C3620] p-6 text-[#FFFDF9] shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9A227] px-3 py-0.5 text-[11px] font-bold text-[#24140B]">
                <UtensilsCrossed className="h-3 w-3" />
                TABLE {order.tableNumber} • {order.orderNumber}
              </span>
              <h1 className="mt-2 font-serif text-2xl font-bold sm:text-3xl">
                {order.status === 'COMPLETED' || order.status === 'READY'
                  ? 'Your Cafe Time Order is Ready!'
                  : order.status === 'PREPARING'
                  ? 'Kitchen is Preparing Your Meal'
                  : 'Order Sent to Kitchen & Cashier'}
              </h1>
              <p className="mt-1 text-xs text-[#EFE3D8]">
                Guest: {order.customerName} • Real-time live status updates automatically
              </p>
            </div>

            <div className="rounded-2xl bg-black/25 px-4 py-3 text-right">
              <p className="text-[11px] uppercase tracking-wider text-[#E8D28A]">Consolidated Bill</p>
              <p className="font-serif text-2xl font-bold">{formatPKR(order.total)}</p>
              <div className="mt-1 flex flex-wrap justify-end gap-1.5">
                {paidAmount > 0 && (
                  <span className="rounded-full bg-emerald-600/90 px-2 py-0.5 text-[10px] font-bold text-white">
                    Paid: {formatPKR(paidAmount)}
                  </span>
                )}
                {remainingBalance > 0 ? (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-[#24140B]">
                    Due: {formatPKR(remainingBalance)}
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                    ✓ PAID IN FULL
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Live Stepper */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STEPS.map((step, idx) => {
              const done = idx <= activeStepIdx;
              return (
                <div
                  key={step.key}
                  className={`rounded-2xl border p-3 transition ${
                    done
                      ? 'border-[#E8D28A] bg-white/15 text-white'
                      : 'border-white/10 bg-black/20 text-white/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 text-[#E8D28A]" />
                    ) : (
                      <Clock className="h-4 w-4" />
                    )}
                    <span className="text-xs font-bold">{step.label}</span>
                  </div>
                  <p className="mt-1 text-[10px] opacity-80">{step.desc}</p>
                </div>
              );
            })}
          </div>

          {/* Prominent + Add More Items Action */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8D28A]/30 bg-black/20 p-4">
            <div>
              <p className="text-sm font-bold text-[#E8D28A]">
                Want to order extra food, fries, or drinks?
              </p>
              <p className="text-xs text-[#EFE3D8]">
                {canAddMoreItems
                  ? `Add items straight to ${order.orderNumber} — no separate bill created.`
                  : 'This bill has been closed by the Cashier.'}
              </p>
            </div>
            {canAddMoreItems ? (
              <Link
                href={`/menu?table=${order.tableNumber}&orderId=${order.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C9A227] to-[#E8D28A] px-5 py-2.5 text-sm font-bold text-[#24140B] shadow-lg hover:opacity-95 transition"
              >
                <PlusCircle className="h-4 w-4" />
                + Add More Items
              </Link>
            ) : (
              <span className="rounded-xl bg-white/15 px-4 py-2 text-xs font-bold text-white/75">
                Bill Closed
              </span>
            )}
          </div>
        </div>

        {/* Pakistani Payment Gateway Page Section */}
        <PaymentGatewayPanel
          order={order}
          onPaymentComplete={(updated) => setOrder(updated)}
        />

        {/* Order Summary Grouped by Kitchen Tickets */}
        <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-6 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE5D5] pb-3 dark:border-[#C9A227]/20">
            <h3 className="flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              <ChefHat className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
              Order Items ({order.items.reduce((s, i) => s + i.quantity, 0)} total)
            </h3>
            {canAddMoreItems && (
              <Link
                href={`/menu?table=${order.tableNumber}&orderId=${order.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C3620] px-3.5 py-1.5 text-xs font-bold text-[#E8D28A] hover:bg-[#3B2314] transition"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                + Add More Items
              </Link>
            )}
          </div>

          <div className="space-y-5">
            {batches.map((batchNum) => {
              const batchItems = order.items.filter((i) => (i.batchNumber || 1) === batchNum);
              const ticket = (order.kitchenTickets || []).find((t) => t.ticketNumber === batchNum);
              const batchSubtotal = batchItems.reduce((s, i) => s + i.price * i.quantity, 0);
              return (
                <div
                  key={batchNum}
                  className={`rounded-2xl border p-4 ${
                    batchNum > 1
                      ? 'border-[#C9A227]/50 bg-[#FAF6F0]/80 dark:bg-[#1A100A]'
                      : 'border-[#E6DAC8] bg-white dark:border-[#C9A227]/20 dark:bg-[#1A100A]/60'
                  }`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#E6DAC8] pb-2 dark:border-[#C9A227]/20">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#5C3620] dark:text-[#E8D28A]">
                      {batchNum === 1
                        ? `Original Order • Ticket #1`
                        : `Additional Order • Ticket #${batchNum}`}
                    </span>
                    <div className="flex items-center gap-2 text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                      {ticket && (
                        <span>{new Date(ticket.createdAt).toLocaleTimeString('en-PK')}</span>
                      )}
                      <span className="font-bold text-[#3B2314] dark:text-[#E8D28A]">
                        {formatPKR(batchSubtotal)}
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-[#F2E9DB] dark:divide-[#C9A227]/15">
                    {batchItems.map((item) => {
                      const badge = formatItemStatusBadge(item.itemStatus);
                      return (
                        <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <div>
                            <div>
                              <span className="font-bold text-[#5C3620] dark:text-[#E8D28A]">
                                {item.quantity}x{' '}
                              </span>
                              <span className="font-semibold text-[#24140B] dark:text-[#FAF6F0]">
                                {item.name}
                              </span>
                              <span
                                className={`ml-2 inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                            </div>
                            {item.notes && (
                              <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                                Note: {item.notes}
                              </p>
                            )}
                          </div>
                          <span className="font-bold text-[#3B2314] dark:text-[#E8D28A]">
                            {formatPKR(item.price * item.quantity)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Consolidated Totals Breakdown */}
          <div className="mt-5 rounded-2xl border border-[#C9A227]/35 bg-[#FAF6F0] p-4 text-xs space-y-1.5 dark:bg-[#1A100A]">
            <div className="flex justify-between text-[#6E5648] dark:text-[#CFC0B5]">
              <span>Consolidated Grand Total ({order.orderNumber})</span>
              <span className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{formatPKR(order.total)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
              <span>Paid Amount</span>
              <span className="font-bold">{formatPKR(paidAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-[#E6DAC8] pt-1.5 font-serif text-base font-bold text-[#3B2314] dark:border-[#C9A227]/20 dark:text-[#E8D28A]">
              <span>Remaining Balance</span>
              <span>{formatPKR(remainingBalance)}</span>
            </div>
          </div>

          {order.notes && (
            <div className="mt-3 rounded-xl bg-[#FAF6F0] p-3 text-xs text-[#664F42] dark:bg-[#2B1B12] dark:text-[#D7C8BD]">
              <strong>Notes:</strong> {order.notes}
            </div>
          )}
        </div>
      </main>

      <ThermalReceiptModal
        order={showReceipt ? order : null}
        onClose={() => setShowReceipt(false)}
      />
    </div>
  );
}
