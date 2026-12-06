import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, syncOrderToSupabase } from '@/lib/db';
import { submitCancellationRequestInDB } from '@/lib/cancellation';
import { emitRealtimeEvent } from '@/lib/socket-server';
import { getCurrentStaffSession } from '@/lib/auth';
import type { CancellationReasonCode } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = await ensureSupabaseHydrated();
  const requests = (db.cancellationRequests || []).filter((r) => r.orderId === id);
  const refunds = (db.refundTransactions || []).filter((rf) => rf.orderId === id);
  return NextResponse.json({ requests, refunds });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    await ensureSupabaseHydrated();

    const session = await getCurrentStaffSession();
    const reasonCode = (body.reasonCode || 'CHANGED_MY_MIND') as CancellationReasonCode;
    const scope = body.scope === 'ITEM_LEVEL' ? 'ITEM_LEVEL' : 'FULL_ORDER';

    const result = submitCancellationRequestInDB({
      orderId: id,
      scope,
      targetItemId: body.targetItemId ? String(body.targetItemId) : undefined,
      reasonCode,
      reasonDetails: body.reasonDetails ? String(body.reasonDetails) : undefined,
      requestedBy: session ? session.name : String(body.customerName || 'Customer (QR)'),
      requestedByType: session ? 'STAFF' : 'CUSTOMER',
      staffRole: session?.role,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const db = await ensureSupabaseHydrated();
    const table = db.tables.find((t) => t.tableNumber === result.order.tableNumber);
    if (table) await syncOrderToSupabase(result.order, table);

    emitRealtimeEvent('order:updated', result.order);
    if (table) emitRealtimeEvent('table:updated', table);

    if (result.autoApproved) {
      emitRealtimeEvent('order:cancellation-resolved', {
        request: result.request,
        order: result.order,
        refund: result.refund,
        message: `Table ${result.order.tableNumber} (${result.order.orderNumber}) cancelled immediately before prep.`,
      });
    } else {
      emitRealtimeEvent('order:cancellation-requested', {
        request: result.request,
        order: result.order,
        message: `CANCELLATION REQUEST: Table ${result.order.tableNumber} (${result.order.orderNumber}) — ${result.request.reasonLabel}`,
      });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error('Order cancel request error:', error);
    return NextResponse.json({ error: 'Could not process cancellation request' }, { status: 500 });
  }
}
