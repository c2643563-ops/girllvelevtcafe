import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, syncExpenseToSupabase, writeDB } from '@/lib/db';
import { ACCOUNT_CODES, mapPaymentMethodToAccountCode, postJournalEntry } from '@/lib/erp';
import { requireStaffRole } from '@/lib/auth';
import type { FinanceAccountType } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await ensureSupabaseHydrated();
  return NextResponse.json({ expenses: db.expenses });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'CASHIER']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const title = String(body.title || '').trim();
  const amount = Number(body.amount || 0);
  const paymentAccount = (['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'RAAST'].includes(
    String(body.paymentAccount || 'CASH')
  )
    ? body.paymentAccount
    : 'CASH') as FinanceAccountType;

  if (!title || amount <= 0) {
    return NextResponse.json({ error: 'Valid expense title and amount required' }, { status: 400 });
  }

  const db = await ensureSupabaseHydrated();
  const expense = {
    id: `exp-${Date.now()}`,
    title,
    category: String(body.category || 'Operations'),
    amount,
    paymentAccount,
    notes: body.notes ? String(body.notes).trim() : undefined,
    recordedBy: session.name,
    createdAt: new Date().toISOString(),
  };

  db.expenses.unshift(expense);
  postJournalEntry(db, {
    eventType: 'EXPENSE_ENTRY',
    description: `Expense: ${expense.title} (${expense.category}) via ${paymentAccount}`,
    referenceId: expense.id,
    lines: [
      { accountCode: ACCOUNT_CODES.OP_EXPENSE, debit: amount },
      { accountCode: mapPaymentMethodToAccountCode(paymentAccount), credit: amount },
    ],
    createdAt: expense.createdAt,
  });

  writeDB(db);
  await syncExpenseToSupabase(expense);
  return NextResponse.json({ expense }, { status: 201 });
}
