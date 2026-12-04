import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, writeDB } from '@/lib/db';
import { requireStaffRole } from '@/lib/auth';
import type { RawMaterialItem, StockLocation } from '@/lib/types';

export const dynamic = 'force-dynamic';

function getLocQty(m: RawMaterialItem, loc: StockLocation): number {
  if (loc === 'CENTRAL_KITCHEN') return m.centralKitchenQty;
  if (loc === 'MAIN_KITCHEN') return m.mainKitchenQty;
  return m.outletQty;
}

function setLocQty(m: RawMaterialItem, loc: StockLocation, val: number) {
  const clean = Number(Math.max(0, val).toFixed(3));
  if (loc === 'CENTRAL_KITCHEN') m.centralKitchenQty = clean;
  else if (loc === 'MAIN_KITCHEN') m.mainKitchenQty = clean;
  else m.outletQty = clean;
}

export async function GET() {
  const db = await ensureSupabaseHydrated();
  return NextResponse.json({
    rawMaterials: db.rawMaterials || [],
    transfers: db.stockTransfers || [],
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'CASHIER', 'KITCHEN']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const materialId = String(body.materialId || '');
  const fromLocation = body.fromLocation as StockLocation;
  const toLocation = body.toLocation as StockLocation;
  const quantity = Number(body.quantity || 0);
  const validLocs: StockLocation[] = ['CENTRAL_KITCHEN', 'MAIN_KITCHEN', 'OUTLET'];

  if (!materialId || !validLocs.includes(fromLocation) || !validLocs.includes(toLocation)) {
    return NextResponse.json({ error: 'Valid material and locations required' }, { status: 400 });
  }
  if (fromLocation === toLocation) {
    return NextResponse.json({ error: 'Source and destination locations must differ' }, { status: 400 });
  }
  if (quantity <= 0) {
    return NextResponse.json({ error: 'Transfer quantity must be positive' }, { status: 400 });
  }

  const db = await ensureSupabaseHydrated();
  const mat = (db.rawMaterials || []).find((m) => m.id === materialId);
  if (!mat) {
    return NextResponse.json({ error: 'Material not found' }, { status: 404 });
  }

  const available = getLocQty(mat, fromLocation);
  if (available < quantity) {
    return NextResponse.json(
      { error: `Insufficient stock in ${fromLocation.replace('_', ' ')} (${available} ${mat.unit} available)` },
      { status: 400 }
    );
  }

  setLocQty(mat, fromLocation, available - quantity);
  setLocQty(mat, toLocation, getLocQty(mat, toLocation) + quantity);
  mat.updatedAt = new Date().toISOString();

  const transfer = {
    id: `tr-${Date.now()}`,
    materialId: mat.id,
    materialName: mat.name,
    quantity,
    unit: mat.unit,
    fromLocation,
    toLocation,
    costValue: Math.round(quantity * mat.unitCost),
    notes: body.notes ? String(body.notes).trim() : `Transferred by ${session.name}`,
    createdAt: new Date().toISOString(),
  };

  db.stockTransfers = db.stockTransfers || [];
  db.stockTransfers.unshift(transfer);
  writeDB(db);

  return NextResponse.json({ transfer, material: mat }, { status: 201 });
}
