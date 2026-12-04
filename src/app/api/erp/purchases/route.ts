import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, writeDB } from '@/lib/db';
import { ACCOUNT_CODES, mapPaymentMethodToAccountCode, postJournalEntry } from '@/lib/erp';
import { requireStaffRole } from '@/lib/auth';
import type { PurchaseOrderLine, PurchasePaymentMode, StockLocation } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await ensureSupabaseHydrated();
  return NextResponse.json({
    purchases: db.purchases || [],
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'CASHIER']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const supplierId = String(body.supplierId || '');
  const targetLocation = (['CENTRAL_KITCHEN', 'MAIN_KITCHEN', 'OUTLET'].includes(String(body.targetLocation))
    ? body.targetLocation
    : 'CENTRAL_KITCHEN') as StockLocation;
  const paymentMode = (['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'RAAST', 'CREDIT'].includes(
    String(body.paymentMode)
  )
    ? body.paymentMode
    : 'CREDIT') as PurchasePaymentMode;

  const db = await ensureSupabaseHydrated();
  const supplier = (db.suppliers || []).find((s) => s.id === supplierId);
  if (!supplier) {
    return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    return NextResponse.json({ error: 'At least one purchase item is required' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const lines: PurchaseOrderLine[] = [];
  let totalAmount = 0;

  for (const item of rawItems) {
    const mat = (db.rawMaterials || []).find((m) => m.id === item.materialId);
    if (!mat) continue;
    const qty = Number(item.quantity || 0);
    const unitCost = Number(item.unitCost || mat.unitCost);
    if (qty <= 0 || unitCost <= 0) continue;

    const lineTotal = Math.round(qty * unitCost);
    totalAmount += lineTotal;
    lines.push({
      materialId: mat.id,
      materialName: mat.name,
      quantity: qty,
      unit: mat.unit,
      unitCost,
      lineTotal,
    });

    // Update stock at target location & latest unit cost
    mat.unitCost = unitCost;
    if (targetLocation === 'CENTRAL_KITCHEN') mat.centralKitchenQty = Number((mat.centralKitchenQty + qty).toFixed(3));
    else if (targetLocation === 'MAIN_KITCHEN') mat.mainKitchenQty = Number((mat.mainKitchenQty + qty).toFixed(3));
    else mat.outletQty = Number((mat.outletQty + qty).toFixed(3));
    mat.updatedAt = now;
  }

  if (lines.length === 0 || totalAmount <= 0) {
    return NextResponse.json({ error: 'Invalid purchase items or quantities' }, { status: 400 });
  }

  db.purchases = db.purchases || [];
  const nextPoNum = 101 + db.purchases.length;
  const isCredit = paymentMode === 'CREDIT';
  const paidAmount = isCredit ? 0 : totalAmount;

  supplier.totalPurchased += totalAmount;
  if (isCredit) {
    supplier.balanceOwed += totalAmount;
  } else {
    supplier.totalPaid += totalAmount;
  }

  const po = {
    id: `po-${Date.now()}`,
    poNumber: `PO-${nextPoNum}`,
    supplierId: supplier.id,
    supplierName: supplier.name,
    invoiceNumber: String(body.invoiceNumber || `INV-${nextPoNum}`).trim(),
    targetLocation,
    items: lines,
    totalAmount,
    paymentMode,
    paidAmount,
    status: 'RECEIVED' as const,
    notes: body.notes ? String(body.notes).trim() : undefined,
    createdAt: now,
  };
  db.purchases.unshift(po);

  // Double-entry: Debit Inventory Asset, Credit Accounts Payable (if Credit) or Cash/Bank/Wallet
  postJournalEntry(db, {
    eventType: 'STOCK_PURCHASE',
    description: `${po.poNumber} from ${supplier.name} (${isCredit ? 'Credit / Udhaar' : paymentMode})`,
    referenceId: po.id,
    lines: [
      { accountCode: ACCOUNT_CODES.INVENTORY, debit: totalAmount },
      {
        accountCode: isCredit ? ACCOUNT_CODES.AP : mapPaymentMethodToAccountCode(paymentMode),
        credit: totalAmount,
      },
    ],
    createdAt: now,
  });

  writeDB(db);
  return NextResponse.json({ purchase: po, supplier }, { status: 201 });
}
