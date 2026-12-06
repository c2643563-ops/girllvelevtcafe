import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, syncOrderToSupabase } from '@/lib/db';
import {
  buildCancellationAnalytics,
  confirmKitchenPrepInDB,
  reviewCancellationRequestInDB,
  submitCancellationRequestInDB,
} from '@/lib/cancellation';
import type { DateFilterKey } from '@/lib/finance-engine';
import { emitRealtimeEvent } from '@/lib/socket-server';
import { requireStaffRole } from '@/lib/auth';
import type { CancellationReasonCode, FinanceAccountType, PaymentMethod } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const range = (searchParams.get('range') || 'THIS_MONTH') as DateFilterKey;
  const startDate = searchParams.get('startDate') || undefined;
  const endDate = searchParams.get('endDate') || undefined;

  const db = await ensureSupabaseHydrated();
  const analytics = buildCancellationAnalytics(db, range, startDate, endDate);
  const pendingRequests = (db.cancellationRequests || []).filter(
    (r) => r.status === 'PENDING_REVIEW'
  );

  return NextResponse.json({
    pendingRequests,
    requests: db.cancellationRequests || [],
    refunds: db.refundTransactions || [],
    analytics,
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'ACCOUNTANT', 'CASHIER', 'KITCHEN']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const action = String(body.action || '');
  await ensureSupabaseHydrated();

  if (action === 'CONFIRM_PREP') {
    const requestId = String(body.requestId || '');
    const prepStatus =
      body.prepStatus === 'NOT_STARTED' ? 'NOT_STARTED' : 'ALREADY_STARTED';
    const res = confirmKitchenPrepInDB({
      requestId,
      prepStatus,
      kitchenNotes: body.kitchenNotes ? String(body.kitchenNotes) : undefined,
      actorName: session.name,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    emitRealtimeEvent('order:cancellation-kitchen-confirmed', {
      request: res.request,
      order: res.order,
      message: `Kitchen confirmed ${res.order.orderNumber}: Prep ${
        prepStatus === 'NOT_STARTED' ? 'NOT Started' : 'ALREADY Started'
      }`,
    });
    emitRealtimeEvent('order:updated', res.order);
    return NextResponse.json(res);
  }

  if (action === 'APPROVE' || action === 'REJECT') {
    if (!['OWNER', 'ACCOUNTANT', 'CASHIER'].includes(session.role)) {
      return NextResponse.json(
        { error: 'Only Owner, Manager/Accountant, or Cashier can approve/reject cancellations.' },
        { status: 403 }
      );
    }
    const requestId = String(body.requestId || '');
    const res = reviewCancellationRequestInDB({
      requestId,
      decision: action,
      actorName: session.name,
      actorRole: session.role,
      wastageDecision:
        body.wastageDecision === 'RELEASE_STOCK' || body.wastageDecision === 'CONSUMED_WASTAGE'
          ? body.wastageDecision
          : undefined,
      refundMethod: body.refundMethod as FinanceAccountType | PaymentMethod | undefined,
      cancellationCharge:
        body.cancellationCharge !== undefined ? Number(body.cancellationCharge) : 0,
      rejectionReason: body.rejectionReason ? String(body.rejectionReason) : undefined,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    const db = await ensureSupabaseHydrated();
    const table = db.tables.find((t) => t.tableNumber === res.order.tableNumber);
    if (table) await syncOrderToSupabase(res.order, table);
    emitRealtimeEvent('order:updated', res.order);
    if (table) emitRealtimeEvent('table:updated', table);
    emitRealtimeEvent('order:cancellation-resolved', {
      request: res.request,
      order: res.order,
      refund: res.refund,
      message:
        action === 'APPROVE'
          ? `APPROVED: ${res.order.orderNumber} (Table ${res.order.tableNumber}) cancellation completed.`
          : `REJECTED: ${res.order.orderNumber} cancellation rejected.`,
    });
    return NextResponse.json(res);
  }

  if (action === 'STAFF_SALES_RETURN') {
    if (!['OWNER', 'ACCOUNTANT', 'CASHIER'].includes(session.role)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }
    const orderId = String(body.orderId || '');
    const sub = submitCancellationRequestInDB({
      orderId,
      scope: body.scope === 'ITEM_LEVEL' ? 'ITEM_LEVEL' : 'FULL_ORDER',
      targetItemId: body.targetItemId ? String(body.targetItemId) : undefined,
      reasonCode: (body.reasonCode || 'OTHER') as CancellationReasonCode,
      reasonDetails: body.reasonDetails ? String(body.reasonDetails) : 'Authorized sales return',
      requestedBy: session.name,
      requestedByType: 'STAFF',
      staffRole: session.role,
    });
    if (!sub.ok) {
      return NextResponse.json({ error: sub.error }, { status: sub.status });
    }
    if (!sub.autoApproved) {
      const app = reviewCancellationRequestInDB({
        requestId: sub.request.id,
        decision: 'APPROVE',
        actorName: session.name,
        actorRole: session.role,
        wastageDecision: body.wastageDecision || 'CONSUMED_WASTAGE',
        refundMethod: body.refundMethod,
        cancellationCharge: Number(body.cancellationCharge || 0),
      });
      if (!app.ok) return NextResponse.json({ error: app.error }, { status: app.status });
      emitRealtimeEvent('order:updated', app.order);
      return NextResponse.json(app, { status: 201 });
    }
    emitRealtimeEvent('order:updated', sub.order);
    return NextResponse.json(sub, { status: 201 });
  }

  return NextResponse.json({ error: 'Unknown cancellation action' }, { status: 400 });
}
