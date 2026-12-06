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
    status: 'CLOSED',
  };

  db.eodReports = db.eodReports || [];
  db.eodReports.unshift(report);
  writeDB(db);

  return NextResponse.json({ report }, { status: 201 });
}

export async function PATCH(request: Request) {
  const session = await requireStaffRole(['OWNER']);
  if (!session) {
    return NextResponse.json(
      { error: 'Only Owner/Manager can reopen a closed EOD cash report.' },
      { status: 403 }
    );
  }

  const body = await request.json();
  const reportId = String(body.reportId || '');
  const reason = String(body.reason || '').trim();
  if (!reportId || !reason) {
    return NextResponse.json(
      { error: 'reportId and an audit reason are required to reopen EOD.' },
      { status: 400 }
    );
  }

  const db = await ensureSupabaseHydrated();
  const report = (db.eodReports || []).find((r) => r.id === reportId);
  if (!report) {
    return NextResponse.json({ error: 'EOD report not found' }, { status: 404 });
  }

  const now = new Date().toISOString();
  report.status = 'REOPENED';
  report.reopenedBy = session.name;
  report.reopenedAt = now;
  report.reopenReason = reason;

  db.financialAuditLogs = db.financialAuditLogs || [];
  db.financialAuditLogs.unshift({
    id: `faudit-${Date.now()}`,
    actorName: session.name,
    actorRole: session.role,
    action: 'EOD_REOPENED',
    entityType: 'EOD_REPORT',
    entityId: report.id,
    previousValue: 'CLOSED',
    updatedValue: 'REOPENED',
    reason,
    createdAt: now,
  });

  writeDB(db);
  return NextResponse.json({ report });
}
