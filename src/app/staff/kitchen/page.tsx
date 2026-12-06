'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BellRing, CheckCircle2, ChefHat, Clock, Flame, Utensils, XCircle } from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { getSocket } from '@/lib/socket-client';
import { formatTimeAgo } from '@/lib/format';
import type {
  KitchenTicketBatch,
  Order,
  OrderCancellationRequest,
  OrderItem,
  OrderStatus,
} from '@/lib/types';

function playKitchenCancelChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore audio block
  }
}

interface KdsTicketCard {
  key: string;
  order: Order;
  ticket: KitchenTicketBatch;
  items: OrderItem[];
}

export default function KitchenDashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [cancelRequests, setCancelRequests] = useState<OrderCancellationRequest[]>([]);
  const [filter, setFilter] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [alertBanner, setAlertBanner] = useState<string | null>(null);
  const [confirmingReqId, setConfirmingReqId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    const [ordRes, canRes] = await Promise.all([
      fetch('/api/orders'),
      fetch('/api/cancellations'),
    ]);
    const ordData = await ordRes.json();
    setOrders(ordData.orders || []);
    if (canRes.ok) {
      const canData = await canRes.json();
      setCancelRequests(canData.requests || []);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
    const socket = getSocket();
    socket.emit('join:role', 'kitchen');

    const refresh = () => void loadOrders();
    const onItemsAdded = (payload: { message?: string }) => {
      if (payload?.message) {
        setAlertBanner(payload.message);
        setTimeout(() => setAlertBanner(null), 9000);
      }
      void loadOrders();
    };
    const onCancelRequested = (payload: { message?: string }) => {
      playKitchenCancelChime();
      setAlertBanner(
        payload?.message || 'CANCELLATION REQUESTED — Verify kitchen preparation status immediately!'
      );
      void loadOrders();
    };
    const onCancelResolved = (payload: { message?: string }) => {
      playKitchenCancelChime();
      setAlertBanner(
        payload?.message || 'Order cancellation resolved — check active kitchen tickets.'
      );
      setTimeout(() => setAlertBanner(null), 10000);
      void loadOrders();
    };

    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('order:items-added', onItemsAdded);
    socket.on('order:cancellation-requested', onCancelRequested);
    socket.on('order:cancellation-resolved', onCancelResolved);

    const poll = setInterval(() => {
      if (!socket.connected) void loadOrders();
    }, 3000);

    return () => {
      clearInterval(poll);
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
      socket.off('order:items-added', onItemsAdded);
      socket.off('order:cancellation-requested', onCancelRequested);
      socket.off('order:cancellation-resolved', onCancelResolved);
    };
  }, [loadOrders]);

  const confirmKitchenPrep = async (
    requestId: string,
    kitchenPrepStatus: 'NOT_STARTED' | 'ALREADY_STARTED'
  ) => {
    setConfirmingReqId(requestId);
    try {
      await fetch('/api/cancellations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CONFIRM_PREP',
          requestId,
          prepStatus: kitchenPrepStatus,
        }),
      });
      await loadOrders();
    } finally {
      setConfirmingReqId(null);
    }
  };

  const updateTicketStatus = async (orderId: string, ticketId: string, status: OrderStatus) => {
    await fetch(`/api/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, ticketId }),
    });
    await loadOrders();
  };

  // Build separate preparation tickets per batch (Original Ticket #1, Additional Ticket #2, #3...)
  const allTicketCards: KdsTicketCard[] = [];
  for (const ord of orders) {
    const tickets: KitchenTicketBatch[] =
      ord.kitchenTickets && ord.kitchenTickets.length > 0
        ? ord.kitchenTickets
        : [
            {
              id: `tkt-${ord.id}-1`,
              ticketNumber: 1,
              isAdditional: false,
              status: ord.status,
              notes: ord.notes,
              createdAt: ord.createdAt,
              updatedAt: ord.updatedAt,
            },
          ];

    for (const tkt of tickets) {
      const tktItems = ord.items.filter((item) =>
        item.ticketId ? item.ticketId === tkt.id : (item.batchNumber || 1) === tkt.ticketNumber
      );
      if (tktItems.length === 0) continue;
      allTicketCards.push({
        key: `${ord.id}-${tkt.id}`,
        order: ord,
        ticket: tkt,
        items: tktItems,
      });
    }
  }

  // Sort newest / active additional tickets prominently
  allTicketCards.sort(
    (a, b) => new Date(b.ticket.createdAt).getTime() - new Date(a.ticket.createdAt).getTime()
  );

  const displayed = allTicketCards.filter((card) => {
    if (filter === 'ACTIVE') {
      if (card.order.status === 'CANCELLED') return false;
      const activeItems = card.items.filter((i) => i.itemStatus !== 'CANCELLED');
      if (activeItems.length === 0) return false;
      return (
        card.ticket.status === 'PENDING' ||
        card.ticket.status === 'PREPARING' ||
        card.ticket.status === 'READY'
      );
    }
    return true;
  });

  const activeCount = allTicketCards.filter(
    (c) =>
      c.order.status !== 'CANCELLED' &&
      c.items.some((i) => i.itemStatus !== 'CANCELLED') &&
      ['PENDING', 'PREPARING', 'READY'].includes(c.ticket.status)
  ).length;

  const pendingKitchenCancelReqs = cancelRequests.filter((r) => r.status === 'PENDING_REVIEW');

  return (
    <StaffShell
      title="Kitchen Display System (KDS)"
      subtitle="Separate kitchen tickets per batch — original items never duplicated on additional orders"
      allowedRoles={['OWNER', 'CASHIER', 'KITCHEN']}
    >
      {alertBanner && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border-2 border-[#C9A227] bg-[#3B2314] px-5 py-3.5 text-sm font-bold text-[#E8D28A] shadow-xl">
          <div className="flex items-center gap-2.5">
            <BellRing className="h-5 w-5 animate-bounce text-[#E8D28A]" />
            <span>{alertBanner}</span>
          </div>
          <button
            onClick={() => setAlertBanner(null)}
            className="rounded-lg bg-white/10 px-2.5 py-1 text-xs text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Real-Time Kitchen Cancellation Alert Queue */}
      {pendingKitchenCancelReqs.length > 0 && (
        <div className="mb-6 rounded-3xl border-2 border-rose-500 bg-rose-50/90 p-5 shadow-lg dark:bg-rose-950/40 dark:text-rose-100">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-300" />
              <h2 className="font-serif text-lg font-bold text-rose-900 dark:text-rose-100">
                Urgent Cancellation Verification ({pendingKitchenCancelReqs.length})
              </h2>
            </div>
            <span className="rounded-full bg-rose-700 px-3 py-0.5 text-[11px] font-bold text-white">
              Verify Prep Status Now
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {pendingKitchenCancelReqs.map((req) => {
              const ord = orders.find((o) => o.id === req.orderId);
              const preparedItems = req.itemsPreparedNames || [];
              const unpreparedItems = req.itemsNotPreparedNames || [];
              return (
                <div
                  key={req.id}
                  className="rounded-2xl border border-rose-300 bg-white p-4 text-xs shadow-sm dark:border-rose-500/40 dark:bg-[#1A100A]"
                >
                  <div className="flex items-center justify-between border-b border-rose-100 pb-2 dark:border-rose-500/20">
                    <div>
                      <span className="font-mono font-bold text-rose-800 dark:text-rose-200">
                        {req.orderNumber} • Table {req.tableNumber}
                      </span>
                      <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                        Reason: <strong>{req.reasonLabel}</strong> • Requested{' '}
                        {formatTimeAgo(req.requestedAt)}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                      {req.kitchenPrepStatus === 'UNKNOWN'
                        ? 'Awaiting KDS'
                        : req.kitchenPrepStatus.replaceAll('_', ' ')}
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-xl bg-[#FAF6F0] p-2 dark:bg-[#24160E]">
                      <p className="font-bold text-emerald-700 dark:text-emerald-300">
                        Unprepared ({unpreparedItems.length})
                      </p>
                      <p className="text-[#5C3620] dark:text-[#EFE3D8]">
                        {unpreparedItems.join(', ') || 'None'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-2 dark:bg-amber-950/40">
                      <p className="font-bold text-amber-800 dark:text-amber-300">
                        Already Prepping ({preparedItems.length})
                      </p>
                      <p className="text-[#5C3620] dark:text-[#EFE3D8]">
                        {preparedItems.join(', ') ||
                          (ord?.status === 'PREPARING' ? 'Cooking in progress' : 'None')}
                      </p>
                    </div>
                  </div>

                  {req.kitchenPrepStatus === 'UNKNOWN' ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        disabled={confirmingReqId === req.id}
                        onClick={() => confirmKitchenPrep(req.id, 'NOT_STARTED')}
                        className="rounded-xl bg-emerald-600 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        Confirm Preparation NOT Started
                      </button>
                      <button
                        disabled={confirmingReqId === req.id}
                        onClick={() => confirmKitchenPrep(req.id, 'ALREADY_STARTED')}
                        className="rounded-xl bg-amber-600 py-2 font-bold text-white hover:bg-amber-700 disabled:opacity-60"
                      >
                        Confirm Preparation ALREADY Started
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      ✓ Kitchen confirmed ({req.kitchenPrepStatus.replaceAll('_', ' ')}) — waiting for
                      Cashier/Manager approval
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setFilter('ACTIVE')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              filter === 'ACTIVE'
                ? 'bg-[#5C3620] text-white shadow'
                : 'border border-[#D8CCBA] bg-white text-[#3B2314]'
            }`}
          >
            Active Tickets ({activeCount})
          </button>
          <button
            onClick={() => setFilter('ALL')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              filter === 'ALL'
                ? 'bg-[#5C3620] text-white shadow'
                : 'border border-[#D8CCBA] bg-white text-[#3B2314]'
            }`}
          >
            All Tickets ({allTicketCards.length})
          </button>
        </div>
      </div>

      {displayed.length === 0 ? (
        <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-12 text-center">
          <ChefHat className="mx-auto h-12 w-12 text-[#C9A227]" />
          <h2 className="mt-3 font-serif text-2xl font-bold text-[#3B2314]">
            Kitchen Queue is Clear
          </h2>
          <p className="mt-1 text-xs text-[#6E5648]">
            New QR table orders &amp; additional item batches will appear here instantly in real time.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayed.map(({ key, order: ord, ticket, items }) => {
            const hasPendingCancel = ord.cancellationStatus === 'CANCELLATION_REQUESTED';
            const borderColor =
              hasPendingCancel
                ? 'border-rose-500 bg-rose-50/90 ring-2 ring-rose-400/50'
                : ticket.status === 'PENDING'
                ? ticket.isAdditional
                  ? 'border-[#C9A227] bg-amber-50/80'
                  : 'border-amber-500 bg-amber-50/40'
                : ticket.status === 'PREPARING'
                ? 'border-[#5C3620] bg-[#FFFDF9]'
                : ticket.status === 'READY'
                ? 'border-emerald-500 bg-emerald-50/40'
                : 'border-[#D8CCBA] bg-white/70';

            return (
              <div
                key={key}
                className={`flex flex-col justify-between rounded-2xl border-2 p-5 shadow-sm ${borderColor}`}
              >
                <div>
                  {hasPendingCancel && (
                    <div className="mb-3 flex items-center justify-between rounded-xl bg-rose-700 px-3 py-2 text-[11px] font-bold text-white">
                      <span className="flex items-center gap-1.5">
                        <XCircle className="h-3.5 w-3.5" />
                        CANCELLATION REQUESTED
                      </span>
                      <span>HOLD PREP</span>
                    </div>
                  )}
                  {ticket.isAdditional && (
                    <div className="mb-3 flex items-center justify-between rounded-xl bg-[#3B2314] px-3 py-2 text-[11px] font-bold text-[#E8D28A]">
                      <span>ADDITIONAL ITEMS – TABLE {ord.tableNumber}</span>
                      <span>Ticket #{ticket.ticketNumber}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-b border-black/10 pb-3">
                    <div>
                      <span className="rounded-lg bg-[#5C3620] px-2.5 py-1 text-xs font-bold text-[#E8D28A]">
                        Table {ord.tableNumber} • {ord.orderType}
                      </span>
                      <p className="mt-1.5 font-mono text-xs font-bold text-[#3B2314]">
                        {ord.orderNumber} • Ticket #{ticket.ticketNumber}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/10 px-2.5 py-0.5 text-[11px] font-bold text-[#3B2314]">
                        <Clock className="h-3 w-3" />
                        {formatTimeAgo(ticket.createdAt)}
                      </span>
                      <p className="mt-1 text-[11px] font-bold uppercase text-[#5C3620]">
                        {ticket.status}
                      </p>
                    </div>
                  </div>

                  <ul className="mt-4 space-y-2">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className={`rounded-xl px-3 py-2 text-sm border ${
                          item.itemStatus === 'CANCELLED'
                            ? 'border-rose-300 bg-rose-50/70 line-through opacity-70'
                            : 'bg-white/90 border-[#E9DFD0]'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <span className="font-semibold text-[#24140B]">
                            <strong className="mr-1.5 text-[#5C3620]">{item.quantity}x</strong>
                            {item.name}
                          </span>
                          {item.itemStatus === 'CANCELLED' && (
                            <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white no-underline">
                              CANCELLED
                            </span>
                          )}
                        </div>
                        {item.notes && (
                          <p className="mt-1 text-[11px] font-medium text-amber-800">
                            Pref: {item.notes}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  {ticket.notes && (
                    <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-950">
                      <strong>Kitchen Note:</strong> {ticket.notes}
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-black/10 pt-3">
                  {ticket.status === 'PENDING' && (
                    <button
                      onClick={() => updateTicketStatus(ord.id, ticket.id, 'PREPARING')}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#5C3620] py-2.5 text-xs font-bold text-white hover:bg-[#3B2314]"
                    >
                      <Flame className="h-4 w-4 text-[#E8D28A]" />
                      Start Preparing
                    </button>
                  )}

                  {ticket.status === 'PREPARING' && (
                    <button
                      onClick={() => updateTicketStatus(ord.id, ticket.id, 'READY')}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Utensils className="h-4 w-4" />
                      Mark Ready to Serve
                    </button>
                  )}

                  {(ticket.status === 'READY' || ticket.status === 'PREPARING') && (
                    <button
                      onClick={() => updateTicketStatus(ord.id, ticket.id, 'COMPLETED')}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#5C3620] bg-white py-2.5 text-xs font-bold text-[#5C3620] hover:bg-[#FAF6F0]"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Complete Ticket
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </StaffShell>
  );
}
