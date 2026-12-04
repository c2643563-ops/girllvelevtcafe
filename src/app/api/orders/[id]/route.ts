import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, syncOrderToSupabase, updateOrderStatusInDB } from '@/lib/db';
import { emitRealtimeEvent } from '@/lib/socket-server';
import type { OrderItemStatus, OrderStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: { id: string } }
) {
  const db = await ensureSupabaseHydrated();
  const order = db.orders.find((o) => o.id === context.params.id);
  if (!order) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  return NextResponse.json({ order });
}

export async function PATCH(
  request: Request,
  context: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const status = (body.status || 'PENDING') as OrderStatus;
    const allowed: OrderStatus[] = ['PENDING', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'];
    const allowedItem: OrderItemStatus[] = ['PENDING', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'];

    if (body.status && !allowed.includes(status)) {
      return NextResponse.json({ error: 'Invalid order status' }, { status: 400 });
    }
    if (body.itemStatus && !allowedItem.includes(body.itemStatus)) {
      return NextResponse.json({ error: 'Invalid item status' }, { status: 400 });
    }

    await ensureSupabaseHydrated();
    const result = updateOrderStatusInDB(context.params.id, status, {
      ticketId: body.ticketId ? String(body.ticketId) : undefined,
      itemId: body.itemId ? String(body.itemId) : undefined,
      itemStatus: body.itemStatus ? (body.itemStatus as OrderItemStatus) : undefined,
      isSettledClosed:
        typeof body.isSettledClosed === 'boolean' ? body.isSettledClosed : undefined,
    });
    if (!result) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (result.table) {
      await syncOrderToSupabase(result.order, result.table);
      emitRealtimeEvent('table:updated', result.table);
    }
    emitRealtimeEvent('order:updated', result.order);

    return NextResponse.json({ order: result.order, table: result.table });
  } catch (error) {
    console.error('Update order error:', error);
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
