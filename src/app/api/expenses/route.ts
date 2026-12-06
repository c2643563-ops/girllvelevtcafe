import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, syncExpenseToSupabase, writeDB } from '@/lib/db';
import {
  mapExpenseCategoryToAccountCode,
  mapPaymentMethodToAccountCode,
  postJournalEntry,
} from '@/lib/erp';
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
  const category = String(body.category || 'Operations').trim();
  const expense = {
    id: `exp-${Date.now()}`,
    title,
    category,
    amount: Math.round(amount),
    paymentAccount,
    paidTo: body.paidTo ? String(body.paidTo).trim() : undefined,
    referenceNumber: body.referenceNumber ? String(body.referenceNumber).trim() : undefined,
    approvalStatus: 'APPROVED' as const,
    notes: body.notes ? String(body.notes).trim() : undefined,
    recordedBy: session.name,
    createdAt: new Date().toISOString(),
  };

  db.expenses.unshift(expense);
  postJournalEntry(db, {
    eventType: 'EXPENSE_ENTRY',
    description: `Expense: ${expense.title} (${expense.category})${expense.paidTo ? ` to ${expense.paidTo}` : ''} via ${paymentAccount}`,
    referenceId: expense.id,
    paymentMethod: paymentAccount,
    createdBy: session.name,
    lines: [
      { accountCode: mapExpenseCategoryToAccountCode(category), debit: Math.round(amount) },
      { accountCode: mapPaymentMethodToAccountCode(paymentAccount), credit: Math.round(amount) },
    ],
    createdAt: expense.createdAt,
  });

  db.financialAuditLogs = db.financialAuditLogs || [];
  db.financialAuditLogs.unshift({
    id: `faud-${Date.now()}`,
    actorName: session.name,
    actorRole: session.role,
    action: 'EXPENSE_ADDED',
    entityType: 'EXPENSE',
    entityId: expense.id,
    updatedValue: `${expense.title}: PKR ${expense.amount} (${paymentAccount})`,
    createdAt: expense.createdAt,
  });

  writeDB(db);
  await syncExpenseToSupabase(expense);
  return NextResponse.json({ expense }, { status: 201 });
}
