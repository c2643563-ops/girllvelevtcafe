import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, writeDB } from '@/lib/db';
import {
  ACCOUNT_CODES,
  buildFinancialStatements,
  mapPaymentMethodToAccountCode,
  postJournalEntry,
} from '@/lib/erp';
import { requireStaffRole } from '@/lib/auth';
import type { CustomerCreditRecord, FinanceAccountType } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await ensureSupabaseHydrated();
  const statements = buildFinancialStatements(db);

  return NextResponse.json({
    ...statements,
    journalEntries: db.journalEntries || [],
    customerCredits: db.customerCredits || [],
    suppliers: db.suppliers || [],
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'CASHIER']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const action = String(body.action || '');
  const db = await ensureSupabaseHydrated();
  const now = new Date().toISOString();

  if (action === 'ADD_CUSTOMER_CREDIT') {
    const customerName = String(body.customerName || '').trim();
    const amount = Math.round(Number(body.amount || 0));
    if (!customerName || amount <= 0) {
      return NextResponse.json({ error: 'Customer name and amount required' }, { status: 400 });
    }
    const credit: CustomerCreditRecord = {
      id: `cr-${Date.now()}`,
      customerName,
      phone: body.phone ? String(body.phone).trim() : undefined,
      originalAmount: amount,
      paidAmount: 0,
      remainingBalance: amount,
      status: 'OPEN',
      notes: body.notes ? String(body.notes).trim() : undefined,
      createdAt: now,
      updatedAt: now,
    };
    db.customerCredits = db.customerCredits || [];
    db.customerCredits.unshift(credit);

    postJournalEntry(db, {
      eventType: 'CREDIT_SALE',
      description: `Customer Credit Sale (Udhaar): ${customerName}`,
      referenceId: credit.id,
      lines: [
        { accountCode: ACCOUNT_CODES.AR, debit: amount },
        { accountCode: ACCOUNT_CODES.SALES, credit: amount },
      ],
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ credit }, { status: 201 });
  }

  if (action === 'COLLECT_CUSTOMER_CREDIT') {
    const creditId = String(body.creditId || '');
    const amount = Math.round(Number(body.amount || 0));
    const method = (['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'RAAST'].includes(String(body.method))
      ? body.method
      : 'CASH') as FinanceAccountType;

    const credit = (db.customerCredits || []).find((c) => c.id === creditId);
    if (!credit) {
      return NextResponse.json({ error: 'Credit record not found' }, { status: 404 });
    }
    if (amount <= 0 || amount > credit.remainingBalance) {
      return NextResponse.json(
        { error: `Collection amount must be between 1 and ${credit.remainingBalance}` },
        { status: 400 }
      );
    }

    credit.paidAmount += amount;
    credit.remainingBalance -= amount;
    credit.status = credit.remainingBalance <= 0 ? 'SETTLED' : 'PARTIAL';
    credit.updatedAt = now;

    if (credit.orderId && credit.remainingBalance <= 0) {
      const ord = db.orders.find((o) => o.id === credit.orderId);
      if (ord) {
        ord.paymentStatus = 'PAID';
        ord.paidAt = now;
        ord.updatedAt = now;
      }
    }

    postJournalEntry(db, {
      eventType: 'CREDIT_COLLECTION',
      description: `Customer Udhaar received from ${credit.customerName} via ${method}`,
      referenceId: credit.id,
      lines: [
        { accountCode: mapPaymentMethodToAccountCode(method), debit: amount },
        { accountCode: ACCOUNT_CODES.AR, credit: amount },
      ],
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ credit });
  }

  if (action === 'MANUAL_INCOME') {
    const title = String(body.title || '').trim();
    const amount = Math.round(Number(body.amount || 0));
    const method = (['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'RAAST'].includes(String(body.method))
      ? body.method
      : 'CASH') as FinanceAccountType;
    if (!title || amount <= 0) {
      return NextResponse.json({ error: 'Income description and positive amount required' }, { status: 400 });
    }

    postJournalEntry(db, {
      eventType: 'ORDER_SALE',
      description: `Direct Income: ${title} (${method})`,
      lines: [
        { accountCode: mapPaymentMethodToAccountCode(method), debit: amount },
        { accountCode: ACCOUNT_CODES.SALES, credit: amount },
      ],
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  return NextResponse.json({ error: 'Unknown finance action' }, { status: 400 });
}
