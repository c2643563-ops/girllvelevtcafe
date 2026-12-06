import { ACCOUNT_CODES, buildFinancialStatements, computeRecipeCost } from './erp';
import type { JournalEntry, VelvetDatabase } from './types';

export type DateFilterKey =
  | 'TODAY'
  | 'YESTERDAY'
  | 'THIS_WEEK'
  | 'LAST_WEEK'
  | 'THIS_MONTH'
  | 'PREVIOUS_MONTH'
  | 'LAST_3_MONTHS'
  | 'LAST_6_MONTHS'
  | 'THIS_YEAR'
  | 'PREVIOUS_YEAR'
  | 'ALL_TIME'
  | 'CUSTOM';

export type DedicatedLedgerKey =
  | 'GENERAL'
  | 'CASH'
  | 'BANK'
  | 'JAZZCASH'
  | 'EASYPAISA'
  | 'RAAST'
  | 'SALES'
  | 'PURCHASE'
  | 'EXPENSE'
  | 'SUPPLIER'
  | 'CUSTOMER'
  | 'EMPLOYEE_SALARY'
  | 'INVENTORY'
  | 'TAX'
  | 'OWNER_CAPITAL'
  | 'OWNER_DRAWINGS';

function toKarachiDateString(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function addDaysStr(yyyyMmDd: string, days: number): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function resolveDateRange(
  rangeKey: DateFilterKey = 'THIS_MONTH',
  customStart?: string,
  customEnd?: string
): { rangeKey: DateFilterKey; startDate: string; endDate: string; label: string } {
  const today = toKarachiDateString(new Date());
  const [y, m, d] = today.split('-').map(Number);

  switch (rangeKey) {
    case 'TODAY':
      return { rangeKey, startDate: today, endDate: today, label: 'Today' };
    case 'YESTERDAY': {
      const yest = addDaysStr(today, -1);
      return { rangeKey, startDate: yest, endDate: yest, label: 'Yesterday' };
    }
    case 'THIS_WEEK': {
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun
      const diffToMon = dow === 0 ? -6 : 1 - dow;
      return {
        rangeKey,
        startDate: addDaysStr(today, diffToMon),
        endDate: today,
        label: 'This Week',
      };
    }
    case 'LAST_WEEK': {
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const diffToMon = dow === 0 ? -6 : 1 - dow;
      const thisMon = addDaysStr(today, diffToMon);
      return {
        rangeKey,
        startDate: addDaysStr(thisMon, -7),
        endDate: addDaysStr(thisMon, -1),
        label: 'Last Week',
      };
    }
    case 'THIS_MONTH':
      return {
        rangeKey,
        startDate: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`,
        endDate: today,
        label: 'This Month',
      };
    case 'PREVIOUS_MONTH': {
      const prevM = m === 1 ? 12 : m - 1;
      const prevY = m === 1 ? y - 1 : y;
      const lastDay = new Date(Date.UTC(prevY, prevM, 0)).toISOString().slice(0, 10);
      return {
        rangeKey,
        startDate: `${String(prevY).padStart(4, '0')}-${String(prevM).padStart(2, '0')}-01`,
        endDate: lastDay,
        label: 'Previous Month',
      };
    }
    case 'LAST_3_MONTHS': {
      const start = new Date(Date.UTC(y, m - 3, 1)).toISOString().slice(0, 10);
      return { rangeKey, startDate: start, endDate: today, label: 'Last 3 Months' };
    }
    case 'LAST_6_MONTHS': {
      const start = new Date(Date.UTC(y, m - 6, 1)).toISOString().slice(0, 10);
      return { rangeKey, startDate: start, endDate: today, label: 'Last 6 Months' };
    }
    case 'THIS_YEAR':
      return { rangeKey, startDate: `${y}-01-01`, endDate: today, label: 'This Year' };
    case 'PREVIOUS_YEAR':
      return {
        rangeKey,
        startDate: `${y - 1}-01-01`,
        endDate: `${y - 1}-12-31`,
        label: 'Previous Year',
      };
    case 'CUSTOM':
      return {
        rangeKey,
        startDate: customStart || `${y}-${String(m).padStart(2, '0')}-01`,
        endDate: customEnd || today,
        label: `${customStart || '...'} → ${customEnd || '...'}`,
      };
    case 'ALL_TIME':
    default:
      return { rangeKey: 'ALL_TIME', startDate: '2020-01-01', endDate: '2099-12-31', label: 'All Time' };
  }
}

function inRange(iso: string | undefined | null, startDate: string, endDate: string): boolean {
  if (!iso) return false;
  const ds = toKarachiDateString(iso);
  return ds >= startDate && ds <= endDate;
}

function isBefore(iso: string | undefined | null, startDate: string): boolean {
  if (!iso) return false;
  return toKarachiDateString(iso) < startDate;
}

function isDebitNormal(category: string): boolean {
  return (
    category === 'ASSET' ||
    category === 'EXPENSE' ||
    category === 'CONTRA_INCOME' ||
    category === 'CONTRA_EQUITY'
  );
}

export function buildLedgerForKey(
  db: VelvetDatabase,
  ledgerKey: DedicatedLedgerKey,
  startDate: string,
  endDate: string
) {
  const accounts = db.accounts || [];
  const entriesChron = [...(db.journalEntries || [])].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const ledgerMeta: Record<
    DedicatedLedgerKey,
    { title: string; codes?: string[]; eventTypes?: string[]; debitNormal: boolean }
  > = {
    GENERAL: { title: 'General Ledger (All Accounts)', debitNormal: true },
    CASH: {
      title: 'Cash Ledger (Vault & Counter)',
      codes: [ACCOUNT_CODES.CASH, ACCOUNT_CODES.CASH_COUNTER],
      debitNormal: true,
    },
    BANK: { title: 'Bank Ledger (Meezan Bank)', codes: [ACCOUNT_CODES.BANK], debitNormal: true },
    JAZZCASH: { title: 'JazzCash Wallet Ledger', codes: [ACCOUNT_CODES.JAZZCASH], debitNormal: true },
    EASYPAISA: { title: 'Easypaisa Wallet Ledger', codes: [ACCOUNT_CODES.EASYPAISA], debitNormal: true },
    RAAST: { title: 'Raast Account Ledger', codes: [ACCOUNT_CODES.RAAST], debitNormal: true },
    SALES: {
      title: 'Sales & Revenue Ledger',
      codes: [ACCOUNT_CODES.SALES, ACCOUNT_CODES.BEVERAGE_SALES, ACCOUNT_CODES.OTHER_INCOME],
      debitNormal: false,
    },
    PURCHASE: {
      title: 'Purchase Ledger',
      eventTypes: ['STOCK_PURCHASE'],
      debitNormal: true,
    },
    EXPENSE: {
      title: 'Expense Ledger (All Operating & Wastage)',
      codes: [
        ACCOUNT_CODES.OP_EXPENSE,
        ACCOUNT_CODES.RENT_EXPENSE,
        ACCOUNT_CODES.UTILITIES_EXPENSE,
        ACCOUNT_CODES.MAINTENANCE_INTERNET_EXPENSE,
        ACCOUNT_CODES.MARKETING_PACKAGING_EXPENSE,
        ACCOUNT_CODES.WASTAGE,
      ],
      debitNormal: true,
    },
    SUPPLIER: {
      title: 'Supplier Ledger (Accounts Payable)',
      codes: [ACCOUNT_CODES.AP],
      debitNormal: false,
    },
    CUSTOMER: {
      title: 'Customer Ledger (Accounts Receivable / Udhaar)',
      codes: [ACCOUNT_CODES.AR],
      debitNormal: true,
    },
    EMPLOYEE_SALARY: {
      title: 'Employee Salary, Advance & Food Ledger',
      codes: [
        ACCOUNT_CODES.STAFF_SALARIES_EXPENSE,
        ACCOUNT_CODES.SALARIES_PAYABLE,
        ACCOUNT_CODES.STAFF_ADVANCE,
        ACCOUNT_CODES.STAFF_FOOD_RECEIVABLE,
      ],
      debitNormal: true,
    },
    INVENTORY: {
      title: 'Inventory Asset & COGS Ledger',
      codes: [ACCOUNT_CODES.INVENTORY],
      debitNormal: true,
    },
    TAX: {
      title: 'Tax Ledger (Taxes Payable)',
      codes: [ACCOUNT_CODES.TAXES_PAYABLE],
      debitNormal: false,
    },
    OWNER_CAPITAL: {
      title: 'Owner Capital Ledger',
      codes: [ACCOUNT_CODES.EQUITY],
      debitNormal: false,
    },
    OWNER_DRAWINGS: {
      title: 'Owner Drawings Ledger',
      codes: [ACCOUNT_CODES.OWNER_DRAWINGS],
      debitNormal: true,
    },
  };

  const meta = ledgerMeta[ledgerKey] || ledgerMeta.GENERAL;
  let openingBalance = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  let running = 0;

  interface LedgerRow {
    id: string;
    date: string;
    entryId: string;
    entryNumber: string;
    voucherNumber: string;
    referenceId: string;
    description: string;
    accountCode: string;
    accountName: string;
    debit: number;
    credit: number;
    runningBalance: number;
    paymentMethod: string;
    transactionType: string;
    createdBy: string;
    status: string;
    rawEntry: JournalEntry;
  }

  const rows: LedgerRow[] = [];

  for (const je of entriesChron) {
    const before = isBefore(je.createdAt, startDate);
    const inside = inRange(je.createdAt, startDate, endDate);
    if (!before && !inside) continue;

    for (const line of je.lines) {
      if (meta.codes && !meta.codes.includes(line.accountCode)) continue;
      if (meta.eventTypes && !meta.eventTypes.includes(je.eventType)) continue;

      const delta = meta.debitNormal ? line.debit - line.credit : line.credit - line.debit;
      if (before) {
        openingBalance += delta;
        running = openingBalance;
      } else if (inside) {
        if (ledgerKey === 'GENERAL') {
          running += line.debit - line.credit;
        } else {
          running += delta;
        }
        totalDebit += line.debit;
        totalCredit += line.credit;
        rows.push({
          id: `${je.id}-${line.accountCode}-${rows.length}`,
          date: je.createdAt,
          entryId: je.id,
          entryNumber: je.entryNumber,
          voucherNumber: je.voucherNumber || je.entryNumber,
          referenceId: je.referenceId || '—',
          description: je.description,
          accountCode: line.accountCode,
          accountName: line.accountName,
          debit: line.debit,
          credit: line.credit,
          runningBalance: running,
          paymentMethod: je.paymentMethod || 'SYSTEM',
          transactionType: je.eventType,
          createdBy: je.createdBy || 'System',
          status: je.status || 'POSTED',
          rawEntry: je,
        });
      }
    }
  }

  const closingBalance =
    ledgerKey === 'GENERAL'
      ? accounts.reduce((s, a) => s + a.balance, 0)
      : openingBalance + (meta.debitNormal ? totalDebit - totalCredit : totalCredit - totalDebit);

  return {
    ledgerKey,
    title: meta.title,
    openingBalance,
    totalDebit,
    totalCredit,
    closingBalance,
    rows: rows.reverse(), // newest first for UI readability while runningBalance reflects chronological balance
  };
}

export function buildExecutiveFinancePayload(
  db: VelvetDatabase,
  rangeKey: DateFilterKey = 'THIS_MONTH',
  customStart?: string,
  customEnd?: string,
  selectedLedger: DedicatedLedgerKey = 'GENERAL'
) {
  const base = buildFinancialStatements(db);
  const range = resolveDateRange(rangeKey, customStart, customEnd);
  const todayStr = toKarachiDateString(new Date());
  const accounts = base.accounts;
  const entries = db.journalEntries || [];

  // Period-filtered orders, expenses, purchases, wastage
  const periodOrders = (db.orders || []).filter(
    (o) => o.status !== 'CANCELLED' && inRange(o.createdAt, range.startDate, range.endDate)
  );
  const periodExpenses = (db.expenses || []).filter((e) =>
    inRange(e.createdAt, range.startDate, range.endDate)
  );
  const periodWastage = (db.wastageRecords || []).filter((w) =>
    inRange(w.createdAt, range.startDate, range.endDate)
  );
  const periodPurchases = (db.purchases || []).filter((p) =>
    inRange(p.createdAt, range.startDate, range.endDate)
  );

  // Period journal-based P&L (ensures accounting accuracy for the selected date range)
  const periodEntries = entries.filter((je) => inRange(je.createdAt, range.startDate, range.endDate));
  const sumPeriodAccount = (codes: string[], normal: 'DEBIT' | 'CREDIT') => {
    let total = 0;
    for (const je of periodEntries) {
      for (const l of je.lines) {
        if (codes.includes(l.accountCode)) {
          total += normal === 'DEBIT' ? l.debit - l.credit : l.credit - l.debit;
        }
      }
    }
    return total;
  };

  const periodGrossSales = sumPeriodAccount(
    [ACCOUNT_CODES.SALES, ACCOUNT_CODES.BEVERAGE_SALES],
    'CREDIT'
  );
  const periodStaffFoodRecovery = sumPeriodAccount([ACCOUNT_CODES.STAFF_FOOD_RECOVERY], 'CREDIT');
  const periodOtherIncome = sumPeriodAccount([ACCOUNT_CODES.OTHER_INCOME], 'CREDIT');
  const periodDiscounts = sumPeriodAccount([ACCOUNT_CODES.DISCOUNTS], 'DEBIT');
  const periodReturns = sumPeriodAccount([ACCOUNT_CODES.SALES_RETURNS], 'DEBIT');
  const periodNetSales =
    periodGrossSales + periodStaffFoodRecovery + periodOtherIncome - periodDiscounts - periodReturns;
  const periodCogs = sumPeriodAccount([ACCOUNT_CODES.COGS], 'DEBIT');
  const periodGrossProfit = periodNetSales - periodCogs;

  const periodSalaries = sumPeriodAccount([ACCOUNT_CODES.STAFF_SALARIES_EXPENSE], 'DEBIT');
  const periodRent = sumPeriodAccount([ACCOUNT_CODES.RENT_EXPENSE], 'DEBIT');
  const periodUtilities = sumPeriodAccount([ACCOUNT_CODES.UTILITIES_EXPENSE], 'DEBIT');
  const periodMaint = sumPeriodAccount([ACCOUNT_CODES.MAINTENANCE_INTERNET_EXPENSE], 'DEBIT');
  const periodMarketing = sumPeriodAccount([ACCOUNT_CODES.MARKETING_PACKAGING_EXPENSE], 'DEBIT');
  const periodOtherOp = sumPeriodAccount([ACCOUNT_CODES.OP_EXPENSE], 'DEBIT');
  const periodWastageExp = sumPeriodAccount([ACCOUNT_CODES.WASTAGE], 'DEBIT');
  const periodTaxes = sumPeriodAccount([ACCOUNT_CODES.TAXES_PAYABLE], 'CREDIT');
  const periodOperatingExpenses =
    periodSalaries + periodRent + periodUtilities + periodMaint + periodMarketing + periodOtherOp;
  const periodOperatingProfit = periodGrossProfit - periodOperatingExpenses;
  const periodNetProfitBeforeTax = periodOperatingProfit - periodWastageExp;
  const periodNetProfitAfterTax = periodNetProfitBeforeTax;

  // Today's Cash Inflow, Outflow & Profit
  const liquidCodes = new Set<string>([
    ACCOUNT_CODES.CASH,
    ACCOUNT_CODES.CASH_COUNTER,
    ACCOUNT_CODES.BANK,
    ACCOUNT_CODES.JAZZCASH,
    ACCOUNT_CODES.EASYPAISA,
    ACCOUNT_CODES.RAAST,
  ]);
  let todayCashInflow = 0;
  let todayCashOutflow = 0;
  let todayRev = 0;
  let todayExp = 0;
  for (const je of entries) {
    if (!inRange(je.createdAt, todayStr, todayStr) || je.eventType === 'OPENING_BALANCE') continue;
    for (const l of je.lines) {
      if (liquidCodes.has(l.accountCode)) {
        todayCashInflow += l.debit;
        todayCashOutflow += l.credit;
      }
      if (
        l.accountCode === ACCOUNT_CODES.SALES ||
        l.accountCode === ACCOUNT_CODES.BEVERAGE_SALES ||
        l.accountCode === ACCOUNT_CODES.OTHER_INCOME ||
        l.accountCode === ACCOUNT_CODES.STAFF_FOOD_RECOVERY
      ) {
        todayRev += l.credit - l.debit;
      }
      if (l.accountCode.startsWith('5')) {
        todayExp += l.debit - l.credit;
      }
    }
  }

  const supplierOutstanding = (db.suppliers || []).reduce((s, sup) => s + sup.balanceOwed, 0);
  const customerOutstanding = (db.customerCredits || []).reduce(
    (s, c) => s + c.remainingBalance,
    0
  );

  // 3-Section Cash Flow for the selected date range
  let openingCash = 0;
  let operatingCashIn = 0;
  let operatingCashOut = 0;
  let investingCashIn = 0;
  let investingCashOut = 0;
  let financingCashIn = 0;
  let financingCashOut = 0;

  let cashSalesIn = 0;
  let cashPurchasesOut = 0;
  let cashExpensesOut = 0;
  let supplierPaymentsOut = 0;
  let salaryPaymentsOut = 0;
  let ownerDrawingsOut = 0;

  for (const je of entries) {
    let liquidNet = 0;
    let liquidDebit = 0;
    let liquidCredit = 0;
    for (const l of je.lines) {
      if (liquidCodes.has(l.accountCode)) {
        liquidNet += l.debit - l.credit;
        liquidDebit += l.debit;
        liquidCredit += l.credit;
      }
    }
    if (liquidDebit === 0 && liquidCredit === 0) continue;

    if (isBefore(je.createdAt, range.startDate)) {
      openingCash += liquidNet;
    } else if (inRange(je.createdAt, range.startDate, range.endDate)) {
      if (je.eventType === 'OPENING_BALANCE') {
        openingCash += liquidNet;
      } else if (je.eventType === 'FIXED_ASSET_PURCHASE') {
        investingCashIn += liquidDebit;
        investingCashOut += liquidCredit;
      } else if (je.eventType === 'OWNER_CAPITAL' || je.eventType === 'OWNER_DRAWING') {
        financingCashIn += liquidDebit;
        financingCashOut += liquidCredit;
        if (je.eventType === 'OWNER_DRAWING') ownerDrawingsOut += liquidCredit;
      } else {
        operatingCashIn += liquidDebit;
        operatingCashOut += liquidCredit;
        if (je.eventType === 'ORDER_SALE' || je.eventType === 'PAYMENT_COLLECTED') cashSalesIn += liquidDebit;
        if (je.eventType === 'STOCK_PURCHASE') cashPurchasesOut += liquidCredit;
        if (je.eventType === 'EXPENSE_ENTRY') cashExpensesOut += liquidCredit;
        if (je.eventType === 'SUPPLIER_PAYMENT') supplierPaymentsOut += liquidCredit;
        if (je.eventType === 'STAFF_SALARY_PAYMENT' || je.eventType === 'STAFF_ADVANCE') {
          salaryPaymentsOut += liquidCredit;
        }
      }
    }
  }

  const netCashFlow =
    operatingCashIn - operatingCashOut + (investingCashIn - investingCashOut) + (financingCashIn - financingCashOut);
  const closingCash = openingCash + netCashFlow;

  // Trial Balance (Opening Dr/Cr, Period Dr/Cr, Closing Dr/Cr)
  const trialBalanceRows = accounts.map((acc) => {
    const debitNorm = isDebitNormal(acc.category);
    let openNet = 0;
    let periodDebit = 0;
    let periodCredit = 0;
    for (const je of entries) {
      const before = isBefore(je.createdAt, range.startDate);
      const inside = inRange(je.createdAt, range.startDate, range.endDate);
      for (const l of je.lines) {
        if (l.accountCode !== acc.code) continue;
        if (before) {
          openNet += debitNorm ? l.debit - l.credit : l.credit - l.debit;
        } else if (inside) {
          periodDebit += l.debit;
          periodCredit += l.credit;
        }
      }
    }
    const openingDebit = debitNorm && openNet > 0 ? openNet : !debitNorm && openNet < 0 ? -openNet : 0;
    const openingCredit = !debitNorm && openNet > 0 ? openNet : debitNorm && openNet < 0 ? -openNet : 0;

    const closeNet = openNet + (debitNorm ? periodDebit - periodCredit : periodCredit - periodDebit);
    const closingDebit = debitNorm && closeNet > 0 ? closeNet : !debitNorm && closeNet < 0 ? -closeNet : 0;
    const closingCredit = !debitNorm && closeNet > 0 ? closeNet : debitNorm && closeNet < 0 ? -closeNet : 0;

    return {
      code: acc.code,
      name: acc.name,
      category: acc.category,
      openingDebit,
      openingCredit,
      periodDebit,
      periodCredit,
      closingDebit,
      closingCredit,
    };
  });

  const trialTotals = trialBalanceRows.reduce(
    (acc, r) => ({
      openingDebit: acc.openingDebit + r.openingDebit,
      openingCredit: acc.openingCredit + r.openingCredit,
      periodDebit: acc.periodDebit + r.periodDebit,
      periodCredit: acc.periodCredit + r.periodCredit,
      closingDebit: acc.closingDebit + r.closingDebit,
      closingCredit: acc.closingCredit + r.closingCredit,
    }),
    { openingDebit: 0, openingCredit: 0, periodDebit: 0, periodCredit: 0, closingDebit: 0, closingCredit: 0 }
  );

  // Visual Analytics: Daily Revenue vs Expenses Trend
  const dailyMap = new Map<string, { date: string; revenue: number; expenses: number; cogs: number }>();
  for (const je of periodEntries) {
    if (je.eventType === 'OPENING_BALANCE') continue;
    const day = toKarachiDateString(je.createdAt);
    const row = dailyMap.get(day) || { date: day, revenue: 0, expenses: 0, cogs: 0 };
    for (const l of je.lines) {
      if (
        l.accountCode === ACCOUNT_CODES.SALES ||
        l.accountCode === ACCOUNT_CODES.BEVERAGE_SALES ||
        l.accountCode === ACCOUNT_CODES.OTHER_INCOME ||
        l.accountCode === ACCOUNT_CODES.STAFF_FOOD_RECOVERY
      ) {
        row.revenue += l.credit - l.debit;
      } else if (l.accountCode === ACCOUNT_CODES.COGS) {
        row.cogs += l.debit - l.credit;
      } else if (l.accountCode.startsWith('5')) {
        row.expenses += l.debit - l.credit;
      }
    }
    dailyMap.set(day, row);
  }
  const dailyTrend = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14)
    .map((d) => ({
      ...d,
      grossProfit: d.revenue - d.cogs,
      netProfit: d.revenue - d.cogs - d.expenses,
    }));

  // Payment Method Breakdown
  const paymentMix: Record<string, number> = {
    CASH: 0,
    EASYPAISA: 0,
    JAZZCASH: 0,
    BANK_TRANSFER: 0,
    CREDIT: 0,
  };
  for (const o of periodOrders) {
    const k = o.paymentMethod || (o.paymentStatus === 'CREDIT' ? 'CREDIT' : 'CASH');
    paymentMix[k] = (paymentMix[k] || 0) + o.total;
  }

  // Expense Category Distribution
  const expCatMap: Record<string, number> = {};
  for (const ex of periodExpenses) {
    expCatMap[ex.category] = (expCatMap[ex.category] || 0) + ex.amount;
  }
  const expenseByCategory = Object.entries(expCatMap)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  // Top Revenue & Most Profitable Menu Items
  const prodMap = new Map<string, { name: string; qty: number; revenue: number; cost: number; profit: number }>();
  for (const ord of periodOrders) {
    for (const item of ord.items) {
      const rec = (db.recipes || []).find((r) => r.menuItemId === item.menuItemId);
      const mi = (db.menuItems || []).find((m) => m.id === item.menuItemId);
      const unitCost = computeRecipeCost(rec, db.rawMaterials || [], mi).totalCost;
      const cur = prodMap.get(item.menuItemId) || {
        name: item.name,
        qty: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };
      cur.qty += item.quantity;
      cur.revenue += item.price * item.quantity;
      cur.cost += unitCost * item.quantity;
      cur.profit = cur.revenue - cur.cost;
      prodMap.set(item.menuItemId, cur);
    }
  }
  const productProfitability = Array.from(prodMap.values())
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 10);

  // Bank & Digital Reconciliation Summary per liquid account
  const reconAccounts = [
    { code: ACCOUNT_CODES.CASH, name: 'Cash in Hand' },
    { code: ACCOUNT_CODES.BANK, name: 'Meezan Bank Account' },
    { code: ACCOUNT_CODES.JAZZCASH, name: 'JazzCash Business Wallet' },
    { code: ACCOUNT_CODES.EASYPAISA, name: 'Easypaisa Business Wallet' },
    { code: ACCOUNT_CODES.RAAST, name: 'Raast Instant Account' },
  ].map((meta) => {
    const ledger = buildLedgerForKey(
      db,
      meta.code === ACCOUNT_CODES.CASH
        ? 'CASH'
        : meta.code === ACCOUNT_CODES.BANK
        ? 'BANK'
        : meta.code === ACCOUNT_CODES.JAZZCASH
        ? 'JAZZCASH'
        : meta.code === ACCOUNT_CODES.EASYPAISA
        ? 'EASYPAISA'
        : 'RAAST',
      range.startDate,
      range.endDate
    );
    const pendingVerifyCount = (db.orders || []).filter(
      (o) =>
        o.paymentStatus === 'PENDING_VERIFICATION' &&
        ((meta.code === ACCOUNT_CODES.CASH && o.paymentMethod === 'CASH') ||
          (meta.code === ACCOUNT_CODES.JAZZCASH && o.paymentMethod === 'JAZZCASH') ||
          (meta.code === ACCOUNT_CODES.EASYPAISA && o.paymentMethod === 'EASYPAISA') ||
          (meta.code === ACCOUNT_CODES.BANK && o.paymentMethod === 'BANK_TRANSFER'))
    ).length;
    const lastRecon = (db.bankReconciliations || []).find((r) => r.accountCode === meta.code);
    return {
      accountCode: meta.code,
      accountName: meta.name,
      openingBalance: ledger.openingBalance,
      totalCreditsIn: ledger.totalDebit,
      totalDebitsOut: ledger.totalCredit,
      closingBalance: ledger.closingBalance,
      pendingTransactions: pendingVerifyCount,
      lastReconciliation: lastRecon || null,
      status: lastRecon ? lastRecon.status : pendingVerifyCount > 0 ? 'PENDING_REVIEW' : 'UNRECONCILED',
    };
  });

  const activeLedger = buildLedgerForKey(db, selectedLedger, range.startDate, range.endDate);

  return {
    range,
    kpis: {
      grossSales: periodGrossSales,
      netSales: periodNetSales,
      totalRevenue: periodNetSales,
      totalExpenses: periodOperatingExpenses + periodWastageExp,
      cogs: periodCogs,
      grossProfit: periodGrossProfit,
      operatingProfit: periodOperatingProfit,
      netProfit: periodNetProfitAfterTax,
      cashInHand: base.balanceSheet.assets.cash,
      bankBalance: base.balanceSheet.assets.bank,
      digitalWalletBalance:
        base.balanceSheet.assets.jazzcash +
        base.balanceSheet.assets.easypaisa +
        base.balanceSheet.assets.raast,
      totalReceivables: base.balanceSheet.assets.accountsReceivable,
      totalPayables:
        base.balanceSheet.liabilities.accountsPayable +
        (base.balanceSheet.liabilities.salariesPayable || 0),
      supplierOutstanding,
      customerOutstanding,
      todayCashInflow,
      todayCashOutflow,
      todayProfitLoss: todayRev - todayExp,
    },
    periodProfitAndLoss: {
      grossSales: periodGrossSales,
      discounts: periodDiscounts,
      returns: periodReturns,
      staffFoodRecovery: periodStaffFoodRecovery,
      otherIncome: periodOtherIncome,
      netSales: periodNetSales,
      cogs: periodCogs,
      grossProfit: periodGrossProfit,
      salaries: periodSalaries,
      rent: periodRent,
      utilities: periodUtilities,
      maintenanceInternet: periodMaint,
      marketingPackaging: periodMarketing,
      otherExpenses: periodOtherOp,
      wastage: periodWastageExp,
      totalOperatingExpenses: periodOperatingExpenses,
      operatingProfit: periodOperatingProfit,
      taxes: periodTaxes,
      netProfitBeforeTax: periodNetProfitBeforeTax,
      netProfitAfterTax: periodNetProfitAfterTax,
    },
    detailedCashFlow: {
      openingCash,
      operating: {
        inflows: operatingCashIn,
        outflows: operatingCashOut,
        net: operatingCashIn - operatingCashOut,
        cashSales: cashSalesIn,
        cashPurchases: cashPurchasesOut,
        cashExpenses: cashExpensesOut,
        supplierPayments: supplierPaymentsOut,
        salaryPayments: salaryPaymentsOut,
      },
      investing: {
        inflows: investingCashIn,
        outflows: investingCashOut,
        net: investingCashIn - investingCashOut,
      },
      financing: {
        inflows: financingCashIn,
        outflows: financingCashOut,
        ownerDrawings: ownerDrawingsOut,
        net: financingCashIn - financingCashOut,
      },
      netCashFlow,
      closingCash,
    },
    trialBalance: {
      rows: trialBalanceRows,
      totals: trialTotals,
      isBalanced: Math.abs(trialTotals.closingDebit - trialTotals.closingCredit) <= 5,
    },
    activeLedger,
    analytics: {
      dailyTrend,
      paymentMix,
      expenseByCategory,
      productProfitability,
      ordersCount: periodOrders.length,
      purchasesTotal: periodPurchases.reduce((s, p) => s + p.totalAmount, 0),
      wastageTotal: periodWastage.reduce((s, w) => s + w.totalLoss, 0),
      inventoryValue: base.balanceSheet.assets.inventoryAsset,
    },
    reconciliation: {
      accounts: reconAccounts,
      history: db.bankReconciliations || [],
    },
    expenseCategories: db.customExpenseCategories || [
      'Rent',
      'Electricity Bills',
      'Gas Bills',
      'Water Bills',
      'Internet Expenses',
      'Maintenance',
      'Marketing',
      'Packaging Expenses',
      'Delivery Expenses',
      'Cleaning Expenses',
      'Utilities & Operations',
    ],
    expenses: periodExpenses,
    auditLogs: db.financialAuditLogs || [],
  };
}
