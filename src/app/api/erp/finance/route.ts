import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, syncExpenseToSupabase, writeDB } from '@/lib/db';
import {
  ACCOUNT_CODES,
  buildFinancialStatements,
  mapExpenseCategoryToAccountCode,
  mapPaymentMethodToAccountCode,
  postJournalEntry,
} from '@/lib/erp';
import {
  buildExecutiveFinancePayload,
  type DateFilterKey,
  type DedicatedLedgerKey,
} from '@/lib/finance-engine';
import { requireStaffRole } from '@/lib/auth';
import type {
  BankReconciliationRecord,
  CustomerCreditRecord,
  FinanceAccountType,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const range = (searchParams.get('range') || 'THIS_MONTH') as DateFilterKey;
  const startDate = searchParams.get('startDate') || undefined;
  const endDate = searchParams.get('endDate') || undefined;
  const ledger = (searchParams.get('ledger') || 'GENERAL') as DedicatedLedgerKey;

  const db = await ensureSupabaseHydrated();
  const statements = buildFinancialStatements(db);
  const advanced = buildExecutiveFinancePayload(db, range, startDate, endDate, ledger);

  return NextResponse.json({
    ...statements,
    journalEntries: db.journalEntries || [],
    customerCredits: db.customerCredits || [],
    suppliers: db.suppliers || [],
    purchases: db.purchases || [],
    supplierPayments: db.supplierPayments || [],
    rawMaterials: db.rawMaterials || [],
    eodReports: db.eodReports || [],
    orders: (db.orders || []).slice(0, 120),
    advanced,
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'ACCOUNTANT', 'CASHIER']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const action = String(body.action || '');
  const db = await ensureSupabaseHydrated();
  const now = new Date().toISOString();

  db.financialAuditLogs = db.financialAuditLogs || [];

  const isFinLeader = session.role === 'OWNER' || session.role === 'ACCOUNTANT' || Boolean(session.hasFinancialAccess);

  const validMethod = (m: unknown): FinanceAccountType =>
    (['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'RAAST'].includes(String(m))
      ? String(m)
      : 'CASH') as FinanceAccountType;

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
      paymentMethod: 'CREDIT',
      createdBy: session.name,
      lines: [
        { accountCode: ACCOUNT_CODES.AR, debit: amount },
        { accountCode: ACCOUNT_CODES.SALES, credit: amount },
      ],
      createdAt: now,
    });

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'CUSTOMER_CREDIT_CREATED',
      entityType: 'CUSTOMER_CREDIT',
      entityId: credit.id,
      updatedValue: `${customerName}: PKR ${amount}`,
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ credit }, { status: 201 });
  }

  if (action === 'COLLECT_CUSTOMER_CREDIT') {
    const creditId = String(body.creditId || '');
    const amount = Math.round(Number(body.amount || 0));
    const method = validMethod(body.method);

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

    const prevBal = credit.remainingBalance;
    credit.paidAmount += amount;
    credit.remainingBalance -= amount;
    credit.status = credit.remainingBalance <= 0 ? 'SETTLED' : 'PARTIAL';
    credit.updatedAt = now;

    if (credit.orderId && credit.remainingBalance <= 0) {
      const ord = db.orders.find((o) => o.id === credit.orderId);
      if (ord) {
        ord.paymentStatus = 'PAID';
        ord.paidAmount = ord.total;
        ord.remainingBalance = 0;
        ord.paidAt = now;
        ord.updatedAt = now;
      }
    }

    postJournalEntry(db, {
      eventType: 'CREDIT_COLLECTION',
      description: `Customer Udhaar received from ${credit.customerName} via ${method}`,
      referenceId: `${credit.id}-${Date.now()}`,
      paymentMethod: method,
      createdBy: session.name,
      lines: [
        { accountCode: mapPaymentMethodToAccountCode(method), debit: amount },
        { accountCode: ACCOUNT_CODES.AR, credit: amount },
      ],
      createdAt: now,
    });

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'CUSTOMER_CREDIT_COLLECTED',
      entityType: 'CUSTOMER_CREDIT',
      entityId: credit.id,
      previousValue: `Remaining: PKR ${prevBal}`,
      updatedValue: `Collected PKR ${amount} via ${method} -> Remaining: PKR ${credit.remainingBalance}`,
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ credit });
  }

  if (action === 'MANUAL_INCOME') {
    const title = String(body.title || '').trim();
    const amount = Math.round(Number(body.amount || 0));
    const method = validMethod(body.method);
    if (!title || amount <= 0) {
      return NextResponse.json({ error: 'Income description and positive amount required' }, { status: 400 });
    }

    const ref = `inc-${Date.now()}`;
    postJournalEntry(db, {
      eventType: 'ORDER_SALE',
      description: `Other Income / Catering: ${title} (${method})`,
      referenceId: ref,
      paymentMethod: method,
      createdBy: session.name,
      lines: [
        { accountCode: mapPaymentMethodToAccountCode(method), debit: amount },
        { accountCode: ACCOUNT_CODES.OTHER_INCOME, credit: amount },
      ],
      createdAt: now,
    });

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'MANUAL_INCOME_POSTED',
      entityType: 'JOURNAL_ENTRY',
      entityId: ref,
      updatedValue: `${title}: PKR ${amount} via ${method}`,
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  if (action === 'RECORD_EXPENSE') {
    const title = String(body.title || '').trim();
    const category = String(body.category || 'Utilities & Operations').trim();
    const amount = Math.round(Number(body.amount || 0));
    const paymentAccount = validMethod(body.paymentAccount);
    if (!title || amount <= 0) {
      return NextResponse.json({ error: 'Expense title and amount required' }, { status: 400 });
    }

    const expense = {
      id: `exp-${Date.now()}`,
      title,
      category,
      amount,
      paymentAccount,
      paidTo: body.paidTo ? String(body.paidTo).trim() : undefined,
      referenceNumber: body.referenceNumber ? String(body.referenceNumber).trim() : undefined,
      approvalStatus: 'APPROVED' as const,
      notes: body.notes ? String(body.notes).trim() : undefined,
      recordedBy: session.name,
      createdAt: now,
    };

    db.expenses.unshift(expense);
    postJournalEntry(db, {
      eventType: 'EXPENSE_ENTRY',
      description: `Expense: ${expense.title} (${expense.category})${expense.paidTo ? ` paid to ${expense.paidTo}` : ''} via ${paymentAccount}`,
      referenceId: expense.id,
      paymentMethod: paymentAccount,
      createdBy: session.name,
      lines: [
        { accountCode: mapExpenseCategoryToAccountCode(category), debit: amount },
        { accountCode: mapPaymentMethodToAccountCode(paymentAccount), credit: amount },
      ],
      createdAt: now,
    });

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'EXPENSE_RECORDED',
      entityType: 'EXPENSE',
      entityId: expense.id,
      updatedValue: `${title} (${category}): PKR ${amount} via ${paymentAccount}`,
      createdAt: now,
    });

    writeDB(db);
    await syncExpenseToSupabase(expense);
    return NextResponse.json({ expense }, { status: 201 });
  }

  if (action === 'CREATE_EXPENSE_CATEGORY') {
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Category name required' }, { status: 400 });
    }
    db.customExpenseCategories = db.customExpenseCategories || [];
    if (!db.customExpenseCategories.includes(name)) {
      db.customExpenseCategories.push(name);
    }
    writeDB(db);
    return NextResponse.json({ categories: db.customExpenseCategories });
  }

  // Sensitive owner/accountant-only actions below
  if (!isFinLeader) {
    return NextResponse.json(
      { error: 'Forbidden: Owner or Accountant permission required for this accounting action' },
      { status: 403 }
    );
  }

  if (action === 'OWNER_CAPITAL') {
    const amount = Math.round(Number(body.amount || 0));
    const method = validMethod(body.method);
    const notes = String(body.notes || 'Owner Capital Injection').trim();
    if (amount <= 0) {
      return NextResponse.json({ error: 'Positive capital amount required' }, { status: 400 });
    }

    const ref = `cap-${Date.now()}`;
    postJournalEntry(db, {
      eventType: 'OWNER_CAPITAL',
      description: `Owner Investment: ${notes} via ${method}`,
      referenceId: ref,
      paymentMethod: method,
      createdBy: session.name,
      lines: [
        { accountCode: mapPaymentMethodToAccountCode(method), debit: amount },
        { accountCode: ACCOUNT_CODES.EQUITY, credit: amount },
      ],
      createdAt: now,
    });

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'OWNER_CAPITAL_INVESTED',
      entityType: 'EQUITY',
      entityId: ref,
      updatedValue: `PKR ${amount} via ${method}`,
      reason: notes,
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  if (action === 'OWNER_DRAWING') {
    const amount = Math.round(Number(body.amount || 0));
    const method = validMethod(body.method);
    const notes = String(body.notes || 'Owner Withdrawal / Drawing').trim();
    if (amount <= 0) {
      return NextResponse.json({ error: 'Positive withdrawal amount required' }, { status: 400 });
    }

    const ref = `drw-${Date.now()}`;
    postJournalEntry(db, {
      eventType: 'OWNER_DRAWING',
      description: `Owner Drawing: ${notes} via ${method}`,
      referenceId: ref,
      paymentMethod: method,
      createdBy: session.name,
      lines: [
        { accountCode: ACCOUNT_CODES.OWNER_DRAWINGS, debit: amount },
        { accountCode: mapPaymentMethodToAccountCode(method), credit: amount },
      ],
      createdAt: now,
    });

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'OWNER_DRAWING_RECORDED',
      entityType: 'EQUITY',
      entityId: ref,
      updatedValue: `PKR ${amount} withdrawn via ${method}`,
      reason: notes,
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  if (action === 'FIXED_ASSET_PURCHASE') {
    const title = String(body.title || 'Cafe Equipment / Furniture').trim();
    const amount = Math.round(Number(body.amount || 0));
    const method = validMethod(body.method);
    if (amount <= 0) {
      return NextResponse.json({ error: 'Positive asset amount required' }, { status: 400 });
    }
    const ref = `ast-${Date.now()}`;
    postJournalEntry(db, {
      eventType: 'FIXED_ASSET_PURCHASE',
      description: `Fixed Asset Purchase: ${title} via ${method}`,
      referenceId: ref,
      paymentMethod: method,
      createdBy: session.name,
      lines: [
        { accountCode: ACCOUNT_CODES.EQUIPMENT, debit: amount },
        { accountCode: mapPaymentMethodToAccountCode(method), credit: amount },
      ],
      createdAt: now,
    });

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'FIXED_ASSET_PURCHASED',
      entityType: 'ASSET',
      entityId: ref,
      updatedValue: `${title}: PKR ${amount} via ${method}`,
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  if (action === 'REVERSE_JOURNAL_ENTRY') {
    const entryId = String(body.entryId || '');
    const reason = String(body.reason || 'Accounting adjustment reversal').trim();
    const original = (db.journalEntries || []).find((j) => j.id === entryId);
    if (!original) {
      return NextResponse.json({ error: 'Journal entry not found' }, { status: 404 });
    }
    if (original.status === 'REVERSED') {
      return NextResponse.json({ error: 'This entry has already been reversed' }, { status: 400 });
    }

    original.status = 'REVERSED';
    const reversal = postJournalEntry(db, {
      eventType: 'REVERSAL_ADJUSTMENT',
      description: `REVERSAL of ${original.entryNumber}: ${original.description} (${reason})`,
      referenceId: original.id,
      voucherNumber: `REV-${original.entryNumber}`,
      paymentMethod: original.paymentMethod || 'SYSTEM',
      createdBy: session.name,
      reversedEntryId: original.id,
      lines: original.lines.map((l) => ({
        accountCode: l.accountCode,
        debit: l.credit,
        credit: l.debit,
      })),
      createdAt: now,
    });

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'JOURNAL_ENTRY_REVERSED',
      entityType: 'JOURNAL_ENTRY',
      entityId: original.id,
      previousValue: `${original.entryNumber} (${original.totalDebit})`,
      updatedValue: `${reversal.entryNumber} Reversal Posted`,
      reason,
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ reversal }, { status: 201 });
  }

  if (action === 'RECONCILE_ACCOUNT') {
    const accountCode = String(body.accountCode || ACCOUNT_CODES.CASH);
    const statementBalance = Math.round(Number(body.statementBalance ?? 0));
    const statementDate = String(body.statementDate || now.slice(0, 10));
    const notes = body.notes ? String(body.notes).trim() : undefined;

    const acc = (db.accounts || []).find((a) => a.code === accountCode);
    if (!acc) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }

    const diff = statementBalance - acc.balance;
    const rec: BankReconciliationRecord = {
      id: `recon-${Date.now()}`,
      accountCode: acc.code,
      accountName: acc.name,
      statementDate,
      systemBalance: acc.balance,
      statementBalance,
      difference: diff,
      status: diff === 0 ? 'MATCHED' : 'DISCREPANCY',
      notes,
      reconciledBy: session.name,
      createdAt: now,
    };

    db.bankReconciliations = db.bankReconciliations || [];
    db.bankReconciliations.unshift(rec);

    db.financialAuditLogs.unshift({
      id: `faud-${Date.now()}`,
      actorName: session.name,
      actorRole: session.role,
      action: 'ACCOUNT_RECONCILED',
      entityType: 'RECONCILIATION',
      entityId: rec.id,
      updatedValue: `${acc.name}: System ${acc.balance} vs Statement ${statementBalance} (${rec.status})`,
      reason: notes,
      createdAt: now,
    });

    writeDB(db);
    return NextResponse.json({ reconciliation: rec }, { status: 201 });
  }

  return NextResponse.json({ error: 'Unknown finance action' }, { status: 400 });
}
