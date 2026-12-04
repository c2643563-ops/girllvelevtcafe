'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, CheckCircle2, ChefHat, Clock, Flame, Utensils } from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { getSocket } from '@/lib/socket-client';
import { formatTimeAgo } from '@/lib/format';
import type { KitchenTicketBatch, Order, OrderItem, OrderStatus } from '@/lib/types';

interface KdsTicketCard {
  key: string;
  order: Order;
  ticket: KitchenTicketBatch;
  items: OrderItem[];
}

export default function KitchenDashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [alertBanner, setAlertBanner] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    const res = await fetch('/api/orders');
    const data = await res.json();
    setOrders(data.orders || []);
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

    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('order:items-added', onItemsAdded);

    const poll = setInterval(() => {
      if (!socket.connected) void loadOrders();
    }, 3000);

    return () => {
      clearInterval(poll);
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
      socket.off('order:items-added', onItemsAdded);
    };
  }, [loadOrders]);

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
      return (
        card.ticket.status === 'PENDING' ||
        card.ticket.status === 'PREPARING' ||
        card.ticket.status === 'READY'
      );
    }
    return true;
  });

  const activeCount = allTicketCards.filter((c) =>
    ['PENDING', 'PREPARING', 'READY'].includes(c.ticket.status)
  ).length;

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
            const borderColor =
              ticket.status === 'PENDING'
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
                        className="rounded-xl bg-white/90 px-3 py-2 text-sm border border-[#E9DFD0]"
                      >
                        <div className="flex items-start justify-between">
                          <span className="font-semibold text-[#24140B]">
                            <strong className="mr-1.5 text-[#5C3620]">{item.quantity}x</strong>
                            {item.name}
                          </span>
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
