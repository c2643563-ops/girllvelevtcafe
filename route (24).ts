import { NextResponse } from 'next/server';
import { requireFinancialAccess } from '@/lib/payroll-auth';
import { buildIndividualStaffStatement, getMonthKey, recalculateEmployeeMonthlyPayroll } from '@/lib/payroll';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireFinancialAccess();
  if (!auth.ok) return auth.response;

  const { db } = auth.context;
  const { searchParams } = new URL(request.url);
  const staffId = String(searchParams.get('staffId') || '');
  const filter = (searchParams.get('filter') || 'monthly') as
    | 'daily'
    | 'weekly'
    | 'monthly'
    | 'custom'
    | 'all';
  const monthKey = getMonthKey(searchParams.get('month') || undefined);
  const fromDate = searchParams.get('from') || undefined;
  const toDate = searchParams.get('to') || undefined;

  if (!staffId) {
    return NextResponse.json({ error: 'staffId is required' }, { status: 400 });
  }

  const statement = buildIndividualStaffStatement(db, staffId, {
    filter,
    monthKey,
    fromDate,
    toDate,
  });

  if (!statement.profile) {
    return NextResponse.json({ error: 'Staff member not found' }, { status: 404 });
  }

  const monthlySummary = recalculateEmployeeMonthlyPayroll(db, staffId, monthKey);
  const transactions = (db.staffLedgerTransactions || []).filter((t) => t.staffId === staffId);

  return NextResponse.json({
    ...statement,
    monthKey,
    monthlySummary,
    transactions,
  });
}
