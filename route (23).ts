import { NextResponse } from 'next/server';
import { writeDB } from '@/lib/db';
import { requireFinancialAccess } from '@/lib/payroll-auth';
import {
  getMonthKey,
  postSalaryPaymentAccounting,
  postStaffAdvanceAccounting,
  postStaffFoodAccounting,
  recalculateEmployeeMonthlyPayroll,
  recordPayrollAuditLog,
  syncAllPayrollsForMonth,
} from '@/lib/payroll';
import type {
  EmploymentStatus,
  FinanceAccountType,
  StaffLedgerTxType,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = await requireFinancialAccess();
  if (!auth.ok) return auth.response;

  const { db, actor } = auth.context;
  const { searchParams } = new URL(request.url);
  const monthKey = getMonthKey(searchParams.get('month') || undefined);

  const payrolls = syncAllPayrollsForMonth(db, monthKey);
  const profiles = db.staffProfiles || [];
  const transactions = (db.staffLedgerTransactions || []).filter(
    (t) => !searchParams.get('month') || t.monthKey === monthKey
  );

  const totalMonthlySalaries = payrolls.reduce((s, p) => s + p.netSalaryPayable, 0);
  const totalBasicSalaries = payrolls.reduce((s, p) => s + p.basicSalary, 0);
  const totalAdvances = payrolls.reduce((s, p) => s + p.salaryAdvances, 0);
  const totalFoodExpenses = payrolls.reduce((s, p) => s + p.personalFoodExpenses, 0);
  const totalOtherDeductions = payrolls.reduce((s, p) => s + p.otherDeductions, 0);
  const totalBonuses = payrolls.reduce((s, p) => s + p.bonuses, 0);
  const totalPaid = payrolls.reduce((s, p) => s + p.paidAmount, 0);
  const totalOutstanding = payrolls.reduce((s, p) => s + p.remainingPayable, 0);

  // Build 6-month payroll trend chart data
  const baseDate = new Date(`${monthKey}-01T00:00:00Z`);
  const monthlyChart: { month: string; netPayable: number; paid: number; advances: number; food: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() - i, 1));
    const mk = d.toISOString().slice(0, 7);
    const recs = syncAllPayrollsForMonth(db, mk);
    monthlyChart.push({
      month: mk,
      netPayable: recs.reduce((s, r) => s + r.netSalaryPayable, 0),
      paid: recs.reduce((s, r) => s + r.paidAmount, 0),
      advances: recs.reduce((s, r) => s + r.salaryAdvances, 0),
      food: recs.reduce((s, r) => s + r.personalFoodExpenses, 0),
    });
  }

  // Re-sync requested month at end
  const activeMonthPayrolls = syncAllPayrollsForMonth(db, monthKey);

  return NextResponse.json({
    monthKey,
    currentActor: {
      id: actor.id,
      name: actor.name,
      email: actor.email,
      role: actor.role,
      hasFinancialAccess:
        actor.role === 'OWNER' || actor.role === 'ACCOUNTANT' || Boolean(actor.hasFinancialAccess),
    },
    profiles,
    payrolls: activeMonthPayrolls,
    transactions,
    totals: {
      totalMonthlySalaries,
      totalBasicSalaries,
      totalAdvances,
      totalFoodExpenses,
      totalOtherDeductions,
      totalBonuses,
      totalPaid,
      totalOutstanding,
    },
    monthlyChart,
    auditLogs: (db.payrollAuditLogs || []).slice(0, 80),
    staffUsersForPermissions:
      actor.role === 'OWNER'
        ? db.staffUsers.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            active: u.active,
            hasFinancialAccess:
              u.role === 'OWNER' || u.role === 'ACCOUNTANT' || Boolean(u.hasFinancialAccess),
          }))
        : [],
  });
}

export async function POST(request: Request) {
  const auth = await requireFinancialAccess();
  if (!auth.ok) return auth.response;

  const { db, actor } = auth.context;
  const body = await request.json();
  const action = String(body.action || '');
  const now = new Date().toISOString();

  db.staffProfiles = db.staffProfiles || [];
  db.staffLedgerTransactions = db.staffLedgerTransactions || [];
  db.monthlyPayrolls = db.monthlyPayrolls || [];
  db.payrollAuditLogs = db.payrollAuditLogs || [];

  // 1. ADD NEW STAFF PROFILE
  if (action === 'ADD_STAFF') {
    const fullName = String(body.fullName || '').trim();
    const jobTitle = String(body.jobTitle || '').trim();
    const department = String(body.department || 'Operations').trim();
    const phone = String(body.phone || '').trim();
    const basicMonthlySalary = Math.max(0, Number(body.basicMonthlySalary || 0));

    if (!fullName || !jobTitle) {
      return NextResponse.json({ error: 'Full name and job title are required' }, { status: 400 });
    }

    const nextNum = 101 + db.staffProfiles.length;
    const requestedCode = String(body.staffCode || `EMP-${nextNum}`).trim().toUpperCase();
    if (db.staffProfiles.some((s) => s.staffCode.toUpperCase() === requestedCode)) {
      return NextResponse.json({ error: `Staff ID ${requestedCode} already exists` }, { status: 409 });
    }

    const profile = {
      id: `emp-${Date.now()}`,
      staffCode: requestedCode,
      fullName,
      jobTitle,
      department,
      phone,
      email: body.email ? String(body.email).trim() : undefined,
      cnic: body.cnic ? String(body.cnic).trim() : undefined,
      employmentStatus: (['ACTIVE', 'ON_LEAVE', 'INACTIVE'].includes(String(body.employmentStatus))
        ? body.employmentStatus
        : 'ACTIVE') as EmploymentStatus,
      active: body.employmentStatus !== 'INACTIVE',
      basicMonthlySalary,
      joinDate: String(body.joinDate || now.slice(0, 10)),
      notes: body.notes ? String(body.notes).trim() : undefined,
      createdAt: now,
      updatedAt: now,
    };

    db.staffProfiles.push(profile);
    recalculateEmployeeMonthlyPayroll(db, profile.id, getMonthKey());
    recordPayrollAuditLog(db, {
      actor,
      action: 'ADD_STAFF_PROFILE',
      targetStaffId: profile.id,
      targetStaffName: profile.fullName,
      details: `Added ${profile.staffCode} (${profile.jobTitle}, Basic Salary Rs. ${basicMonthlySalary})`,
    });
    writeDB(db);
    return NextResponse.json({ profile }, { status: 201 });
  }

  // 2. UPDATE STAFF PROFILE & SALARY
  if (action === 'UPDATE_STAFF') {
    const staffId = String(body.staffId || '');
    const profile = db.staffProfiles.find((s) => s.id === staffId);
    if (!profile) {
      return NextResponse.json({ error: 'Staff profile not found' }, { status: 404 });
    }

    const prevSalary = profile.basicMonthlySalary;
    if (body.fullName !== undefined) profile.fullName = String(body.fullName).trim();
    if (body.jobTitle !== undefined) profile.jobTitle = String(body.jobTitle).trim();
    if (body.department !== undefined) profile.department = String(body.department).trim();
    if (body.phone !== undefined) profile.phone = String(body.phone).trim();
    if (body.email !== undefined) profile.email = String(body.email).trim() || undefined;
    if (body.cnic !== undefined) profile.cnic = String(body.cnic).trim() || undefined;
    if (body.basicMonthlySalary !== undefined) {
      profile.basicMonthlySalary = Math.max(0, Number(body.basicMonthlySalary || 0));
    }
    if (['ACTIVE', 'ON_LEAVE', 'INACTIVE'].includes(String(body.employmentStatus))) {
      profile.employmentStatus = body.employmentStatus as EmploymentStatus;
      profile.active = body.employmentStatus !== 'INACTIVE';
    }
    profile.updatedAt = now;

    const monthKey = getMonthKey(body.monthKey);
    recalculateEmployeeMonthlyPayroll(db, profile.id, monthKey);

    recordPayrollAuditLog(db, {
      actor,
      action: 'UPDATE_STAFF_PROFILE',
      targetStaffId: profile.id,
      targetStaffName: profile.fullName,
      details: `Updated ${profile.staffCode} (${profile.jobTitle}, Basic Salary: Rs. ${prevSalary} -> Rs. ${profile.basicMonthlySalary}, Status: ${profile.employmentStatus})`,
    });
    writeDB(db);
    return NextResponse.json({ profile });
  }

  // 3. TOGGLE STAFF ACTIVE / DEACTIVATE
  if (action === 'TOGGLE_STAFF_ACTIVE') {
    const staffId = String(body.staffId || '');
    const profile = db.staffProfiles.find((s) => s.id === staffId);
    if (!profile) {
      return NextResponse.json({ error: 'Staff profile not found' }, { status: 404 });
    }
    profile.active = !profile.active;
    profile.employmentStatus = profile.active ? 'ACTIVE' : 'INACTIVE';
    profile.updatedAt = now;

    recordPayrollAuditLog(db, {
      actor,
      action: profile.active ? 'ACTIVATE_STAFF' : 'DEACTIVATE_STAFF',
      targetStaffId: profile.id,
      targetStaffName: profile.fullName,
      details: `${profile.staffCode} marked ${profile.employmentStatus}`,
    });
    writeDB(db);
    return NextResponse.json({ profile });
  }

  // 4. ADD LEDGER TRANSACTION (Personal Food / Salary Advance / Other Deduction / Bonus / Adjustment)
  if (action === 'ADD_LEDGER_TX') {
    const staffId = String(body.staffId || '');
    const profile = db.staffProfiles.find((s) => s.id === staffId);
    if (!profile) {
      return NextResponse.json({ error: 'Staff profile not found' }, { status: 404 });
    }

    const type = String(body.type || '') as StaffLedgerTxType;
    if (
      !['PERSONAL_FOOD', 'SALARY_ADVANCE', 'OTHER_DEDUCTION', 'BONUS', 'ADJUSTMENT'].includes(type)
    ) {
      return NextResponse.json({ error: 'Invalid transaction type' }, { status: 400 });
    }

    const amount = Math.round(Number(body.amount || 0));
    if (amount <= 0) {
      return NextResponse.json({ error: 'Amount must be greater than 0' }, { status: 400 });
    }

    const date = String(body.date || now.slice(0, 10)).slice(0, 10);
    const monthKey = getMonthKey(date);
    const paymentMethod = (['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'RAAST'].includes(
      String(body.paymentMethod)
    )
      ? body.paymentMethod
      : 'CASH') as FinanceAccountType;

    const tx = {
      id: `sltx-${Date.now()}`,
      staffId: profile.id,
      staffCode: profile.staffCode,
      staffName: profile.fullName,
      date,
      monthKey,
      type,
      amount,
      isNegativeAdjustment: type === 'ADJUSTMENT' ? Boolean(body.isNegativeAdjustment) : undefined,
      paymentMethod: type === 'SALARY_ADVANCE' ? paymentMethod : undefined,
      description: String(body.description || type.replace('_', ' ')).trim(),
      reason: body.reason ? String(body.reason).trim() : undefined,
      recordedBy: actor.name,
      createdAt: now,
    };

    db.staffLedgerTransactions.unshift(tx);

    // Double-Entry Accounting integration (zero duplicate salary expense)
    if (type === 'SALARY_ADVANCE') {
      postStaffAdvanceAccounting(db, tx);
    } else if (type === 'PERSONAL_FOOD') {
      postStaffFoodAccounting(db, tx);
    }

    const payroll = recalculateEmployeeMonthlyPayroll(db, profile.id, monthKey);
    recordPayrollAuditLog(db, {
      actor,
      action: `ADD_${type}`,
      targetStaffId: profile.id,
      targetStaffName: profile.fullName,
      details: `${profile.staffCode} ${type}: Rs. ${amount} on ${date} (${tx.description})`,
    });

    writeDB(db);
    return NextResponse.json({ transaction: tx, payroll }, { status: 201 });
  }

  // 5. PAY MONTHLY SALARY (Mark Paid or Partially Paid)
  if (action === 'PAY_SALARY') {
    const staffId = String(body.staffId || '');
    const monthKey = getMonthKey(body.monthKey);
    const payroll = recalculateEmployeeMonthlyPayroll(db, staffId, monthKey);
    if (!payroll) {
      return NextResponse.json({ error: 'Staff payroll record not found' }, { status: 404 });
    }

    const payAmountNow = Math.round(Number(body.amount || payroll.remainingPayable));
    if (payAmountNow <= 0) {
      return NextResponse.json({ error: 'Payment amount must be greater than 0' }, { status: 400 });
    }
    if (payAmountNow > payroll.remainingPayable) {
      return NextResponse.json(
        { error: `Payment exceeds remaining net payable (Rs. ${payroll.remainingPayable})` },
        { status: 400 }
      );
    }

    const method = (['CASH', 'BANK', 'JAZZCASH', 'EASYPAISA', 'RAAST'].includes(
      String(body.paymentMethod)
    )
      ? body.paymentMethod
      : 'CASH') as FinanceAccountType;
    const paymentDate = String(body.paymentDate || now.slice(0, 10)).slice(0, 10);

    postSalaryPaymentAccounting(db, {
      payroll,
      payAmountNow,
      method,
      paymentDate,
    });

    payroll.paidAmount += payAmountNow;
    payroll.remainingPayable = Math.max(0, payroll.netSalaryPayable - payroll.paidAmount);
    payroll.status = payroll.remainingPayable <= 0 ? 'PAID' : 'PARTIAL';
    payroll.paymentDate = paymentDate;
    payroll.paymentMethod = method;
    payroll.paidBy = actor.name;
    if (body.notes) payroll.notes = String(body.notes).trim();
    payroll.updatedAt = now;

    recordPayrollAuditLog(db, {
      actor,
      action: 'PAY_MONTHLY_SALARY',
      targetStaffId: payroll.staffId,
      targetStaffName: payroll.staffName,
      details: `Paid Rs. ${payAmountNow} (${payroll.status}) for ${monthKey} via ${method}. Remaining: Rs. ${payroll.remainingPayable}`,
    });

    writeDB(db);
    return NextResponse.json({ payroll });
  }

  // 6. OWNER-ONLY: GRANT OR REVOKE ACCOUNTANT / FINANCIAL PERMISSIONS
  if (action === 'TOGGLE_FINANCIAL_PERMISSION') {
    if (actor.role !== 'OWNER') {
      return NextResponse.json(
        { error: 'Only Owner/Admin can grant or revoke accountant financial permissions.' },
        { status: 403 }
      );
    }
    const userId = String(body.userId || '');
    const targetUser = db.staffUsers.find((u) => u.id === userId);
    if (!targetUser) {
      return NextResponse.json({ error: 'Staff login account not found' }, { status: 404 });
    }
    if (targetUser.role === 'OWNER') {
      return NextResponse.json({ error: 'Owner permissions cannot be revoked' }, { status: 400 });
    }

    targetUser.hasFinancialAccess = !targetUser.hasFinancialAccess;
    recordPayrollAuditLog(db, {
      actor,
      action: targetUser.hasFinancialAccess ? 'GRANT_FINANCIAL_ACCESS' : 'REVOKE_FINANCIAL_ACCESS',
      targetStaffId: targetUser.id,
      targetStaffName: targetUser.name,
      details: `${targetUser.hasFinancialAccess ? 'Granted' : 'Revoked'} financial & payroll access for ${targetUser.email} (${targetUser.role})`,
    });

    writeDB(db);
    return NextResponse.json({
      user: {
        id: targetUser.id,
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
        hasFinancialAccess: Boolean(targetUser.hasFinancialAccess),
      },
    });
  }

  return NextResponse.json({ error: 'Unsupported payroll action' }, { status: 400 });
}
