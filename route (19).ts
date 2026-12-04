import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, syncInventoryToSupabase, writeDB } from '@/lib/db';
import { ACCOUNT_CODES, postJournalEntry } from '@/lib/erp';
import { requireStaffRole } from '@/lib/auth';
import { emitRealtimeEvent } from '@/lib/socket-server';
import type { StockLocation, StockWastageRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await ensureSupabaseHydrated();
  return NextResponse.json({
    wastageRecords: db.wastageRecords || [],
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'CASHIER', 'KITCHEN']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const source = body.source === 'PACKAGING' ? 'PACKAGING' : 'RAW_MATERIAL';
  const itemId = String(body.itemId || '');
  const quantity = Number(body.quantity || 0);
  const location = (['CENTRAL_KITCHEN', 'MAIN_KITCHEN', 'OUTLET'].includes(String(body.location))
    ? body.location
    : 'MAIN_KITCHEN') as StockLocation;
  const reason = (['EXPIRED', 'DAMAGED', 'SPOILED', 'SPILLAGE'].includes(String(body.reason))
    ? body.reason
    : 'EXPIRED') as StockWastageRecord['reason'];

  if (!itemId || quantity <= 0) {
    return NextResponse.json({ error: 'Valid item and positive wastage quantity required' }, { status: 400 });
  }

  const db = await ensureSupabaseHydrated();
  const now = new Date().toISOString();
  let itemName = '';
  let unit = 'pcs';
  let unitCost = 0;

  if (source === 'PACKAGING') {
    const inv = db.inventory.find((i) => i.id === itemId);
    if (!inv) return NextResponse.json({ error: 'Packaging item not found' }, { status: 404 });
    inv.quantity = Math.max(0, inv.quantity - quantity);
    inv.updatedAt = now;
    itemName = inv.name;
    unit = inv.unit;
    unitCost = inv.unitCost || 10;
    await syncInventoryToSupabase([inv]);
    emitRealtimeEvent('inventory:updated', db.inventory);
  } else {
    const mat = (db.rawMaterials || []).find((m) => m.id === itemId);
    if (!mat) return NextResponse.json({ error: 'Raw material not found' }, { status: 404 });
    if (location === 'CENTRAL_KITCHEN') mat.centralKitchenQty = Math.max(0, Number((mat.centralKitchenQty - quantity).toFixed(3)));
    else if (location === 'MAIN_KITCHEN') mat.mainKitchenQty = Math.max(0, Number((mat.mainKitchenQty - quantity).toFixed(3)));
    else mat.outletQty = Math.max(0, Number((mat.outletQty - quantity).toFixed(3)));
    mat.updatedAt = now;
    itemName = mat.name;
    unit = mat.unit;
    unitCost = mat.unitCost;
  }

  const totalLoss = Math.round(quantity * unitCost);
  const record: StockWastageRecord = {
    id: `wst-${Date.now()}`,
    source,
    itemId,
    itemName,
    location,
    quantity,
    unit,
    unitCost,
    totalLoss,
    reason,
    notes: body.notes ? String(body.notes).trim() : `Logged by ${session.name}`,
    createdAt: now,
  };

  db.wastageRecords = db.wastageRecords || [];
  db.wastageRecords.unshift(record);

  // Double-entry: Debit Stock Wastage Expense, Credit Inventory Asset
  if (totalLoss > 0) {
    postJournalEntry(db, {
      eventType: 'STOCK_WASTAGE',
      description: `Wastage (${reason}): ${quantity} ${unit} ${itemName}`,
      referenceId: record.id,
      lines: [
        { accountCode: ACCOUNT_CODES.WASTAGE, debit: totalLoss },
        { accountCode: ACCOUNT_CODES.INVENTORY, credit: totalLoss },
      ],
      createdAt: now,
    });
  }

  writeDB(db);
  return NextResponse.json({ wastage: record }, { status: 201 });
}
