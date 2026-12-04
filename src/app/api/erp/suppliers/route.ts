import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, writeDB } from '@/lib/db';
import { ACCOUNT_CODES, mapPaymentMethodToAccountCode, postJournalEntry } from '@/lib/erp';
import { requireStaffRole } from '@/lib/auth';
import type { FinanceAccountType } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await ensureSupabaseHydrated();
  return NextResponse.json({
    suppliers: db.suppliers || [],
    purchases: db.purchases || [],
    supplierPayments: db.supplierPayments || [],
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'CASHIER']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const action = String(body.action || 'ADD_SUPPLIER');
  const db = await ensureSupabaseHydrated();
  const now = new Date().toISOString();

  if (action === 'PAY_SUPPLIER') {
    const supplierId = String(body.supplierId || '');
    const amount = Math.round(Number(body.amount || 0));
    const method = (['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'RAAST'].includes(String(body.method))
      ? body.method
      : 'CASH') as FinanceAccountType;

    const supplier = (db.suppliers || []).find((s) => s.id === supplierId);
    if (!supplier) {
      return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
    }
    if (amount <= 0) {
      return NextResponse.json({ error: 'Payment amount must be greater than zero' }, { status: 400 });
    }

    supplier.balanceOwed = Math.max(0, supplier.balanceOwed - amount);
    supplier.totalPaid += amount;

    const payRec = {
      id: `spay-${Date.now()}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      amount,
      method,
      reference: String(body.reference || `SP-${Date.now().toString().slice(-6)}`).trim(),
      notes: body.notes ? String(body.notes).trim() : undefined,
      createdAt: now,
    };

    db.supplierPayments = db.supplierPayments || [];
    db.supplierPayments.unshift(payRec);

    // Double-entry: Debit Accounts Payable (decrease liability), Credit Cash/Bank/Wallet
    postJournalEntry(db, {
      eventType: 'SUPPLIER_PAYMENT',
      description: `Paid supplier ${supplier.name} via ${method}`,
      referenceId: payRec.id,
      lines: [
        { accountCode: ACCOUNT_CODES.AP, debit: amount },
        { accountCode: mapPaymentMethodToAccountCode(method), credit: amount },
      ],
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ supplierPayment: payRec, supplier }, { status: 201 });
  }

  // ADD_SUPPLIER
  const name = String(body.name || '').trim();
  if (!name) {
    return NextResponse.json({ error: 'Supplier name is required' }, { status: 400 });
  }

  const supplier = {
    id: `sup-${Date.now()}`,
    name,
    contactPerson: String(body.contactPerson || 'Sales Desk').trim(),
    phone: String(body.phone || '').trim(),
    category: String(body.category || 'General Supplies').trim(),
    creditLimit: Math.max(0, Number(body.creditLimit || 100000)),
    balanceOwed: 0,
    totalPurchased: 0,
    totalPaid: 0,
    createdAt: now,
  };

  db.suppliers = db.suppliers || [];
  db.suppliers.unshift(supplier);
  writeDB(db);
  return NextResponse.json({ supplier }, { status: 201 });
}
