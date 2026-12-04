import { NextResponse } from 'next/server';
import {
  appendItemsToOrderInDB,
  ensureSupabaseHydrated,
  syncInventoryToSupabase,
  syncOrderToSupabase,
} from '@/lib/db';
import { emitRealtimeEvent } from '@/lib/socket-server';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: { id: string } }
) {
  try {
    const body = await request.json();
    const tableNumber = parseInt(String(body.tableNumber || '0'), 10);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (Number.isNaN(tableNumber) || tableNumber < 1 || tableNumber > 15) {
      return NextResponse.json({ error: 'Valid table number (1–15) is required' }, { status: 400 });
    }
    if (rawItems.length === 0) {
      return NextResponse.json({ error: 'Select at least one item to add' }, { status: 400 });
    }

    const db = await ensureSupabaseHydrated();
    const result = appendItemsToOrderInDB({
      orderId: context.params.id,
      tableNumber,
      items: rawItems,
      notes: body.notes ? String(body.notes) : undefined,
      clientRequestId: body.clientRequestId ? String(body.clientRequestId) : undefined,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    if (!result.deduplicated) {
      if (result.table) {
        await syncOrderToSupabase(result.order, result.table);
        emitRealtimeEvent('table:updated', result.table);
      }
      if (result.touchedInventory.length > 0) {
        await syncInventoryToSupabase(result.touchedInventory);
        emitRealtimeEvent('inventory:updated', db.inventory);
      }

      emitRealtimeEvent('order:updated', result.order);
      emitRealtimeEvent('order:items-added', {
        order: result.order,
        newTicket: result.newTicket,
        addedItems: result.addedItems,
        addedAmount: result.addedAmount,
        message: `ADDITIONAL ITEMS – TABLE ${result.order.tableNumber} (${result.order.orderNumber} • Ticket #${result.newTicket.ticketNumber})`,
      });
    }

    return NextResponse.json({
      order: result.order,
      table: result.table,
      newTicket: result.newTicket,
      addedItems: result.addedItems,
      addedAmount: result.addedAmount,
    });
  } catch (error) {
    console.error('Append order items error:', error);
    return NextResponse.json({ error: 'Failed to add items to order' }, { status: 500 });
  }
}
