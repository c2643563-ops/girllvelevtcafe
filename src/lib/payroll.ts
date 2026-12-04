import {
  ACCOUNT_CODES,
  ensurePayrollAccountsExist,
  mapPaymentMethodToAccountCode,
  postJournalEntry,
} from './erp';
import type {
  FinanceAccountType,
  MonthlyPayrollRecord,
  PayrollAuditLog,
  StaffEmployeeProfile,
  StaffLedgerTransaction,
  StaffUser,
  VelvetDatabase,
} from './types';

export function getMonthKey(dateStr?: string): string {
  if (dateStr && /^\d{4}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 7);
  }
  return new Date().toISOString().slice(0, 7);
}

export function createPayrollSeedData(): {
  staffProfiles: StaffEmployeeProfile[];
  staffLedgerTransactions: StaffLedgerTransaction[];
  monthlyPayrolls: MonthlyPayrollRecord[];
  payrollAuditLogs: PayrollAuditLog[];
} {
  const now = new Date().toISOString();
  const currentMonth = getMonthKey(now);
  const d01 = `${currentMonth}-01`;
  const d04 = `${currentMonth}-04`;
  const d07 = `${currentMonth}-07`;
  const d10 = `${currentMonth}-10`;

  const staffProfiles: StaffEmployeeProfile[] = [
    {
      id: 'emp-101',
      staffCode: 'EMP-101',
      fullName: 'Chef Hamza Siddiqui',
      jobTitle: 'Head Grill Chef',
      department: 'Kitchen',
      phone: '0300-4411220',
      email: 'kitchen@cafetime.pk',
      cnic: '35202-4451234-1',
      employmentStatus: 'ACTIVE',
      active: true,
      basicMonthlySalary: 45000,
      joinDate: '2025-06-01',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-102',
      staffCode: 'EMP-102',
      fullName: 'Zainab Tariq',
      jobTitle: 'Senior POS Cashier',
      department: 'Front Desk & POS',
      phone: '0321-7788990',
      email: 'cashier@cafetime.pk',
      cnic: '35201-8891234-2',
      employmentStatus: 'ACTIVE',
      active: true,
      basicMonthlySalary: 35000,
      joinDate: '2025-07-15',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-103',
      staffCode: 'EMP-103',
      fullName: 'Bilal Ahmed',
      jobTitle: 'Floor Captain / Waiter',
      department: 'Dining & Service',
      phone: '0333-5566771',
      cnic: '31303-1122334-5',
      employmentStatus: 'ACTIVE',
      active: true,
      basicMonthlySalary: 28000,
      joinDate: '2025-09-01',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-104',
      staffCode: 'EMP-104',
      fullName: 'Usman Raza',
      jobTitle: 'Specialty Barista',
      department: 'Cafe Bar',
      phone: '0345-9900112',
      cnic: '31303-7766554-3',
      employmentStatus: 'ACTIVE',
      active: true,
      basicMonthlySalary: 32000,
      joinDate: '2025-10-10',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'emp-105',
      staffCode: 'EMP-105',
      fullName: 'Sanaullah Khan',
      jobTitle: 'Steward & Prep Helper',
      department: 'Kitchen',
      phone: '0301-2233445',
      cnic: '31303-3344556-7',
      employmentStatus: 'ACTIVE',
      active: true,
      basicMonthlySalary: 24000,
      joinDate: '2026-01-05',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const staffLedgerTransactions: StaffLedgerTransaction[] = [
    {
      id: 'sltx-seed-1',
      staffId: 'emp-102',
      staffCode: 'EMP-102',
      staffName: 'Zainab Tariq',
      date: d01,
      monthKey: currentMonth,
      type: 'BONUS',
      amount: 2000,
      description: 'Monthly Punctuality & POS Accuracy Bonus',
      recordedBy: 'Hira Kamran (Chief Accountant)',
      createdAt: now,
    },
    {
      id: 'sltx-seed-2',
      staffId: 'emp-102',
      staffCode: 'EMP-102',
      staffName: 'Zainab Tariq',
      date: d04,
      monthKey: currentMonth,
      type: 'SALARY_ADVANCE',
      amount: 5000,
      paymentMethod: 'CASH',
      description: 'Mid-month Salary Advance',
      recordedBy: 'Hira Kamran (Chief Accountant)',
      createdAt: now,
    },
    {
      id: 'sltx-seed-3',
      staffId: 'emp-102',
      staffCode: 'EMP-102',
      staffName: 'Zainab Tariq',
      date: d07,
      monthKey: currentMonth,
      type: 'PERSONAL_FOOD',
      amount: 1500,
      description: 'Personal Staff Meals & Cold Coffee',
      recordedBy: 'Hira Kamran (Chief Accountant)',
      createdAt: now,
    },
    {
      id: 'sltx-seed-4',
      staffId: 'emp-102',
      staffCode: 'EMP-102',
      staffName: 'Zainab Tariq',
      date: d10,
      monthKey: currentMonth,
      type: 'OTHER_DEDUCTION',
      amount: 500,
      description: 'Uniform Replacement Contribution',
      reason: 'Extra apron & badge',
      recordedBy: 'Hira Kamran (Chief Accountant)',
      createdAt: now,
    },
    {
      id: 'sltx-seed-5',
      staffId: 'emp-101',
      staffCode: 'EMP-101',
      staffName: 'Chef Hamza Siddiqui',
      date: d04,
      monthKey: currentMonth,
      type: 'SALARY_ADVANCE',
      amount: 8000,
      paymentMethod: 'JAZZCASH',
      description: 'Family Emergency Advance',
      recordedBy: 'Hira Kamran (Chief Accountant)',
      createdAt: now,
    },
    {
      id: 'sltx-seed-6',
      staffId: 'emp-103',
      staffCode: 'EMP-103',
      staffName: 'Bilal Ahmed',
      date: d07,
      monthKey: currentMonth,
      type: 'PERSONAL_FOOD',
      amount: 1200,
      description: 'Staff Dinner & Chai Tab',
      recordedBy: 'Hira Kamran (Chief Accountant)',
      createdAt: now,
    },
  ];

  const payrollAuditLogs: PayrollAuditLog[] = [
    {
      id: 'paudit-seed-1',
      actorId: 'staff-owner-1',
      actorName: 'Aayan Malik (Owner)',
      actorRole: 'OWNER',
      action: 'MODULE_INITIALIZED',
      details: 'Staff Payroll & Individual Ledger system initialized with Accountant-only RBAC.',
      createdAt: now,
    },
  ];

  return {
    staffProfiles,
    staffLedgerTransactions,
    monthlyPayrolls: [],
    payrollAuditLogs,
  };
}

/**
 * Computes & syncs a staff member's MonthlyPayrollRecord from their Basic Salary
 * and all StaffLedgerTransaction items in that monthKey.
 * Formula:
 * Net Salary Payable = Basic Salary + Bonuses + Adjustments - Salary Advances - Personal Food Expenses - Other Deductions
 */
export function recalculateEmployeeMonthlyPayroll(
  db: VelvetDatabase,
  staffId: string,
  monthKey: string
): MonthlyPayrollRecord | null {
  db.staffProfiles = db.staffProfiles || [];
  db.staffLedgerTransactions = db.staffLedgerTransactions || [];
  db.monthlyPayrolls = db.monthlyPayrolls || [];

  const profile = db.staffProfiles.find((s) => s.id === staffId);
  if (!profile) return null;

  const txs = db.staffLedgerTransactions.filter(
    (t) => t.staffId === staffId && t.monthKey === monthKey
  );

  let bonuses = 0;
  let adjustments = 0;
  let salaryAdvances = 0;
  let personalFoodExpenses = 0;
  let otherDeductions = 0;

  for (const tx of txs) {
    if (tx.type === 'BONUS') bonuses += tx.amount;
    else if (tx.type === 'ADJUSTMENT') {
      adjustments += tx.isNegativeAdjustment ? -tx.amount : tx.amount;
    } else if (tx.type === 'SALARY_ADVANCE') salaryAdvances += tx.amount;
    else if (tx.type === 'PERSONAL_FOOD') personalFoodExpenses += tx.amount;
    else if (tx.type === 'OTHER_DEDUCTION') otherDeductions += tx.amount;
  }

  const basicSalary = profile.basicMonthlySalary;
  const netSalaryPayable = Math.max(
    0,
    Math.round(
      basicSalary +
        bonuses +
        adjustments -
        salaryAdvances -
        personalFoodExpenses -
        otherDeductions
    )
  );

  let record = db.monthlyPayrolls.find(
    (p) => p.staffId === staffId && p.monthKey === monthKey
  );

  if (!record) {
    record = {
      id: `pay-${monthKey}-${staffId}`,
      monthKey,
      staffId: profile.id,
      staffCode: profile.staffCode,
      staffName: profile.fullName,
      basicSalary,
      bonuses,
      adjustments,
      salaryAdvances,
      personalFoodExpenses,
      otherDeductions,
      netSalaryPayable,
      paidAmount: 0,
      remainingPayable: netSalaryPayable,
      status: 'UNPAID',
      expenseRecognized: false,
      updatedAt: new Date().toISOString(),
    };
    db.monthlyPayrolls.push(record);
  } else {
    record.staffCode = profile.staffCode;
    record.staffName = profile.fullName;
    record.basicSalary = basicSalary;
    record.bonuses = bonuses;
    record.adjustments = adjustments;
    record.salaryAdvances = salaryAdvances;
    record.personalFoodExpenses = personalFoodExpenses;
    record.otherDeductions = otherDeductions;
    record.netSalaryPayable = netSalaryPayable;
    record.remainingPayable = Math.max(0, netSalaryPayable - record.paidAmount);
    record.status =
      record.paidAmount <= 0
        ? 'UNPAID'
        : record.remainingPayable <= 0
        ? 'PAID'
        : 'PARTIAL';
    record.updatedAt = new Date().toISOString();
  }

  return record;
}

export function syncAllPayrollsForMonth(
  db: VelvetDatabase,
  monthKey: string
): MonthlyPayrollRecord[] {
  db.staffProfiles = db.staffProfiles || [];
  const results: MonthlyPayrollRecord[] = [];
  for (const emp of db.staffProfiles) {
    const rec = recalculateEmployeeMonthlyPayroll(db, emp.id, monthKey);
    if (rec) results.push(rec);
  }
  return results;
}

export function postStaffAdvanceAccounting(
  db: VelvetDatabase,
  tx: StaffLedgerTransaction
) {
  ensurePayrollAccountsExist(db);
  const accountCode = mapPaymentMethodToAccountCode(tx.paymentMethod || 'CASH');
  postJournalEntry(db, {
    eventType: 'STAFF_ADVANCE',
    description: `Salary Advance to ${tx.staffName} (${tx.staffCode}) — ${tx.description}`,
    referenceId: tx.id,
    lines: [
      { accountCode: ACCOUNT_CODES.STAFF_ADVANCE, debit: tx.amount },
      { accountCode, credit: tx.amount },
    ],
    createdAt: tx.createdAt,
  });
}

export function postStaffFoodAccounting(
  db: VelvetDatabase,
  tx: StaffLedgerTransaction
) {
  ensurePayrollAccountsExist(db);
  postJournalEntry(db, {
    eventType: 'STAFF_FOOD_EXPENSE',
    description: `Staff Personal Food Expense (${tx.staffName} ${tx.staffCode}) — ${tx.description}`,
    referenceId: tx.id,
    lines: [
      { accountCode: ACCOUNT_CODES.STAFF_FOOD_RECEIVABLE, debit: tx.amount },
      { accountCode: ACCOUNT_CODES.STAFF_FOOD_RECOVERY, credit: tx.amount },
    ],
    createdAt: tx.createdAt,
  });
}

export function postSalaryPaymentAccounting(
  db: VelvetDatabase,
  params: {
    payroll: MonthlyPayrollRecord;
    payAmountNow: number;
    method: FinanceAccountType;
    paymentDate: string;
  }
) {
  ensurePayrollAccountsExist(db);
  const { payroll, payAmountNow, method } = params;
  const cashOrBankCode = mapPaymentMethodToAccountCode(method);

  if (!payroll.expenseRecognized) {
    // Gross Earned Salary = Basic + Bonuses + Adjustments - Other Deductions
    const grossEarned = Math.max(
      0,
      payroll.basicSalary + payroll.bonuses + payroll.adjustments - payroll.otherDeductions
    );
    const advancesCleared = payroll.salaryAdvances;
    const foodCleared = payroll.personalFoodExpenses;
    const unpaidBalance = Math.max(
      0,
      grossEarned - advancesCleared - foodCleared - payAmountNow
    );

    const lines: { accountCode: string; debit?: number; credit?: number }[] = [
      { accountCode: ACCOUNT_CODES.STAFF_SALARIES_EXPENSE, debit: grossEarned },
    ];
    if (advancesCleared > 0) {
      lines.push({ accountCode: ACCOUNT_CODES.STAFF_ADVANCE, credit: advancesCleared });
    }
    if (foodCleared > 0) {
      lines.push({ accountCode: ACCOUNT_CODES.STAFF_FOOD_RECEIVABLE, credit: foodCleared });
    }
    if (payAmountNow > 0) {
      lines.push({ accountCode: cashOrBankCode, credit: payAmountNow });
    }
    if (unpaidBalance > 0) {
      lines.push({ accountCode: ACCOUNT_CODES.SALARIES_PAYABLE, credit: unpaidBalance });
    }

    postJournalEntry(db, {
      eventType: 'STAFF_SALARY_PAYMENT',
      description: `Payroll Settlement (${payroll.monthKey}) — ${payroll.staffName} (${payroll.staffCode})`,
      referenceId: payroll.id,
      lines,
    });
    payroll.expenseRecognized = true;
  } else if (payAmountNow > 0) {
    // Subsequent partial salary settlement clears Salaries Payable without duplicate expense
    postJournalEntry(db, {
      eventType: 'STAFF_SALARY_PAYMENT',
      description: `Salary Balance Paid (${payroll.monthKey}) — ${payroll.staffName} (${payroll.staffCode})`,
      referenceId: payroll.id,
      lines: [
        { accountCode: ACCOUNT_CODES.SALARIES_PAYABLE, debit: payAmountNow },
        { accountCode: cashOrBankCode, credit: payAmountNow },
      ],
    });
  }
}

export function recordPayrollAuditLog(
  db: VelvetDatabase,
  params: {
    actor: StaffUser;
    action: string;
    targetStaffId?: string;
    targetStaffName?: string;
    details: string;
  }
) {
  db.payrollAuditLogs = db.payrollAuditLogs || [];
  db.payrollAuditLogs.unshift({
    id: `paudit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: params.action,
    targetStaffId: params.targetStaffId,
    targetStaffName: params.targetStaffName,
    details: params.details,
    createdAt: new Date().toISOString(),
  });
}

export interface StaffStatementRow {
  id: string;
  date: string;
  transaction: string;
  type: string;
  debit: number;
  credit: number;
  balance: number;
  note?: string;
}

export function buildIndividualStaffStatement(
  db: VelvetDatabase,
  staffId: string,
  options?: {
    filter?: 'daily' | 'weekly' | 'monthly' | 'custom' | 'all';
    monthKey?: string;
    fromDate?: string;
    toDate?: string;
  }
): {
  profile: StaffEmployeeProfile | null;
  rows: StaffStatementRow[];
  closingBalance: number;
} {
  const profile = (db.staffProfiles || []).find((s) => s.id === staffId) || null;
  if (!profile) return { profile: null, rows: [], closingBalance: 0 };

  const filter = options?.filter || 'monthly';
  const monthKey = options?.monthKey || getMonthKey();
  const today = new Date().toISOString().slice(0, 10);

  let fromDate = options?.fromDate || `${monthKey}-01`;
  let toDate = options?.toDate || `${monthKey}-31`;

  if (filter === 'daily') {
    fromDate = today;
    toDate = today;
  } else if (filter === 'weekly') {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    fromDate = d.toISOString().slice(0, 10);
    toDate = today;
  } else if (filter === 'monthly') {
    fromDate = `${monthKey}-01`;
    toDate = `${monthKey}-31`;
  } else if (filter === 'all') {
    fromDate = '2000-01-01';
    toDate = '2099-12-31';
  }

  // Synthesize monthly basic salary accrual rows on the 1st of each relevant month
  const relevantMonths = new Set<string>();
  relevantMonths.add(monthKey);
  for (const tx of db.staffLedgerTransactions || []) {
    if (tx.staffId === staffId) relevantMonths.add(tx.monthKey);
  }

  interface RawEvent {
    id: string;
    date: string;
    sortOrder: number;
    transaction: string;
    type: string;
    debit: number; // increases payable to staff
    credit: number; // reduces payable (advances, food, deductions, salary paid)
    note?: string;
  }

  const events: RawEvent[] = [];

  for (const m of Array.from(relevantMonths)) {
    const accDate = `${m}-01`;
    if (accDate >= fromDate && accDate <= toDate) {
      events.push({
        id: `accrual-${m}-${staffId}`,
        date: accDate,
        sortOrder: 0,
        transaction: `Monthly Basic Salary (${m})`,
        type: 'MONTHLY_SALARY',
        debit: profile.basicMonthlySalary,
        credit: 0,
      });
    }
  }

  for (const tx of db.staffLedgerTransactions || []) {
    if (tx.staffId !== staffId) continue;
    if (tx.date < fromDate || tx.date > toDate) continue;

    let debit = 0;
    let credit = 0;
    let label = tx.description;

    if (tx.type === 'BONUS') {
      debit = tx.amount;
      label = `Bonus — ${tx.description}`;
    } else if (tx.type === 'ADJUSTMENT') {
      if (tx.isNegativeAdjustment) {
        credit = tx.amount;
        label = `Salary Adjustment (-) — ${tx.description}`;
      } else {
        debit = tx.amount;
        label = `Salary Adjustment (+) — ${tx.description}`;
      }
    } else if (tx.type === 'SALARY_ADVANCE') {
      credit = tx.amount;
      label = `Salary Advance${tx.paymentMethod ? ` (${tx.paymentMethod})` : ''} — ${tx.description}`;
    } else if (tx.type === 'PERSONAL_FOOD') {
      credit = tx.amount;
      label = `Personal Food Expense — ${tx.description}`;
    } else if (tx.type === 'OTHER_DEDUCTION') {
      credit = tx.amount;
      label = `Other Deduction — ${tx.description}`;
    }

    events.push({
      id: tx.id,
      date: tx.date,
      sortOrder: 1,
      transaction: label,
      type: tx.type,
      debit,
      credit,
      note: tx.reason,
    });
  }

  for (const pay of db.monthlyPayrolls || []) {
    if (pay.staffId !== staffId || pay.paidAmount <= 0 || !pay.paymentDate) continue;
    if (pay.paymentDate < fromDate || pay.paymentDate > toDate) continue;
    events.push({
      id: `paid-${pay.id}`,
      date: pay.paymentDate,
      sortOrder: 2,
      transaction: `Salary Paid (${pay.monthKey}${pay.paymentMethod ? ` via ${pay.paymentMethod}` : ''})`,
      type: 'SALARY_PAID',
      debit: 0,
      credit: pay.paidAmount,
      note: pay.notes,
    });
  }

  events.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.sortOrder - b.sortOrder;
  });

  let running = 0;
  const rows: StaffStatementRow[] = events.map((ev) => {
    running += ev.debit - ev.credit;
    return {
      id: ev.id,
      date: ev.date,
      transaction: ev.transaction,
      type: ev.type,
      debit: ev.debit,
      credit: ev.credit,
      balance: running,
      note: ev.note,
    };
  });

  return {
    profile,
    rows,
    closingBalance: running,
  };
}
