import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, writeDB } from '@/lib/db';
import { computeLiveEODSummary } from '@/lib/erp';
import { requireStaffRole } from '@/lib/auth';
import type { EODReportRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get('date') || undefined;
  const actualParam = searchParams.get('actualCash');
  const actualCash = actualParam !== null && actualParam !== '' ? Number(actualParam) : undefined;

  const db = await ensureSupabaseHydrated();
  const liveEod = computeLiveEODSummary(db, dateParam, actualCash);

  return NextResponse.json({
    liveEod,
    history: db.eodReports || [],
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'CASHIER']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const db = await ensureSupabaseHydrated();

  if (typeof body.openingCash === 'number' && body.openingCash >= 0) {
    db.openingCashFloat = Math.round(body.openingCash);
  }

  const businessDate = String(body.businessDate || new Date().toISOString().slice(0, 10));
  const actualCashCounted = Math.round(Number(body.actualCashCounted ?? 0));
  const summary = computeLiveEODSummary(db, businessDate, actualCashCounted);

  const report: EODReportRecord = {
    id: `eod-${Date.now()}`,
    ...summary,
    closedBy: session.name,
    notes: body.notes ? String(body.notes).trim() : undefined,
    closedAt: new Date().toISOString(),
  };

  db.eodReports = db.eodReports || [];
  db.eodReports.unshift(report);
  writeDB(db);

  return NextResponse.json({ report }, { status: 201 });
}
