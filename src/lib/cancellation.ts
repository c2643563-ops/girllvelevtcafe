import {
  deriveOverallOrderStatus,
  ensureOrderTickets,
  readDB,
  restorePackagingInventory,
  writeDB,
} from './db';
import {
  ACCOUNT_CODES,
  computeRecipeCost,
  mapPaymentMethodToAccountCode,
  postJournalEntry,
} from './erp';
import { resolveDateRange, type DateFilterKey } from './finance-engine';
import type {
  CancellationReasonCode,
  FinanceAccountType,
  KitchenPrepVerification,
  Order,
  OrderCancellationRequest,
  OrderItem,
  PaymentMethod,
  RefundTransaction,
  StaffRole,
  VelvetDatabase,
} from './types';

export const CANCELLATION_REASONS: Record<CancellationReasonCode, string> = {
  ORDERED_BY_MISTAKE: 'Ordered by Mistake',
  CHANGED_MY_MIND: 'Changed My Mind',
  ORDERED_WRONG_ITEMS: 'Ordered Wrong Items',
  LONG_WAITING_TIME: 'Long Waiting Time',
  DUPLICATE_ORDER: 'Duplicate Order',
  OTHER: 'Other',
};

function releaseIngredientsForItems(db: VelvetDatabase, items: OrderItem[]): number {
  let cogsVal = 0;
  const now = new Date().toISOString();
  for (const item of items) {
    const recipe = (db.recipes || []).find((r) => r.menuItemId === item.menuItemId);
    const mi = (db.menuItems || []).find((m) => m.id === item.menuItemId);
    const costInfo = computeRecipeCost(recipe, db.rawMaterials || [], mi);
    cogsVal += costInfo.totalCost * item.quantity;

    if (recipe) {
      for (const line of recipe.ingredients) {
        const mat = (db.rawMaterials || []).find((m) => m.id === line.materialId);
        if (mat) {
          mat.mainKitchenQty = Number((mat.mainKitchenQty + line.quantity * item.quantity).toFixed(3));
          mat.updatedAt = now;
        }
      }
    }
  }
  restorePackagingInventory(db, items);
  return Math.round(cogsVal);
}

function recordWastageForItems(
  db: VelvetDatabase,
  order: Order,
  items: OrderItem[],
  note: string
): number {
  let lossVal = 0;
  const now = new Date().toISOString();
  db.wastageRecords = db.wastageRecords || [];

  for (const item of items) {
    const recipe = (db.recipes || []).find((r) => r.menuItemId === item.menuItemId);
    const mi = (db.menuItems || []).find((m) => m.id === item.menuItemId);
    const costInfo = computeRecipeCost(recipe, db.rawMaterials || [], mi);
    const itemLoss = Math.round(costInfo.totalCost * item.quantity);
    lossVal += itemLoss;

    if (itemLoss > 0) {
      db.wastageRecords.unshift({
        id: `wst-can-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        source: 'RAW_MATERIAL',
        itemId: item.menuItemId,
        itemName: `Cancelled Prep: ${item.name}`,
        location: 'MAIN_KITCHEN',
        quantity: item.quantity,
        unit: 'servings',
        unitCost: costInfo.totalCost,
        totalLoss: itemLoss,
        reason: 'SPOILED',
        notes: `${order.orderNumber} — ${note}`,
        createdAt: now,
      });
    }
  }
  return lossVal;
}

function appendStatusHistory(
  order: Order,
  fromStatus: string,
  toStatus: string,
  actor: string,
  note?: string
) {
  order.statusHistory = order.statusHistory || [];
  order.statusHistory.push({
    id: `osh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    orderId: order.id,
    fromStatus,
    toStatus,
    actor,
    note,
    createdAt: new Date().toISOString(),
  });
}

export function submitCancellationRequestInDB(params: {
  orderId: string;
  scope?: 'FULL_ORDER' | 'ITEM_LEVEL';
  targetItemId?: string;
  reasonCode: CancellationReasonCode;
  reasonDetails?: string;
  requestedBy: string;
  requestedByType: 'CUSTOMER' | 'STAFF';
  staffRole?: StaffRole;
}):
  | {
      ok: true;
      autoApproved: boolean;
      request: OrderCancellationRequest;
      order: Order;
      refund?: RefundTransaction;
    }
  | { ok: false; status: number; error: string } {
  const db = readDB();
  db.cancellationRequests = db.cancellationRequests || [];
  db.refundTransactions = db.refundTransactions || [];
  db.financialAuditLogs = db.financialAuditLogs || [];

  const order = db.orders.find((o) => o.id === params.orderId);
  if (!order) {
    return { ok: false, status: 404, error: 'Order not found' };
  }
  if (order.status === 'CANCELLED') {
    return { ok: false, status: 400, error: 'This order is already cancelled.' };
  }

  // Scenario E: Completed orders cannot be cancelled directly by customer
  if (order.status === 'COMPLETED' && params.requestedByType === 'CUSTOMER') {
    return {
      ok: false,
      status: 400,
      error:
        'Completed orders cannot be cancelled directly. Please contact the Cashier or Manager for an authorized refund or sales return.',
    };
  }

  const scope = params.scope === 'ITEM_LEVEL' ? 'ITEM_LEVEL' : 'FULL_ORDER';
  let targetItem: OrderItem | undefined;
  if (scope === 'ITEM_LEVEL') {
    targetItem = order.items.find(
      (i) => i.id === params.targetItemId && i.itemStatus !== 'CANCELLED'
    );
    if (!targetItem) {
      return { ok: false, status: 400, error: 'Selected item is invalid or already cancelled.' };
    }
    const activeItemsCount = order.items.filter((i) => i.itemStatus !== 'CANCELLED').length;
    if (activeItemsCount <= 1) {
      return {
        ok: false,
        status: 400,
        error: 'Only one active item remains. Please cancel the full order instead.',
      };
    }
  }

  // Duplicate active cancellation request guard
  const existingPending = db.cancellationRequests.find(
    (r) =>
      r.orderId === order.id &&
      r.status === 'PENDING_REVIEW' &&
      (scope === 'FULL_ORDER' || r.targetItemId === targetItem?.id)
  );
  if (existingPending) {
    return {
      ok: false,
      status: 409,
      error: 'A cancellation request is already pending staff review for this order.',
    };
  }

  const now = new Date().toISOString();
  const reasonLabel = CANCELLATION_REASONS[params.reasonCode] || 'Other';
  const cancelledAmount =
    scope === 'ITEM_LEVEL' && targetItem ? targetItem.price * targetItem.quantity : order.total;
  const paidBeforeCancel =
    typeof order.paidAmount === 'number'
      ? order.paidAmount
      : order.paymentStatus === 'PAID'
      ? order.total
      : 0;

  const activeItems = order.items.filter((i) => i.itemStatus !== 'CANCELLED');
  const itemsPreparedNames = activeItems
    .filter((i) => i.itemStatus === 'PREPARING' || i.itemStatus === 'READY' || i.itemStatus === 'SERVED')
    .map((i) => `${i.quantity}x ${i.name}`);
  const itemsNotPreparedNames = activeItems
    .filter((i) => !i.itemStatus || i.itemStatus === 'PENDING')
    .map((i) => `${i.quantity}x ${i.name}`);

  const initialPrepStatus: KitchenPrepVerification =
    order.status === 'PENDING'
      ? 'NOT_STARTED'
      : order.status === 'PREPARING' || order.status === 'READY' || order.status === 'COMPLETED'
      ? 'ALREADY_STARTED'
      : 'UNKNOWN';

  const req: OrderCancellationRequest = {
    id: `can-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    orderId: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.tableNumber,
    scope,
    targetItemId: targetItem?.id,
    targetItemName: targetItem?.name,
    targetQuantity: targetItem?.quantity,
    reasonCode: params.reasonCode,
    reasonLabel,
    reasonDetails: params.reasonDetails?.trim() || undefined,
    requestedBy: params.requestedBy,
    requestedByType: params.requestedByType,
    requestedAt: now,
    orderStatusAtRequest: order.status,
    kitchenPrepStatus: initialPrepStatus,
    itemsPreparedNames,
    itemsNotPreparedNames,
    status: 'PENDING_REVIEW',
    originalOrderAmount: order.total,
    cancelledAmount,
    paidBeforeCancel,
    refundAmount: 0,
    cancellationCharge: 0,
    inventoryAction: 'NONE',
    wastageLossAmount: 0,
  };

  db.cancellationRequests.unshift(req);

  // Scenario A: Order Not Yet Accepted / Still PENDING (no prep started) -> immediate cancellation!
  if (order.status === 'PENDING') {
    const approved = executeCancellationApproval(db, {
      request: req,
      order,
      actorName: params.requestedByType === 'CUSTOMER' ? 'Auto (Pre-Prep Scenario A)' : params.requestedBy,
      actorRole: params.staffRole || 'CASHIER',
      wastageDecision: 'RELEASE_STOCK',
      refundMethod: (order.paymentMethod as PaymentMethod) || 'CASH',
      cancellationCharge: 0,
    });
    writeDB(db);
    return {
      ok: true,
      autoApproved: true,
      request: req,
      order,
      refund: approved.refund,
    };
  }

  // Scenarios B, C, D: Controlled workflow — mark CANCELLATION_REQUESTED & notify Kitchen + Cashier
  order.cancellationStatus = 'CANCELLATION_REQUESTED';
  order.activeCancellationRequestId = req.id;
  order.updatedAt = now;
  appendStatusHistory(
    order,
    order.status,
    'CANCELLATION_REQUESTED',
    params.requestedBy,
    `${scope === 'ITEM_LEVEL' ? `Item: ${targetItem?.name} — ` : ''}${reasonLabel}`
  );

  db.financialAuditLogs.unshift({
    id: `faud-${Date.now()}`,
    actorName: params.requestedBy,
    actorRole: params.staffRole || 'CASHIER',
    action: 'CANCELLATION_REQUESTED',
    entityType: 'ORDER',
    entityId: order.id,
    updatedValue: `${order.orderNumber} (${scope}): ${reasonLabel}`,
    reason: params.reasonDetails,
    createdAt: now,
  });

  writeDB(db);
  return { ok: true, autoApproved: false, request: req, order };
}

export function confirmKitchenPrepInDB(params: {
  requestId: string;
  prepStatus: 'NOT_STARTED' | 'ALREADY_STARTED';
  kitchenNotes?: string;
  actorName: string;
}):
  | { ok: true; request: OrderCancellationRequest; order: Order }
  | { ok: false; status: number; error: string } {
  const db = readDB();
  const req = (db.cancellationRequests || []).find((r) => r.id === params.requestId);
  if (!req) return { ok: false, status: 404, error: 'Cancellation request not found' };
  const order = db.orders.find((o) => o.id === req.orderId);
  if (!order) return { ok: false, status: 404, error: 'Order not found' };

  const now = new Date().toISOString();
  req.kitchenPrepStatus = params.prepStatus;
  req.kitchenConfirmedBy = params.actorName;
  req.kitchenConfirmedAt = now;
  req.kitchenNotes = params.kitchenNotes?.trim() || undefined;

  appendStatusHistory(
    order,
    order.status,
    order.status,
    params.actorName,
    `Kitchen confirmed prep: ${params.prepStatus === 'NOT_STARTED' ? 'Not Started' : 'Already Started'}`
  );

  writeDB(db);
  return { ok: true, request: req, order };
}

function executeCancellationApproval(
  db: VelvetDatabase,
  params: {
    request: OrderCancellationRequest;
    order: Order;
    actorName: string;
    actorRole: StaffRole;
    wastageDecision?: 'RELEASE_STOCK' | 'CONSUMED_WASTAGE';
    refundMethod?: FinanceAccountType | PaymentMethod;
    cancellationCharge?: number;
  }
): { refund?: RefundTransaction } {
  const { request: req, order } = params;
  const now = new Date().toISOString();
  const tickets = ensureOrderTickets(order);
  const oldPaid =
    typeof order.paidAmount === 'number'
      ? order.paidAmount
      : order.paymentStatus === 'PAID'
      ? order.total
      : 0;

  let affectedItems: OrderItem[] = [];
  let cancelledAmount = 0;

  if (req.scope === 'ITEM_LEVEL' && req.targetItemId) {
    const item = order.items.find((i) => i.id === req.targetItemId);
    if (item && item.itemStatus !== 'CANCELLED') {
      item.itemStatus = 'CANCELLED';
      affectedItems = [item];
      cancelledAmount = item.price * item.quantity;

      // Update ticket if all items in that ticket are cancelled
      if (item.ticketId) {
        const tkt = tickets.find((t) => t.id === item.ticketId);
        const tktItems = order.items.filter((i) => i.ticketId === item.ticketId);
        if (tkt && tktItems.every((i) => i.itemStatus === 'CANCELLED')) {
          tkt.status = 'CANCELLED';
          tkt.updatedAt = now;
        }
      }

      const activeSubtotal = order.items
        .filter((i) => i.itemStatus !== 'CANCELLED')
        .reduce((s, i) => s + i.price * i.quantity, 0);
      order.subtotal = activeSubtotal;
      order.total = Math.max(0, activeSubtotal - (order.discount || 0) + (order.tax || 0));
      order.cancelledAmount = (order.cancelledAmount || 0) + cancelledAmount;
      order.status = deriveOverallOrderStatus(order);
    }
  } else {
    affectedItems = order.items.filter((i) => i.itemStatus !== 'CANCELLED');
    cancelledAmount = order.total;
    for (const item of affectedItems) {
      item.itemStatus = 'CANCELLED';
    }
    for (const tkt of tickets) {
      tkt.status = 'CANCELLED';
      tkt.updatedAt = now;
    }
    order.cancelledAmount = (order.cancelledAmount || 0) + cancelledAmount;
    order.status = 'CANCELLED';
    order.isSettledClosed = true;

    const table = db.tables.find((t) => t.tableNumber === order.tableNumber);
    if (table && table.activeOrderId === order.id) {
      table.status = 'AVAILABLE';
      table.activeOrderId = null;
      table.updatedAt = now;
    }
  }

  // Inventory & COGS / Wastage Reconciliation
  const prepWasStarted =
    params.wastageDecision === 'CONSUMED_WASTAGE' ||
    (params.wastageDecision !== 'RELEASE_STOCK' && req.kitchenPrepStatus === 'ALREADY_STARTED');

  if (affectedItems.length > 0) {
    if (!prepWasStarted) {
      const releasedCogs = releaseIngredientsForItems(db, affectedItems);
      req.inventoryAction = 'RELEASED_TO_STOCK';
      if (releasedCogs > 0) {
        order.cogs = Math.max(0, (order.cogs || 0) - releasedCogs);
        const je = postJournalEntry(db, {
          eventType: 'ORDER_CANCELLATION_REVERSAL',
          description: `Inventory & COGS restored on cancellation of ${order.orderNumber}`,
          referenceId: `can-cogs-${req.id}`,
          createdBy: params.actorName,
          lines: [
            { accountCode: ACCOUNT_CODES.INVENTORY, debit: releasedCogs },
            { accountCode: ACCOUNT_CODES.COGS, credit: releasedCogs },
          ],
          createdAt: now,
        });
        req.accountingEntryId = je.id;
      }
    } else {
      const wasteLoss = recordWastageForItems(db, order, affectedItems, req.reasonLabel);
      req.inventoryAction = 'RECORDED_AS_WASTAGE';
      req.wastageLossAmount = wasteLoss;
      if (wasteLoss > 0) {
        order.cogs = Math.max(0, (order.cogs || 0) - wasteLoss);
        const je = postJournalEntry(db, {
          eventType: 'STOCK_WASTAGE',
          description: `Wastage loss from cancelled prepared items (${order.orderNumber})`,
          referenceId: `can-wst-${req.id}`,
          createdBy: params.actorName,
          lines: [
            { accountCode: ACCOUNT_CODES.WASTAGE, debit: wasteLoss },
            { accountCode: ACCOUNT_CODES.COGS, credit: wasteLoss },
          ],
          createdAt: now,
        });
        req.accountingEntryId = je.id;
      }
    }
  }

  // Financial Reconciliation (Sales Return / Refund / Cancellation Fee / Credit Reversal)
  let refundTx: RefundTransaction | undefined;
  const paidApplicable =
    req.scope === 'ITEM_LEVEL'
      ? Math.max(0, Math.min(cancelledAmount, oldPaid - order.total))
      : oldPaid;

  const fee = Math.max(0, Math.min(paidApplicable, Math.round(Number(params.cancellationCharge || 0))));
  const refundAmt = Math.max(0, paidApplicable - fee);
  const refundMethod = params.refundMethod || (order.paymentMethod as PaymentMethod) || 'CASH';

  if (paidApplicable > 0) {
    const lines: { accountCode: string; debit?: number; credit?: number }[] = [
      { accountCode: ACCOUNT_CODES.SALES_RETURNS, debit: paidApplicable },
    ];
    if (refundAmt > 0) {
      lines.push({ accountCode: mapPaymentMethodToAccountCode(refundMethod), credit: refundAmt });
    }
    if (fee > 0) {
      lines.push({ accountCode: ACCOUNT_CODES.CANCELLATION_FEE, credit: fee });
    }

    const refId = `REF-${Date.now().toString().slice(-6)}`;
    const refundJe = postJournalEntry(db, {
      eventType: 'ORDER_REFUND',
      description: `Cancellation Refund/Reversal for ${order.orderNumber} (Refund ${refundAmt}, Fee ${fee})`,
      referenceId: `can-ref-${req.id}`,
      paymentMethod: String(refundMethod),
      createdBy: params.actorName,
      lines,
      createdAt: now,
    });
    req.refundEntryId = refundJe.id;
    req.refundAmount = refundAmt;
    req.cancellationCharge = fee;
    req.refundMethod = refundMethod;
    req.refundReference = refId;

    order.paidAmount = Math.max(0, oldPaid - paidApplicable);
    order.refundedAmount = (order.refundedAmount || 0) + refundAmt;
    order.cancellationCharge = (order.cancellationCharge || 0) + fee;
    order.remainingBalance = Math.max(0, order.total - order.paidAmount);

    if (order.status === 'CANCELLED') {
      order.paymentStatus = refundAmt > 0 ? 'REFUNDED' : 'UNPAID';
    } else {
      order.paymentStatus =
        order.remainingBalance === 0
          ? 'PAID'
          : order.paidAmount > 0
          ? 'PARTIAL'
          : 'UNPAID';
    }

    refundTx = {
      id: `rf-${Date.now()}`,
      cancellationRequestId: req.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      amount: refundAmt,
      cancellationCharge: fee,
      method: refundMethod,
      referenceId: refId,
      processedBy: params.actorName,
      notes: req.reasonLabel,
      createdAt: now,
    };
    db.refundTransactions = db.refundTransactions || [];
    db.refundTransactions.unshift(refundTx);
  } else {
    // Unpaid or Credit sale reversal
    if (order.paymentStatus === 'CREDIT') {
      const creditRec = (db.customerCredits || []).find((c) => c.orderId === order.id);
      const arReverseAmt = Math.min(cancelledAmount, creditRec?.remainingBalance || cancelledAmount);
      if (arReverseAmt > 0) {
        postJournalEntry(db, {
          eventType: 'ORDER_CANCELLATION_REVERSAL',
          description: `Credit Sale (Udhaar) cancelled for ${order.orderNumber}`,
          referenceId: `can-cr-${req.id}`,
          createdBy: params.actorName,
          lines: [
            { accountCode: ACCOUNT_CODES.SALES_RETURNS, debit: arReverseAmt },
            { accountCode: ACCOUNT_CODES.AR, credit: arReverseAmt },
          ],
          createdAt: now,
        });
        if (creditRec) {
          creditRec.remainingBalance = Math.max(0, creditRec.remainingBalance - arReverseAmt);
          creditRec.status = creditRec.remainingBalance === 0 ? 'SETTLED' : 'PARTIAL';
          creditRec.updatedAt = now;
        }
      }
    }
    order.remainingBalance =
      order.status === 'CANCELLED' ? 0 : Math.max(0, order.total - oldPaid);
    if (order.status === 'CANCELLED') {
      order.paymentStatus = 'UNPAID';
    }
  }

  req.cancelledAmount = cancelledAmount;
  req.status = 'APPROVED';
  req.reviewedBy = params.actorName;
  req.reviewedRole = params.actorRole;
  req.reviewedAt = now;

  order.cancellationStatus = req.scope === 'FULL_ORDER' ? 'APPROVED' : 'NONE';
  order.activeCancellationRequestId = undefined;
  order.updatedAt = now;

  appendStatusHistory(
    order,
    req.orderStatusAtRequest,
    req.scope === 'FULL_ORDER' ? 'CANCELLED' : order.status,
    params.actorName,
    `Cancellation Approved (${req.reasonLabel}) • Inventory: ${req.inventoryAction}`
  );

  db.financialAuditLogs = db.financialAuditLogs || [];
  db.financialAuditLogs.unshift({
    id: `faud-${Date.now()}`,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: 'ORDER_CANCELLATION_APPROVED',
    entityType: 'ORDER',
    entityId: order.id,
    updatedValue: `${order.orderNumber} (${req.scope}) Cancelled: PKR ${cancelledAmount} | Refund: PKR ${req.refundAmount} | Fee: PKR ${req.cancellationCharge}`,
    reason: req.reasonLabel,
    createdAt: now,
  });

  return { refund: refundTx };
}

export function reviewCancellationRequestInDB(params: {
  requestId: string;
  decision: 'APPROVE' | 'REJECT';
  actorName: string;
  actorRole: StaffRole;
  wastageDecision?: 'RELEASE_STOCK' | 'CONSUMED_WASTAGE';
  refundMethod?: FinanceAccountType | PaymentMethod;
  cancellationCharge?: number;
  rejectionReason?: string;
}):
  | { ok: true; request: OrderCancellationRequest; order: Order; refund?: RefundTransaction }
  | { ok: false; status: number; error: string } {
  const db = readDB();
  const req = (db.cancellationRequests || []).find((r) => r.id === params.requestId);
  if (!req) return { ok: false, status: 404, error: 'Cancellation request not found' };
  if (req.status !== 'PENDING_REVIEW') {
    return { ok: false, status: 400, error: 'This cancellation request has already been processed.' };
  }
  const order = db.orders.find((o) => o.id === req.orderId);
  if (!order) return { ok: false, status: 404, error: 'Order not found' };

  const now = new Date().toISOString();

  if (params.decision === 'REJECT') {
    req.status = 'REJECTED';
    req.reviewedBy = params.actorName;
    req.reviewedRole = params.actorRole;
    req.reviewedAt = now;
    req.rejectionReason = params.rejectionReason?.trim() || 'Preparation already advanced / rejected by staff';

    order.cancellationStatus = 'REJECTED';
    order.activeCancellationRequestId = undefined;
    order.updatedAt = now;

    appendStatusHistory(
      order,
      'CANCELLATION_REQUESTED',
      order.status,
      params.actorName,
      `Cancellation Rejected: ${req.rejectionReason}`
    );

    db.financialAuditLogs = db.financialAuditLogs || [];
    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: 'CANCELLATION_REJECTED',
      entityType: 'ORDER',
      entityId: order.id,
      updatedValue: `${order.orderNumber} cancellation rejected`,
      reason: req.rejectionReason,
      createdAt: now,
    });

    writeDB(db);
    return { ok: true, request: req, order };
  }

  const res = executeCancellationApproval(db, {
    request: req,
    order,
    actorName: params.actorName,
    actorRole: params.actorRole,
    wastageDecision: params.wastageDecision,
    refundMethod: params.refundMethod,
    cancellationCharge: params.cancellationCharge,
  });

  writeDB(db);
  return { ok: true, request: req, order, refund: res.refund };
}

export function buildCancellationAnalytics(
  db: VelvetDatabase,
  rangeKey: DateFilterKey = 'THIS_MONTH',
  customStart?: string,
  customEnd?: string
) {
  const range = resolveDateRange(rangeKey, customStart, customEnd);
  const toDay = (iso?: string) =>
    iso
      ? new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Karachi',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(iso))
      : '';
  const inWin = (iso?: string) => {
    const d = toDay(iso);
    return Boolean(d && d >= range.startDate && d <= range.endDate);
  };

  const ordersInRange = (db.orders || []).filter((o) => inWin(o.createdAt));
  const cancelledOrders = ordersInRange.filter((o) => o.status === 'CANCELLED');
  const approvedReqs = (db.cancellationRequests || []).filter(
    (r) => r.status === 'APPROVED' && inWin(r.reviewedAt || r.requestedAt)
  );
  const allReqsInRange = (db.cancellationRequests || []).filter((r) => inWin(r.requestedAt));

  const totalCancelledOrders = cancelledOrders.length;
  const totalCancelledValue = approvedReqs.reduce((s, r) => s + r.cancelledAmount, 0);
  const cancellationPercentage =
    ordersInRange.length > 0
      ? Number(((totalCancelledOrders / ordersInRange.length) * 100).toFixed(1))
      : 0;
  const totalRefundedAmount = approvedReqs.reduce((s, r) => s + r.refundAmount, 0);
  const totalCancellationCharges = approvedReqs.reduce((s, r) => s + r.cancellationCharge, 0);
  const wastageDueToCancellation = approvedReqs.reduce((s, r) => s + r.wastageLossAmount, 0);

  // Most frequently cancelled products
  const prodMap = new Map<string, { name: string; count: number; value: number }>();
  for (const r of approvedReqs) {
    if (r.scope === 'ITEM_LEVEL' && r.targetItemName) {
      const cur = prodMap.get(r.targetItemName) || { name: r.targetItemName, count: 0, value: 0 };
      cur.count += r.targetQuantity || 1;
      cur.value += r.cancelledAmount;
      prodMap.set(r.targetItemName, cur);
    } else {
      const ord = (db.orders || []).find((o) => o.id === r.orderId);
      for (const it of ord?.items || []) {
        const cur = prodMap.get(it.name) || { name: it.name, count: 0, value: 0 };
        cur.count += it.quantity;
        cur.value += it.price * it.quantity;
        prodMap.set(it.name, cur);
      }
    }
  }
  const mostCancelledProducts = Array.from(prodMap.values()).sort((a, b) => b.count - a.count).slice(0, 6);

  // Reasons breakdown
  const reasonMap = new Map<string, number>();
  for (const r of allReqsInRange) {
    reasonMap.set(r.reasonLabel, (reasonMap.get(r.reasonLabel) || 0) + 1);
  }
  const mostCommonReasons = Array.from(reasonMap.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  // Time of day & Reviewer breakdown
  const timeBuckets: Record<string, number> = {
    'Morning (08–12)': 0,
    'Afternoon (12–17)': 0,
    'Evening (17–21)': 0,
    'Late Night (21–02)': 0,
  };
  const reviewerMap: Record<string, number> = {};
  const monthlyMap: Record<string, { month: string; count: number; value: number }> = {};

  for (const r of approvedReqs) {
    const dt = new Date(r.requestedAt);
    const hr = Number(
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', hour12: false }).format(dt)
    );
    if (hr >= 8 && hr < 12) timeBuckets['Morning (08–12)']++;
    else if (hr >= 12 && hr < 17) timeBuckets['Afternoon (12–17)']++;
    else if (hr >= 17 && hr < 21) timeBuckets['Evening (17–21)']++;
    else timeBuckets['Late Night (21–02)']++;

    const rev = r.reviewedBy || 'System Auto';
    reviewerMap[rev] = (reviewerMap[rev] || 0) + 1;

    const mk = toDay(r.requestedAt).slice(0, 7);
    if (!monthlyMap[mk]) monthlyMap[mk] = { month: mk, count: 0, value: 0 };
    monthlyMap[mk].count += 1;
    monthlyMap[mk].value += r.cancelledAmount;
  }

  return {
    range,
    totalOrdersInRange: ordersInRange.length,
    totalCancelledOrders,
    totalCancelledValue,
    cancellationPercentage,
    totalRefundedAmount,
    totalCancellationCharges,
    wastageDueToCancellation,
    mostCancelledProducts,
    mostCommonReasons,
    byTimeOfDay: Object.entries(timeBuckets).map(([slot, count]) => ({ slot, count })),
    byStaff: Object.entries(reviewerMap).map(([staff, count]) => ({ staff, count })),
    monthlyTrend: Object.values(monthlyMap).sort((a, b) => a.month.localeCompare(b.month)),
    requests: db.cancellationRequests || [],
    refunds: db.refundTransactions || [],
  };
}
