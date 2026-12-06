'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { ThermalReceiptModal } from '@/components/ThermalReceiptModal';
import { getSocket } from '@/lib/socket-client';
import { formatPKR, formatPaymentMethod, formatTimeAgo } from '@/lib/format';
import type {
  CafeTable,
  CancellationReasonCode,
  MenuItem,
  Order,
  OrderCancellationRequest,
  PaymentMethod,
} from '@/lib/types';

interface TableWithOrder extends CafeTable {
  activeOrder: Order | null;
}

function playDing() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore audio errors
  }
}

export default function CashierPOSPage() {
  const [tables, setTables] = useState<TableWithOrder[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cancelRequests, setCancelRequests] = useState<OrderCancellationRequest[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [recentPaidTables, setRecentPaidTables] = useState<Record<number, Order>>({});
  const knownPaidIdsRef = useRef<Set<string> | null>(null);
  const flashTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  // Cancellation review modal / controls
  const [reviewTarget, setReviewTarget] = useState<OrderCancellationRequest | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [wastageDecision, setWastageDecision] = useState<'RELEASE_STOCK' | 'CONSUMED_WASTAGE'>('RELEASE_STOCK');
  const [cancellationCharge, setCancellationCharge] = useState<number>(0);
  const [refundMethod, setRefundMethod] = useState<'CASH' | 'EASYPAISA' | 'JAZZCASH' | 'BANK_TRANSFER' | 'RAAST'>('CASH');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Staff-initiated cancellation / sales return modal
  const [staffCancelOrder, setStaffCancelOrder] = useState<Order | null>(null);
  const [staffCancelReason, setStaffCancelReason] = useState<CancellationReasonCode>('OTHER');
  const [staffCancelNotes, setStaffCancelNotes] = useState('');
  const [staffCancelSubmitting, setStaffCancelSubmitting] = useState(false);

  // Walk-in POS Modal
  const [posOpen, setPosOpen] = useState(false);
  const [posTable, setPosTable] = useState(1);
  const [posCart, setPosCart] = useState<Record<string, number>>({});
  const [posSubmitting, setPosSubmitting] = useState(false);

  const flashTablePaid = useCallback((ord: Order) => {
    const tNum = ord.tableNumber;
    if (flashTimersRef.current[tNum]) {
      clearTimeout(flashTimersRef.current[tNum]);
    }
    setRecentPaidTables((prev) => ({ ...prev, [tNum]: ord }));
  }, []);

  const loadData = useCallback(async () => {
    const [tRes, oRes, mRes, cRes] = await Promise.all([
      fetch('/api/tables'),
      fetch('/api/orders'),
      fetch('/api/menu'),
      fetch('/api/cancellations'),
    ]);
    const tData = await tRes.json();
    const oData = await oRes.json();
    const mData = await mRes.json();
    const cData = cRes.ok ? await cRes.json() : { requests: [] };
    const fetchedOrders: Order[] = oData.orders || [];

    // Detect newly paid orders even during polling fallback
    const paidIds = new Set(
      fetchedOrders.filter((o) => o.paymentStatus === 'PAID').map((o) => o.id)
    );
    if (knownPaidIdsRef.current === null) {
      knownPaidIdsRef.current = paidIds;
    } else {
      for (const ord of fetchedOrders) {
        if (ord.paymentStatus === 'PAID' && !knownPaidIdsRef.current.has(ord.id)) {
          knownPaidIdsRef.current.add(ord.id);
          playDing();
          setToast(
            `✓ Table ${ord.tableNumber} Payment Completed via ${formatPaymentMethod(ord.paymentMethod)}!`
          );
          flashTablePaid(ord);
        }
      }
    }

    setTables(tData.tables || []);
    setOrders(fetchedOrders);
    setMenu(mData.items || []);
    setCancelRequests(cData.requests || []);
  }, [flashTablePaid]);

  useEffect(() => {
    void loadData();
    const socket = getSocket();
    socket.emit('join:role', 'cashier');

    const onOrderCreated = (newOrder: Order) => {
      playDing();
      setToast(`New Order ${newOrder.orderNumber} received from Table ${newOrder.tableNumber}!`);
      void loadData();
    };

    const onOrderUpdated = () => {
      void loadData();
    };

    const onPaymentCompleted = (payload: { message?: string; order?: Order }) => {
      playDing();
      if (payload.order) {
        knownPaidIdsRef.current?.add(payload.order.id);
        flashTablePaid(payload.order);
      }
      setToast(
        payload.message ||
          `✓ Table ${payload.order?.tableNumber} Payment Completed!`
      );
      void loadData();
    };

    const onTableUpdated = () => {
      void loadData();
    };

    const onItemsAdded = (payload: { message?: string; addedAmount?: number; order?: Order }) => {
      playDing();
      setToast(
        payload.message ||
          `+ Additional items added to Table ${payload.order?.tableNumber} (${payload.order?.orderNumber})`
      );
      void loadData();
    };

    const onCancelRequested = (payload: { message?: string }) => {
      playDing();
      setToast(payload?.message || '⚠️ New Order Cancellation Request received!');
      void loadData();
    };

    const onCancelResolved = (payload: { message?: string }) => {
      playDing();
      setToast(payload?.message || 'Cancellation request resolved.');
      void loadData();
    };

    socket.on('order:created', onOrderCreated);
    socket.on('order:updated', onOrderUpdated);
    socket.on('order:items-added', onItemsAdded);
    socket.on('payment:completed', onPaymentCompleted);
    socket.on('table:updated', onTableUpdated);
    socket.on('order:cancellation-requested', onCancelRequested);
    socket.on('order:cancellation-resolved', onCancelResolved);

    // Fallback polling for serverless hosts (e.g. Vercel) where WebSockets aren't running
    const poll = setInterval(() => {
      if (!socket.connected) {
        void loadData();
      }
    }, 3000);

    return () => {
      clearInterval(poll);
      Object.values(flashTimersRef.current).forEach((t) => clearTimeout(t));
      socket.off('order:created', onOrderCreated);
      socket.off('order:updated', onOrderUpdated);
      socket.off('order:items-added', onItemsAdded);
      socket.off('payment:completed', onPaymentCompleted);
      socket.off('table:updated', onTableUpdated);
      socket.off('order:cancellation-requested', onCancelRequested);
      socket.off('order:cancellation-resolved', onCancelResolved);
    };
  }, [loadData, flashTablePaid]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const markPaid = async (orderId: string, method: PaymentMethod) => {
    const res = await fetch('/api/payments/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId,
        method,
        source: 'CASHIER',
        accountOrPhone: method === 'CASH' ? 'Counter Cash' : 'POS Verified',
      }),
    });
    if (res.ok) {
      playDing();
      await loadData();
    }
  };

  const updateStatus = async (orderId: string, status: Order['status']) => {
    await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    await loadData();
  };

  const toggleCloseBill = async (orderId: string, closeNow: boolean) => {
    await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isSettledClosed: closeNow }),
    });
    setToast(closeNow ? 'Bill closed — additional ordering disabled.' : 'Bill reopened for additional items.');
    await loadData();
  };

  const resetTable = async (tableNumber: number) => {
    await fetch(`/api/tables/${tableNumber}/reset`, { method: 'POST' });
    await loadData();
  };

  const submitWalkInOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const items = Object.entries(posCart)
      .filter(([, qty]) => qty > 0)
      .map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
    if (items.length === 0) return;

    setPosSubmitting(true);
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableNumber: posTable,
        customerName: `Table ${posTable} (Counter POS)`,
        orderType: 'DINE_IN',
        items,
      }),
    });
    setPosSubmitting(false);
    if (res.ok) {
      setPosCart({});
      setPosOpen(false);
      await loadData();
    }
  };

  const openReviewModal = (req: OrderCancellationRequest, decision: 'APPROVE' | 'REJECT') => {
    const ord = orders.find((o) => o.id === req.orderId);
    setReviewTarget(req);
    setReviewDecision(decision);
    setWastageDecision(
      req.kitchenPrepStatus === 'ALREADY_STARTED' ? 'CONSUMED_WASTAGE' : 'RELEASE_STOCK'
    );
    setCancellationCharge(0);
    setRefundMethod(
      ord?.paymentMethod === 'EASYPAISA' ||
        ord?.paymentMethod === 'JAZZCASH' ||
        ord?.paymentMethod === 'BANK_TRANSFER'
        ? ord.paymentMethod
        : 'CASH'
    );
    setReviewNote('');
  };

  const submitCancellationReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewSubmitting(true);
    try {
      const res = await fetch('/api/cancellations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: reviewDecision,
          requestId: reviewTarget.id,
          wastageDecision: reviewDecision === 'APPROVE' ? wastageDecision : undefined,
          cancellationCharge: reviewDecision === 'APPROVE' ? cancellationCharge : 0,
          refundMethod: reviewDecision === 'APPROVE' ? refundMethod : undefined,
          rejectionReason:
            reviewDecision === 'REJECT'
              ? reviewNote.trim() || 'Rejected by Cashier/Manager'
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || 'Could not process cancellation review.');
      } else {
        playDing();
        setToast(
          reviewDecision === 'APPROVE'
            ? `✓ Cancellation approved for ${reviewTarget.orderNumber} & financial ledger reconciled!`
            : `Cancellation request rejected for ${reviewTarget.orderNumber}.`
        );
        setReviewTarget(null);
        await loadData();
      }
    } finally {
      setReviewSubmitting(false);
    }
  };

  const submitStaffCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffCancelOrder) return;
    setStaffCancelSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${staffCancelOrder.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: 'FULL_ORDER',
          reasonCode: staffCancelReason,
          reasonDetails: staffCancelNotes.trim() || 'Initiated from Cashier POS',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(data.error || 'Failed to submit cancellation.');
      } else {
        setToast(
          data.autoApproved
            ? `Order ${staffCancelOrder.orderNumber} cancelled immediately.`
            : `Cancellation request queued for ${staffCancelOrder.orderNumber}.`
        );
        setStaffCancelOrder(null);
        setStaffCancelNotes('');
        await loadData();
      }
    } finally {
      setStaffCancelSubmitting(false);
    }
  };

  const paidOrdersCount = orders.filter((o) => o.paymentStatus === 'PAID').length;
  const activeCount = tables.filter((t) => t.status !== 'AVAILABLE').length;
  const pendingCancels = cancelRequests.filter((r) => r.status === 'PENDING_REVIEW');

  return (
    <StaffShell
      title="Cashier POS & 15-Table Live Floor"
      subtitle="Paid tables stay green until Cashier verifies payment and clicks Clear"
      allowedRoles={['OWNER', 'CASHIER']}
    >
      {/* Live Celebration Toast */}
      {toast && (
        <div className="mb-5 flex items-center justify-between rounded-2xl border-2 border-emerald-500 bg-emerald-50 px-4 py-3 text-emerald-950 shadow-lg dark:bg-emerald-950/90 dark:text-emerald-100">
          <div className="flex items-center gap-2.5">
            <Bell className="h-5 w-5 text-emerald-600 dark:text-emerald-400 animate-bounce" />
            <span className="text-sm font-bold">{toast}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-xs font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Top Action Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <div className="rounded-xl border border-[#E3D7C5] bg-white px-4 py-2 text-xs dark:border-[#C9A227]/30 dark:bg-[#2B1B12]">
            <span className="text-[#6E5648] dark:text-[#D7C8BD]">Active Tables: </span>
            <strong className="text-[#3B2314] dark:text-[#FAF6F0]">{activeCount} / 15</strong>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs dark:border-emerald-500/40 dark:bg-emerald-950/60">
            <span className="text-emerald-800 dark:text-emerald-200">Paid Orders (Green Tick): </span>
            <strong className="text-emerald-700 dark:text-emerald-400">{paidOrdersCount}</strong>
          </div>
          {pendingCancels.length > 0 && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs dark:border-rose-500/40 dark:bg-rose-950/70">
              <span className="text-rose-800 dark:text-rose-200">Pending Cancellations: </span>
              <strong className="text-rose-700 dark:text-rose-300 animate-pulse">
                {pendingCancels.length}
              </strong>
            </div>
          )}
        </div>

        <button
          onClick={() => setPosOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#5C3620] px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-[#3B2314] transition"
        >
          <Plus className="h-4 w-4 text-[#E8D28A]" />
          New Counter / Walk-In Order
        </button>
      </div>

      {/* Pending Cancellation & Refund Approval Queue */}
      {pendingCancels.length > 0 && (
        <section className="mb-8 rounded-3xl border-2 border-rose-500/70 bg-rose-50/90 p-5 shadow-md dark:bg-rose-950/35 dark:text-rose-100">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              <h2 className="font-serif text-lg font-bold text-rose-900 dark:text-rose-100">
                Cancellation &amp; Refund Approval Queue ({pendingCancels.length})
              </h2>
            </div>
            <span className="rounded-full bg-rose-700 px-3 py-0.5 text-[11px] font-bold text-white">
              Financial Reconciliation Guard
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {pendingCancels.map((req) => {
              const ord = orders.find((o) => o.id === req.orderId);
              const paid = ord?.paidAmount ?? (ord?.paymentStatus === 'PAID' ? ord?.total || 0 : 0);
              return (
                <div
                  key={req.id}
                  className="rounded-2xl border border-rose-300 bg-white p-4 text-xs shadow-sm dark:border-rose-500/40 dark:bg-[#24160E]"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-rose-100 pb-2 dark:border-rose-500/20">
                    <div>
                      <p className="font-mono font-bold text-[#3B2314] dark:text-[#FAF6F0]">
                        {req.orderNumber} • Table {req.tableNumber} • {req.scope === 'ITEM_LEVEL' ? 'Item Cancel' : 'Full Order'}
                      </p>
                      <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                        Reason: <strong>{req.reasonLabel}</strong> • Status: {req.orderStatusAtRequest} •{' '}
                        {formatTimeAgo(req.requestedAt)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        req.kitchenPrepStatus === 'NOT_STARTED'
                          ? 'bg-emerald-100 text-emerald-900'
                          : req.kitchenPrepStatus === 'ALREADY_STARTED'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-neutral-200 text-neutral-800'
                      }`}
                    >
                      KDS: {req.kitchenPrepStatus.replaceAll('_', ' ')}
                    </span>
                  </div>

                  <div className="mt-2 space-y-1 text-[11px]">
                    <p className="text-[#3B2314] dark:text-[#EFE3D8]">
                      <strong>Items:</strong>{' '}
                      {req.scope === 'ITEM_LEVEL' && req.targetItemName
                        ? `${req.targetQuantity || 1}x ${req.targetItemName}`
                        : [...req.itemsPreparedNames, ...req.itemsNotPreparedNames].join(', ') || 'All active items'}
                    </p>
                    <p className="text-[#5C3620] dark:text-[#E8D28A]">
                      <strong>Cancel Value:</strong> {formatPKR(req.cancelledAmount)} •{' '}
                      <strong>Paid So Far:</strong> {formatPKR(paid)}
                    </p>
                    {req.reasonDetails && (
                      <p className="italic text-[#6E5648] dark:text-[#CFC0B5]">
                        “{req.reasonDetails}”
                      </p>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => openReviewModal(req, 'APPROVE')}
                      className="rounded-xl bg-emerald-600 py-2 font-bold text-white hover:bg-emerald-700"
                    >
                      Approve &amp; Reconcile
                    </button>
                    <button
                      onClick={() => openReviewModal(req, 'REJECT')}
                      className="rounded-xl border border-rose-400 bg-white py-2 font-bold text-rose-700 hover:bg-rose-50 dark:bg-[#1A100A] dark:text-rose-300"
                    >
                      Reject Request
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 15-Table Live Grid */}
      <section className="mb-8">
        <h2 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#E8D28A]">
          15-Table Live Floor Status
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {tables.map((table) => {
            const flashedOrd = recentPaidTables[table.tableNumber];
            const ord = table.activeOrder || flashedOrd || null;
            const isFlashingPaid = Boolean(flashedOrd && !table.activeOrder);
            const isPaid = isFlashingPaid || ord?.paymentStatus === 'PAID';
            const isCashPending = ord?.paymentStatus === 'PENDING_VERIFICATION';
            const isOccupied = Boolean(
              !isPaid && (table.activeOrder || (table.status !== 'AVAILABLE' && table.status !== 'PAID'))
            );

            return (
              <div
                key={table.tableNumber}
                className={`relative flex flex-col justify-between rounded-2xl border-2 p-3.5 transition shadow-sm ${
                  isPaid
                    ? 'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/70'
                    : isCashPending
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/60'
                    : isOccupied
                    ? 'border-[#5C3620]/60 bg-[#FFFDF9] dark:border-[#E8D28A]/60 dark:bg-[#352116]'
                    : 'border-[#E6DAC8] bg-white/80 dark:border-[#C9A227]/20 dark:bg-[#2B1B12]'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-serif text-base font-bold text-[#3B2314] dark:text-[#FAF6F0]">
                      Table {table.tableNumber}
                    </p>
                    <p className="text-[10px] text-[#6E5648] dark:text-[#C4AEA0]">{table.capacity} Seats</p>
                  </div>

                  {isPaid ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow animate-pulse">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      PAID ✓
                    </span>
                  ) : isCashPending ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                      CASH DUE
                    </span>
                  ) : isOccupied ? (
                    <span className="rounded-full bg-[#5C3620] px-2 py-0.5 text-[10px] font-bold text-[#E8D28A]">
                      {ord?.status || 'ACTIVE'}
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#FAF6F0] px-2 py-0.5 text-[10px] font-semibold text-[#8A7366] dark:bg-[#1A100A] dark:text-[#D7C8BD]">
                      Available
                    </span>
                  )}
                </div>

                {ord ? (
                  <div className="mt-3 space-y-2 border-t border-black/10 pt-2 dark:border-white/10">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-[#3B2314] dark:text-[#FAF6F0]">{ord.orderNumber}</span>
                      <span className="font-bold text-[#5C3620] dark:text-[#E8D28A]">{formatPKR(ord.total)}</span>
                    </div>

                    {isPaid ? (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                          ✓ Paid ({formatPaymentMethod(ord.paymentMethod)}) — Verify &amp; Clear
                        </p>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => setReceiptOrder(ord)}
                            className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-white border border-emerald-300 py-1 text-[10px] font-bold text-emerald-900 hover:bg-emerald-100"
                          >
                            <Printer className="h-3 w-3" />
                            Receipt
                          </button>
                          <button
                            onClick={() => {
                              setRecentPaidTables((prev) => {
                                const next = { ...prev };
                                delete next[table.tableNumber];
                                return next;
                              });
                              void resetTable(table.tableNumber);
                            }}
                            className="flex items-center justify-center gap-1 rounded-lg bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-800"
                            title="Clear Table Now"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Clear
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => markPaid(ord.id, 'CASH')}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 transition"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isCashPending ? 'Confirm Cash ✓' : 'Mark Paid ✓'}
                        </button>
                        <button
                          onClick={() => resetTable(table.tableNumber)}
                          className="rounded-lg border border-[#D8CCBA] bg-white px-2 py-1.5 text-[10px] font-bold text-[#3B2314] hover:bg-neutral-100 dark:border-white/20 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                          title="Reset Table to Available"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="mt-4 text-[11px] text-[#968074] dark:text-[#B0988A]">Ready for QR scan</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Orders Ledger */}
      <section className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
            Live Orders &amp; Payment Verification
          </h2>
          <span className="text-xs text-[#6E5648] dark:text-[#D7C8BD]">{orders.length} total orders</span>
        </div>

        {orders.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#6E5648] dark:text-[#D7C8BD]">
            No orders yet. Scan a Table QR code or create a Counter POS order!
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                  ord.status === 'CANCELLED'
                    ? 'border-rose-300 bg-rose-50/60 dark:border-rose-500/40 dark:bg-rose-950/35'
                    : ord.cancellationStatus === 'CANCELLATION_REQUESTED'
                    ? 'border-amber-400 bg-amber-50/80 ring-2 ring-amber-400/50 dark:border-amber-500/50 dark:bg-amber-950/40'
                    : ord.paymentStatus === 'PAID'
                    ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-500/40 dark:bg-emerald-950/35'
                    : ord.paymentStatus === 'PENDING_VERIFICATION'
                    ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-950/35'
                    : 'border-[#E6DAC8] bg-white dark:border-[#C9A227]/25 dark:bg-[#2B1B12]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-[#5C3620] px-2.5 py-0.5 text-xs font-bold text-[#E8D28A]">
                      Table {ord.tableNumber}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#3B2314] dark:text-[#FAF6F0]">
                      {ord.orderNumber}
                    </span>
                    <span className="text-xs text-[#6E5648] dark:text-[#D7C8BD]">• {ord.customerName}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#876D5E] dark:text-[#C4AEA0]">
                      <Clock className="h-3 w-3" /> {formatTimeAgo(ord.createdAt)}
                    </span>
                  </div>

                  <p className="text-xs text-[#543F33] dark:text-[#EBE0D6]">
                    {ord.items.map((i) => `${i.quantity}x ${i.name}${(i.batchNumber || 1) > 1 ? ` [Tkt #${i.batchNumber}]` : ''}`).join(', ')}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-sm font-bold text-[#5C3620] dark:text-[#E8D28A]">{formatPKR(ord.total)}</span>
                    {(ord.paidAmount || 0) > 0 && (ord.remainingBalance ?? 0) > 0 && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-950">
                        Paid: {formatPKR(ord.paidAmount || 0)} • Balance Due: {formatPKR(ord.remainingBalance ?? 0)}
                      </span>
                    )}
                    {ord.status === 'CANCELLED' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <XCircle className="h-3.5 w-3.5" />
                        CANCELLED
                        {ord.refundedAmount ? ` • Refunded ${formatPKR(ord.refundedAmount)}` : ''}
                      </span>
                    ) : ord.paymentStatus === 'PAID' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Payment Complete ({formatPaymentMethod(ord.paymentMethod)})
                      </span>
                    ) : ord.paymentStatus === 'REFUNDED' ? (
                      <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Refunded ({formatPKR(ord.refundedAmount || 0)})
                      </span>
                    ) : ord.paymentStatus === 'PARTIAL' ? (
                      <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Partial Paid — Balance Due ({formatPKR(ord.remainingBalance ?? ord.total)})
                      </span>
                    ) : ord.paymentStatus === 'CREDIT' ? (
                      <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Credit Sale (Udhaar — Added to A/R)
                      </span>
                    ) : ord.paymentStatus === 'PENDING_VERIFICATION' ? (
                      <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        Customer Paying Cash at Counter — Verify!
                      </span>
                    ) : (
                      <span className="rounded-full bg-neutral-200 px-2.5 py-0.5 text-[11px] font-semibold text-neutral-700 dark:bg-[#422A1C] dark:text-[#FAF6F0]">
                        Unpaid • {ord.status}
                      </span>
                    )}
                    {ord.paymentReference && (
                      <span className="font-mono text-[10px] text-[#6E5648] dark:text-[#C4AEA0]">
                        Ref: {ord.paymentReference}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ord.status !== 'COMPLETED' && ord.status !== 'CANCELLED' && (
                    <button
                      onClick={() => updateStatus(ord.id, 'COMPLETED')}
                      className="rounded-xl border border-[#D8CCBA] bg-[#FAF6F0] px-3 py-1.5 text-xs font-bold text-[#3B2314] hover:border-[#5C3620]"
                    >
                      Mark Completed
                    </button>
                  )}

                  {ord.paymentStatus === 'PAID' && (
                    <button
                      onClick={() => toggleCloseBill(ord.id, !ord.isSettledClosed)}
                      className="rounded-xl border border-[#D8CCBA] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#3B2314] hover:border-[#5C3620]"
                    >
                      {ord.isSettledClosed ? 'Reopen for Additions' : 'Close Bill'}
                    </button>
                  )}

                  {ord.paymentStatus !== 'PAID' && ord.status !== 'CANCELLED' && (
                    <>
                      <button
                        onClick={() => markPaid(ord.id, 'CASH')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Cash Paid ✓
                      </button>
                      <button
                        onClick={() => markPaid(ord.id, 'EASYPAISA')}
                        className="rounded-xl border border-emerald-500 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50"
                      >
                        Easypaisa ✓
                      </button>
                      <button
                        onClick={() => markPaid(ord.id, 'JAZZCASH')}
                        className="rounded-xl border border-rose-500 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                      >
                        JazzCash ✓
                      </button>
                      {ord.paymentStatus !== 'CREDIT' && (
                        <button
                          onClick={() => markPaid(ord.id, 'CREDIT')}
                          className="rounded-xl border border-amber-500 bg-white px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-50"
                        >
                          Credit (Udhaar)
                        </button>
                      )}
                    </>
                  )}

                  {ord.status !== 'CANCELLED' && ord.cancellationStatus !== 'CANCELLATION_REQUESTED' && (
                    <button
                      onClick={() => setStaffCancelOrder(ord)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-400 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 dark:bg-[#1A100A] dark:text-rose-300"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {ord.status === 'COMPLETED' ? 'Sales Return' : 'Cancel'}
                    </button>
                  )}

                  <button
                    onClick={() => setReceiptOrder(ord)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#3B2314] px-3 py-1.5 text-xs font-bold text-[#E8D28A] hover:bg-[#5C3620]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    80mm Receipt
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Walk-In POS Modal */}
      {posOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-[#C9A227]/40 bg-[#FFFDF9] p-6 text-[#24140B] shadow-2xl dark:bg-[#24160E] dark:text-[#FAF6F0] dark:border-[#C9A227]/35">
            <div className="mb-4 flex items-center justify-between border-b border-[#E5DAC8] pb-3 dark:border-[#C9A227]/25">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
                <h3 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  Walk-In / Counter Order
                </h3>
              </div>
              <button
                onClick={() => setPosOpen(false)}
                className="rounded-lg p-1 text-[#6E5648] hover:bg-black/10 dark:text-[#E8D28A] dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitWalkInOrder} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#3B2314] dark:text-[#E8D28A]">
                  Assign Table (1–15)
                </label>
                <select
                  value={posTable}
                  onChange={(e) => setPosTable(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-sm font-semibold text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                >
                  {Array.from({ length: 15 }, (_, i) => i + 1).map((t) => (
                    <option key={t} value={t}>
                      Table {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {menu.map((item) => {
                  const qty = posCart[item.id] || 0;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-[#E6DAC8] bg-[#FAF6F0] px-3 py-2 dark:border-[#C9A227]/25 dark:bg-[#1A100A]"
                    >
                      <div>
                        <p className="text-xs font-bold text-[#3B2314] dark:text-[#FAF6F0]">{item.name}</p>
                        <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">{formatPKR(item.price)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPosCart((p) => ({ ...p, [item.id]: Math.max(0, (p[item.id] || 0) - 1) }))
                          }
                          className="h-7 w-7 rounded-lg border border-[#D8CCBA] bg-white text-xs font-bold text-[#111111] dark:border-[#C9A227]/35 dark:bg-[#2B1B12] dark:text-[#FAF6F0]"
                        >
                          -
                        </button>
                        <span className="w-6 text-center text-xs font-extrabold text-[#111111] dark:text-[#FAF6F0]">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPosCart((p) => ({ ...p, [item.id]: (p[item.id] || 0) + 1 }))
                          }
                          className="h-7 w-7 rounded-lg bg-[#5C3620] text-xs font-bold text-white hover:bg-[#3B2314]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={posSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#5C3620] py-3 text-sm font-bold text-white hover:bg-[#3B2314]"
              >
                <Sparkles className="h-4 w-4 text-[#E8D28A]" />
                {posSubmitting ? 'Creating...' : 'Send Order to Kitchen & Cashier'}
              </button>
            </form>
          </div>
        </div>
      )}

      <ThermalReceiptModal
        order={receiptOrder}
        onClose={() => setReceiptOrder(null)}
      />

      {/* Cancellation Review & Refund Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-[#C9A227]/45 bg-[#FFFDF9] p-6 text-[#24140B] shadow-2xl dark:bg-[#24160E] dark:text-[#FAF6F0]">
            <div className="mb-3 flex items-center justify-between border-b border-[#E5DAC8] pb-3 dark:border-[#C9A227]/25">
              <h3 className="font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                {reviewDecision === 'APPROVE'
                  ? `Approve & Reconcile ${reviewTarget.orderNumber}`
                  : `Reject Cancellation ${reviewTarget.orderNumber}`}
              </h3>
              <button
                onClick={() => setReviewTarget(null)}
                className="rounded-lg p-1 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={submitCancellationReview} className="space-y-3 text-xs">
              <div className="rounded-xl bg-[#FAF6F0] p-3 dark:bg-[#1A100A]">
                <p>
                  <strong>Table {reviewTarget.tableNumber}</strong> • {reviewTarget.orderStatusAtRequest} • KDS:{' '}
                  <strong>{reviewTarget.kitchenPrepStatus.replaceAll('_', ' ')}</strong>
                </p>
                <p className="mt-1 text-[#6E5648] dark:text-[#CFC0B5]">
                  Cancel Value: {formatPKR(reviewTarget.cancelledAmount)} • Paid Before Cancel:{' '}
                  {formatPKR(reviewTarget.paidBeforeCancel)}
                </p>
              </div>

              {reviewDecision === 'APPROVE' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block font-bold">Inventory Handling</label>
                      <select
                        value={wastageDecision}
                        onChange={(e) =>
                          setWastageDecision(
                            e.target.value as 'RELEASE_STOCK' | 'CONSUMED_WASTAGE'
                          )
                        }
                        className="w-full rounded-xl border border-[#D8CCBA] bg-white px-2.5 py-2 font-semibold text-[#111111] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                      >
                        <option value="RELEASE_STOCK">Release Stock (Not Prepared)</option>
                        <option value="CONSUMED_WASTAGE">Record Wastage (Already Prepped)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-bold">Cancellation Charge (PKR)</label>
                      <input
                        type="number"
                        min={0}
                        value={cancellationCharge}
                        onChange={(e) => setCancellationCharge(Number(e.target.value))}
                        className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-bold text-[#111111] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                      />
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                    Net Refund to Customer:{' '}
                    {formatPKR(
                      Math.max(
                        0,
                        Math.min(reviewTarget.paidBeforeCancel, reviewTarget.cancelledAmount) -
                          cancellationCharge
                      )
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">Refund Method</label>
                    <select
                      value={refundMethod}
                      onChange={(e) =>
                        setRefundMethod(
                          e.target.value as 'CASH' | 'EASYPAISA' | 'JAZZCASH' | 'BANK_TRANSFER' | 'RAAST'
                        )
                      }
                      className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-semibold text-[#111111] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                    >
                      <option value="CASH">Cash Counter Refund</option>
                      <option value="EASYPAISA">Easypaisa Refund</option>
                      <option value="JAZZCASH">JazzCash Refund</option>
                      <option value="RAAST">Raast Refund</option>
                      <option value="BANK_TRANSFER">Meezan Bank Transfer</option>
                    </select>
                  </div>
                </>
              )}

              {reviewDecision === 'REJECT' && (
                <div>
                  <label className="mb-1 block font-bold">Rejection Reason</label>
                  <textarea
                    rows={2}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Explain why cancellation was declined..."
                    className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-[#111111] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="rounded-xl border border-[#D8CCBA] bg-white py-2.5 font-bold text-[#3B2314] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className={`rounded-xl py-2.5 font-bold text-white ${
                    reviewDecision === 'APPROVE'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-700 hover:bg-rose-800'
                  }`}
                >
                  {reviewSubmitting
                    ? 'Processing...'
                    : reviewDecision === 'APPROVE'
                    ? 'Approve & Post Ledger'
                    : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cashier / Staff Initiated Cancellation / Sales Return Modal */}
      {staffCancelOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-[#C9A227]/45 bg-[#FFFDF9] p-6 text-[#24140B] shadow-2xl dark:bg-[#24160E] dark:text-[#FAF6F0]">
            <div className="mb-3 flex items-center justify-between border-b border-[#E5DAC8] pb-3 dark:border-[#C9A227]/25">
              <h3 className="font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                {staffCancelOrder.status === 'COMPLETED'
                  ? `Sales Return / Refund (${staffCancelOrder.orderNumber})`
                  : `Cancel Order (${staffCancelOrder.orderNumber})`}
              </h3>
              <button
                onClick={() => setStaffCancelOrder(null)}
                className="rounded-lg p-1 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={submitStaffCancelOrder} className="space-y-3 text-xs">
              <p className="text-[#6E5648] dark:text-[#CFC0B5]">
                {staffCancelOrder.status === 'COMPLETED'
                  ? 'Completed orders preserve original order history and require Manager approval for a Sales Return & Refund.'
                  : 'Submit cancellation through the centralized workflow (preserves audit trail & inventory accuracy).'}
              </p>
              <div>
                <label className="mb-1 block font-bold">Reason</label>
                <select
                  value={staffCancelReason}
                  onChange={(e) => setStaffCancelReason(e.target.value as CancellationReasonCode)}
                  className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-semibold text-[#111111] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                >
                  <option value="ORDERED_BY_MISTAKE">Ordered by Mistake</option>
                  <option value="CHANGED_MY_MIND">Changed My Mind</option>
                  <option value="ORDERED_WRONG_ITEMS">Ordered Wrong Items</option>
                  <option value="LONG_WAITING_TIME">Long Waiting Time</option>
                  <option value="DUPLICATE_ORDER">Duplicate Order</option>
                  <option value="OTHER">Other / Complaint</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={staffCancelNotes}
                onChange={(e) => setStaffCancelNotes(e.target.value)}
                placeholder="Reason details or customer complaint..."
                className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-[#111111] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStaffCancelOrder(null)}
                  className="rounded-xl border border-[#D8CCBA] bg-white py-2.5 font-bold text-[#3B2314] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                >
                  Keep Order
                </button>
                <button
                  type="submit"
                  disabled={staffCancelSubmitting}
                  className="rounded-xl bg-rose-700 py-2.5 font-bold text-white hover:bg-rose-800"
                >
                  {staffCancelSubmitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
