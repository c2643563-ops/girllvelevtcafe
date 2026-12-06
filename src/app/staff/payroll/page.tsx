'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Banknote,
  BarChart3,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { formatPKR } from '@/lib/format';
import type {
  EmploymentStatus,
  FinanceAccountType,
  MonthlyPayrollRecord,
  PayrollAuditLog,
  StaffEmployeeProfile,
  StaffLedgerTxType,
  StaffRole,
} from '@/lib/types';

interface StaffStatementRow {
  id: string;
  date: string;
  transaction: string;
  type: string;
  debit: number;
  credit: number;
  balance: number;
  note?: string;
}

interface PayrollApiResponse {
  monthKey: string;
  currentActor: {
    id: string;
    name: string;
    email: string;
    role: StaffRole;
    hasFinancialAccess: boolean;
  };
  profiles: StaffEmployeeProfile[];
  payrolls: MonthlyPayrollRecord[];
  totals: {
    totalMonthlySalaries: number;
    totalBasicSalaries: number;
    totalAdvances: number;
    totalFoodExpenses: number;
    totalOtherDeductions: number;
    totalBonuses: number;
    totalPaid: number;
    totalOutstanding: number;
  };
  monthlyChart: { month: string; netPayable: number; paid: number; advances: number; food: number }[];
  auditLogs: PayrollAuditLog[];
  staffUsersForPermissions: {
    id: string;
    name: string;
    email: string;
    role: StaffRole;
    active: boolean;
    hasFinancialAccess: boolean;
  }[];
}

type PayrollTab = 'dashboard' | 'report' | 'profiles' | 'ledger' | 'security';

export default function StaffPayrollPage() {
  const [tab, setTab] = useState<PayrollTab>('dashboard');
  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [search, setSearch] = useState('');
  const [data, setData] = useState<PayrollApiResponse | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Add / Edit Staff modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffEmployeeProfile | null>(null);
  const [empCode, setEmpCode] = useState('');
  const [empName, setEmpName] = useState('');
  const [empJob, setEmpJob] = useState('');
  const [empDept, setEmpDept] = useState('Kitchen');
  const [empPhone, setEmpPhone] = useState('');
  const [empCnic, setEmpCnic] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empSalary, setEmpSalary] = useState('30000');
  const [empStatus, setEmpStatus] = useState<EmploymentStatus>('ACTIVE');

  // Individual Ledger state
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [stmtFilter, setStmtFilter] = useState<'daily' | 'weekly' | 'monthly' | 'custom' | 'all'>('monthly');
  const [customFrom, setCustomFrom] = useState(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [statementRows, setStatementRows] = useState<StaffStatementRow[]>([]);
  const [closingBalance, setClosingBalance] = useState(0);
  const [selectedMonthlySummary, setSelectedMonthlySummary] = useState<MonthlyPayrollRecord | null>(null);

  // Add Ledger Tx form
  const [txType, setTxType] = useState<StaffLedgerTxType>('PERSONAL_FOOD');
  const [txAmount, setTxAmount] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txPayMethod, setTxPayMethod] = useState<FinanceAccountType>('CASH');
  const [txDesc, setTxDesc] = useState('');
  const [txReason, setTxReason] = useState('');
  const [txNegAdj, setTxNegAdj] = useState(false);

  // Pay Salary Modal
  const [payingPayroll, setPayingPayroll] = useState<MonthlyPayrollRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<FinanceAccountType>('CASH');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');

  // Salary Slip Print Modal
  const [slipPayroll, setSlipPayroll] = useState<MonthlyPayrollRecord | null>(null);

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 4500);
  };

  const loadPayroll = useCallback(async () => {
    const res = await fetch(`/api/erp/payroll?month=${encodeURIComponent(monthKey)}`);
    if (res.status === 401 || res.status === 403) {
      const err = await res.json();
      setAccessError(err.error || 'Restricted to Authorized Accountants & Owners only.');
      return;
    }
    if (res.ok) {
      const json: PayrollApiResponse = await res.json();
      setData(json);
      setAccessError(null);
      if (!selectedStaffId && json.profiles[0]) {
        setSelectedStaffId(json.profiles[0].id);
      }
    }
  }, [monthKey, selectedStaffId]);

  const loadStatement = useCallback(async () => {
    if (!selectedStaffId) return;
    const q = new URLSearchParams({
      staffId: selectedStaffId,
      filter: stmtFilter,
      month: monthKey,
    });
    if (stmtFilter === 'custom') {
      q.set('from', customFrom);
      q.set('to', customTo);
    }
    const res = await fetch(`/api/erp/payroll/statement?${q.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setStatementRows(json.rows || []);
      setClosingBalance(json.closingBalance || 0);
      setSelectedMonthlySummary(json.monthlySummary || null);
    }
  }, [customFrom, customTo, monthKey, selectedStaffId, stmtFilter]);

  useEffect(() => {
    void loadPayroll();
  }, [loadPayroll]);

  useEffect(() => {
    void loadStatement();
  }, [loadStatement]);

  const openAddStaff = () => {
    setEditingStaff(null);
    const nextNum = 101 + (data?.profiles.length || 0);
    setEmpCode(`EMP-${nextNum}`);
    setEmpName('');
    setEmpJob('');
    setEmpDept('Kitchen');
    setEmpPhone('');
    setEmpCnic('');
    setEmpEmail('');
    setEmpSalary('30000');
    setEmpStatus('ACTIVE');
    setStaffModalOpen(true);
  };

  const openEditStaff = (emp: StaffEmployeeProfile) => {
    setEditingStaff(emp);
    setEmpCode(emp.staffCode);
    setEmpName(emp.fullName);
    setEmpJob(emp.jobTitle);
    setEmpDept(emp.department);
    setEmpPhone(emp.phone);
    setEmpCnic(emp.cnic || '');
    setEmpEmail(emp.email || '');
    setEmpSalary(String(emp.basicMonthlySalary));
    setEmpStatus(emp.employmentStatus);
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = editingStaff
      ? {
          action: 'UPDATE_STAFF',
          staffId: editingStaff.id,
          monthKey,
          fullName: empName,
          jobTitle: empJob,
          department: empDept,
          phone: empPhone,
          cnic: empCnic,
          email: empEmail,
          basicMonthlySalary: Number(empSalary || 0),
          employmentStatus: empStatus,
        }
      : {
          action: 'ADD_STAFF',
          staffCode: empCode,
          fullName: empName,
          jobTitle: empJob,
          department: empDept,
          phone: empPhone,
          cnic: empCnic,
          email: empEmail,
          basicMonthlySalary: Number(empSalary || 0),
          employmentStatus: empStatus,
        };

    const res = await fetch('/api/erp/payroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const out = await res.json();
    if (!res.ok) {
      flash(`Error: ${out.error}`);
      return;
    }
    setStaffModalOpen(false);
    flash(editingStaff ? 'Staff profile & salary updated!' : `Staff ${out.profile.staffCode} added!`);
    await loadPayroll();
    await loadStatement();
  };

  const handleToggleStaffActive = async (staffId: string) => {
    const res = await fetch('/api/erp/payroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'TOGGLE_STAFF_ACTIVE', staffId }),
    });
    if (res.ok) {
      flash('Employment account status updated!');
      await loadPayroll();
    }
  };

  const handleAddLedgerTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId) return;
    const res = await fetch('/api/erp/payroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ADD_LEDGER_TX',
        staffId: selectedStaffId,
        type: txType,
        amount: Number(txAmount || 0),
        date: txDate,
        paymentMethod: txPayMethod,
        description: txDesc || txType.replace('_', ' '),
        reason: txReason,
        isNegativeAdjustment: txNegAdj,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      flash(`Error: ${out.error}`);
      return;
    }
    setTxAmount('');
    setTxDesc('');
    setTxReason('');
    flash('Staff ledger transaction recorded & integrated with Accounting Ledger!');
    await loadPayroll();
    await loadStatement();
  };

  const handlePaySalary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingPayroll) return;
    const res = await fetch('/api/erp/payroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'PAY_SALARY',
        staffId: payingPayroll.staffId,
        monthKey,
        amount: Number(payAmount || 0),
        paymentMethod: payMethod,
        paymentDate: payDate,
        notes: payNotes,
      }),
    });
    const out = await res.json();
    if (!res.ok) {
      flash(`Error: ${out.error}`);
      return;
    }
    setPayingPayroll(null);
    setPayNotes('');
    flash(
      `Salary payment recorded (${out.payroll.status}) & posted to Profit & Loss without duplicate expenses!`
    );
    await loadPayroll();
    await loadStatement();
  };

  const handleTogglePermission = async (userId: string) => {
    const res = await fetch('/api/erp/payroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'TOGGLE_FINANCIAL_PERMISSION', userId }),
    });
    const out = await res.json();
    if (!res.ok) {
      flash(`Error: ${out.error}`);
      return;
    }
    flash(`Financial permission updated for ${out.user.name}`);
    await loadPayroll();
  };

  const exportPayrollExcelCSV = () => {
    if (!data) return;
    const headers = [
      'Staff ID',
      'Employee Name',
      'Month',
      'Basic Salary',
      'Bonuses',
      'Adjustments',
      'Salary Advances',
      'Personal Food Expenses',
      'Other Deductions',
      'Net Salary Payable',
      'Paid Amount',
      'Remaining Payable',
      'Status',
      'Payment Date',
      'Payment Method',
    ];
    const rows = data.payrolls.map((p) => [
      p.staffCode,
      `"${p.staffName}"`,
      p.monthKey,
      p.basicSalary,
      p.bonuses,
      p.adjustments,
      p.salaryAdvances,
      p.personalFoodExpenses,
      p.otherDeductions,
      p.netSalaryPayable,
      p.paidAmount,
      p.remainingPayable,
      p.status,
      p.paymentDate || '',
      p.paymentMethod || '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Cafe_Time_Payroll_${monthKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (accessError) {
    return (
      <StaffShell title="Confidential Financial Module" requireFinancialAccess>
        <div className="mx-auto max-w-lg rounded-3xl border border-rose-300 bg-rose-50 p-8 text-center text-rose-950">
          <Lock className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-3 font-serif text-2xl font-bold">Accountant-Only Access</h2>
          <p className="mt-2 text-sm">{accessError}</p>
        </div>
      </StaffShell>
    );
  }

  if (!data) {
    return (
      <StaffShell
        title="Staff Management, Individual Ledger & Payroll"
        allowedRoles={['OWNER', 'ACCOUNTANT']}
        requireFinancialAccess
      >
        <div className="h-44 animate-pulse rounded-3xl bg-[#EFE5D5]" />
      </StaffShell>
    );
  }

  const q = search.trim().toLowerCase();
  const filteredProfiles = data.profiles.filter(
    (s) =>
      !q ||
      s.fullName.toLowerCase().includes(q) ||
      s.staffCode.toLowerCase().includes(q) ||
      s.jobTitle.toLowerCase().includes(q)
  );
  const filteredPayrolls = data.payrolls.filter(
    (p) => !q || p.staffName.toLowerCase().includes(q) || p.staffCode.toLowerCase().includes(q)
  );
  const selectedProfile = data.profiles.find((s) => s.id === selectedStaffId) || data.profiles[0];
  const maxChartVal = Math.max(1, ...data.monthlyChart.map((m) => m.netPayable));

  return (
    <StaffShell
      title="Staff Payroll & Individual Financial Ledgers"
      subtitle="Accountant-restricted employee profiles, personal food tabs, salary advances, net payroll & audit trail"
      allowedRoles={['OWNER', 'ACCOUNTANT']}
      requireFinancialAccess
    >
      {msg && (
        <div className="no-print mb-4 rounded-2xl border border-[#C9A227]/60 bg-[#3B2314] px-4 py-3 text-sm font-semibold text-[#E8D28A] shadow-lg">
          {msg}
        </div>
      )}

      {/* Security Banner + Month Selector + Search */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C9A227]/35 bg-[#FFFDF9] p-4 dark:bg-[#24160E]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3B2314] px-3 py-1 text-[11px] font-bold text-[#E8D28A] border border-[#C9A227]/50">
            <ShieldCheck className="h-3.5 w-3.5" />
            Accountant-Only RBAC Active ({data.currentActor.role})
          </span>
          <div>
            <label className="mr-2 text-xs font-bold text-[#5C4538] dark:text-[#CFC0B5]">Payroll Month:</label>
            <input
              type="month"
              value={monthKey}
              onChange={(e) => setMonthKey(e.target.value)}
              className="rounded-xl border border-[#D8CCBA] px-3 py-1.5 text-xs font-bold"
            />
          </div>
        </div>

        <div className="relative min-w-[230px]">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#876D5E]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff name or EMP-101..."
            className="w-full rounded-xl border border-[#D8CCBA] bg-white pl-8 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Module Navigation Tabs */}
      <div className="no-print mb-6 flex flex-wrap gap-2">
        {[
          { key: 'dashboard', label: 'Accountant Dashboard & Charts', icon: BarChart3 },
          { key: 'report', label: 'Monthly Salary Report & Slips', icon: FileText },
          { key: 'profiles', label: `Staff Profiles (${data.profiles.length})`, icon: Users },
          { key: 'ledger', label: 'Individual Staff Ledger', icon: Wallet },
          { key: 'security', label: `Security, Permissions & Audit Log`, icon: Lock },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key as PayrollTab)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                active
                  ? 'bg-[#5C3620] text-[#FFFDF9] shadow-md border border-[#C9A227]/50'
                  : 'border border-[#D8CCBA] bg-[#FFFDF9] text-[#3B2314] hover:border-[#5C3620] dark:border-[#C9A227]/25 dark:bg-[#24160E] dark:text-[#E8D28A]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ACCOUNTANT DASHBOARD & ANALYTICS */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="rounded-2xl border border-[#C9A227]/40 bg-gradient-to-br from-[#3B2314] to-[#5C3620] p-4 text-white">
              <p className="text-[11px] font-semibold text-[#E8D28A]">Total Monthly Salaries</p>
              <p className="mt-1 font-serif text-2xl font-bold">{formatPKR(data.totals.totalMonthlySalaries)}</p>
              <p className="text-[10px] text-[#EFE3D8]">Basic: {formatPKR(data.totals.totalBasicSalaries)}</p>
            </div>
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <p className="text-[11px] font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Salary Advances</p>
              <p className="mt-1 font-serif text-2xl font-bold text-amber-700 dark:text-amber-400">
                {formatPKR(data.totals.totalAdvances)}
              </p>
              <p className="text-[10px] text-[#6E5648] dark:text-[#CFC0B5]">Employee advances asset</p>
            </div>
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <p className="text-[11px] font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Staff Food Expenses</p>
              <p className="mt-1 font-serif text-2xl font-bold text-[#5C3620] dark:text-[#E8D28A]">
                {formatPKR(data.totals.totalFoodExpenses)}
              </p>
              <p className="text-[10px] text-[#6E5648] dark:text-[#CFC0B5]">Personal meals &amp; drinks</p>
            </div>
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <p className="text-[11px] font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Total Salaries Paid</p>
              <p className="mt-1 font-serif text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                {formatPKR(data.totals.totalPaid)}
              </p>
              <p className="text-[10px] text-[#6E5648] dark:text-[#CFC0B5]">Disbursed in {monthKey}</p>
            </div>
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <p className="text-[11px] font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Unpaid / Outstanding</p>
              <p className="mt-1 font-serif text-2xl font-bold text-rose-700 dark:text-rose-400">
                {formatPKR(data.totals.totalOutstanding)}
              </p>
              <p className="text-[10px] text-[#6E5648] dark:text-[#CFC0B5]">Net cafe owes staff</p>
            </div>
            <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <p className="text-[11px] font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Bonuses &amp; Deductions</p>
              <p className="mt-1 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                +{formatPKR(data.totals.totalBonuses)}
              </p>
              <p className="text-[10px] text-rose-700 dark:text-rose-400">
                Other Ded: -{formatPKR(data.totals.totalOtherDeductions)}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Monthly Payroll Expense Chart */}
            <div className="lg:col-span-5 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-4 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                6-Month Payroll Expense Trend
              </h2>
              <div className="space-y-3">
                {data.monthlyChart.map((bar) => (
                  <div key={bar.month} className="space-y-1 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span className="text-[#3B2314] dark:text-[#FAF6F0]">{bar.month}</span>
                      <span className="text-[#5C3620] dark:text-[#E8D28A]">
                        Payable: {formatPKR(bar.netPayable)} (Paid: {formatPKR(bar.paid)})
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-[#EFE3D8] dark:bg-[#1A100A]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#5C3620] to-[#C9A227]"
                        style={{ width: `${Math.min(100, Math.round((bar.netPayable / maxChartVal) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Staff-wise Salary Summary */}
            <div className="lg:col-span-7 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-4 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Staff-Wise Salary Breakdown ({monthKey})
              </h2>
              <div className="space-y-2.5">
                {filteredPayrolls.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E6DAC8] bg-white p-3.5 text-xs dark:border-[#C9A227]/20 dark:bg-[#1A100A]"
                  >
                    <div>
                      <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                        <span className="font-mono text-[#5C3620] dark:text-[#C9A227] mr-1.5">{p.staffCode}</span>
                        {p.staffName}
                      </p>
                      <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                        Basic {formatPKR(p.basicSalary)} + Bonus {formatPKR(p.bonuses)} − Adv {formatPKR(p.salaryAdvances)} − Food {formatPKR(p.personalFoodExpenses)} − Ded {formatPKR(p.otherDeductions)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <p className="font-serif text-sm font-bold text-[#3B2314] dark:text-[#E8D28A]">
                          {formatPKR(p.netSalaryPayable)}
                        </p>
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            p.status === 'PAID'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'PARTIAL'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          setSelectedStaffId(p.staffId);
                          setTab('ledger');
                        }}
                        className="rounded-lg border border-[#D8CCBA] px-2.5 py-1.5 text-[11px] font-bold text-[#3B2314] hover:border-[#5C3620] dark:text-[#E8D28A]"
                      >
                        Ledger →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MONTHLY SALARY REPORT & SLIPS */}
      {tab === 'report' && (
        <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-6 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Monthly Staff Payroll Report — {monthKey}
              </h2>
              <p className="text-xs text-[#6E5648] dark:text-[#CFC0B5]">
                Formula: Basic + Bonuses + Adjustments − Salary Advances − Personal Food − Other Deductions
              </p>
            </div>
            <div className="no-print flex flex-wrap gap-2">
              <button
                onClick={exportPayrollExcelCSV}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
              >
                <FileSpreadsheet className="h-4 w-4" /> Export Excel (CSV)
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5C3620] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#3B2314]"
              >
                <Download className="h-4 w-4 text-[#E8D28A]" /> Export / Print PDF
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6DAC8] text-[#6E5648] dark:border-[#C9A227]/20 dark:text-[#CFC0B5]">
                  <th className="py-2.5 pr-2">Staff</th>
                  <th className="py-2.5 pr-2">Basic</th>
                  <th className="py-2.5 pr-2">Bonus/Adj</th>
                  <th className="py-2.5 pr-2">Advances</th>
                  <th className="py-2.5 pr-2">Food Exp</th>
                  <th className="py-2.5 pr-2">Other Ded</th>
                  <th className="py-2.5 pr-2">Net Payable</th>
                  <th className="py-2.5 pr-2">Paid</th>
                  <th className="py-2.5 pr-2">Status</th>
                  <th className="no-print py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE3D8] dark:divide-[#C9A227]/15">
                {filteredPayrolls.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-2">
                      <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{p.staffName}</p>
                      <p className="font-mono text-[10px] text-[#6E5648] dark:text-[#C9A227]">{p.staffCode}</p>
                    </td>
                    <td className="py-3 pr-2 font-semibold">{formatPKR(p.basicSalary)}</td>
                    <td className="py-3 pr-2 text-emerald-700 dark:text-emerald-400">
                      +{formatPKR(p.bonuses + p.adjustments)}
                    </td>
                    <td className="py-3 pr-2 text-rose-700 dark:text-rose-400">-{formatPKR(p.salaryAdvances)}</td>
                    <td className="py-3 pr-2 text-rose-700 dark:text-rose-400">-{formatPKR(p.personalFoodExpenses)}</td>
                    <td className="py-3 pr-2 text-rose-700 dark:text-rose-400">-{formatPKR(p.otherDeductions)}</td>
                    <td className="py-3 pr-2 font-serif text-sm font-bold text-[#3B2314] dark:text-[#E8D28A]">
                      {formatPKR(p.netSalaryPayable)}
                    </td>
                    <td className="py-3 pr-2">
                      <p className="font-bold text-emerald-700">{formatPKR(p.paidAmount)}</p>
                      {p.paymentDate && (
                        <p className="text-[10px] text-[#6E5648]">{p.paymentDate} • {p.paymentMethod}</p>
                      )}
                    </td>
                    <td className="py-3 pr-2">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          p.status === 'PAID'
                            ? 'bg-emerald-600 text-white'
                            : p.status === 'PARTIAL'
                            ? 'bg-amber-500 text-white'
                            : 'bg-rose-100 text-rose-900'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="no-print py-3 text-right space-x-1.5 whitespace-nowrap">
                      {p.remainingPayable > 0 && (
                        <button
                          onClick={() => {
                            setPayingPayroll(p);
                            setPayAmount(String(p.remainingPayable));
                          }}
                          className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800"
                        >
                          Pay Salary
                        </button>
                      )}
                      <button
                        onClick={() => setSlipPayroll(p)}
                        className="rounded-lg bg-[#3B2314] px-2.5 py-1.5 text-[11px] font-bold text-[#E8D28A]"
                      >
                        Slip
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: STAFF PROFILE MANAGEMENT */}
      {tab === 'profiles' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Employee Directory &amp; Basic Salaries
            </h2>
            <button
              onClick={openAddStaff}
              className="inline-flex items-center gap-2 rounded-xl bg-[#5C3620] px-4 py-2.5 text-xs font-bold text-white shadow hover:bg-[#3B2314]"
            >
              <UserPlus className="h-4 w-4 text-[#E8D28A]" /> Add New Staff Member
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredProfiles.map((emp) => (
              <div
                key={emp.id}
                className={`rounded-3xl border p-5 shadow-sm transition ${
                  emp.active
                    ? 'border-[#E3D7C5] bg-[#FFFDF9] dark:border-[#C9A227]/25 dark:bg-[#24160E]'
                    : 'border-neutral-300 bg-neutral-100 opacity-75 dark:bg-neutral-900'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="rounded-lg bg-[#5C3620] px-2 py-0.5 font-mono text-[10px] font-bold text-[#E8D28A]">
                      {emp.staffCode}
                    </span>
                    <h3 className="mt-2 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                      {emp.fullName}
                    </h3>
                    <p className="text-xs font-semibold text-[#5C3620] dark:text-[#E8D28A]">
                      {emp.jobTitle} • {emp.department}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      emp.employmentStatus === 'ACTIVE'
                        ? 'bg-emerald-100 text-emerald-800'
                        : emp.employmentStatus === 'ON_LEAVE'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-neutral-200 text-neutral-700'
                    }`}
                  >
                    {emp.employmentStatus}
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-xs text-[#6E5648] dark:text-[#CFC0B5]">
                  <p>Phone: {emp.phone || '—'}</p>
                  {emp.cnic && <p>CNIC: {emp.cnic}</p>}
                  <p className="pt-1 font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                    Basic Salary: {formatPKR(emp.basicMonthlySalary)} / month
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    onClick={() => openEditStaff(emp)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#D8CCBA] px-3 py-1.5 text-xs font-bold text-[#3B2314] dark:text-[#E8D28A]"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    onClick={() => {
                      setSelectedStaffId(emp.id);
                      setTab('ledger');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#3B2314] px-3 py-1.5 text-xs font-bold text-[#E8D28A]"
                  >
                    <Wallet className="h-3.5 w-3.5" /> Individual Ledger
                  </button>
                  <button
                    onClick={() => handleToggleStaffActive(emp.id)}
                    className="rounded-xl border border-rose-300 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                  >
                    {emp.active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: INDIVIDUAL STAFF LEDGER */}
      {tab === 'ledger' && selectedProfile && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Select Employee + Add Transaction */}
          <div className="no-print lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <label className="mb-1.5 block text-xs font-bold uppercase text-[#5C3620] dark:text-[#E8D28A]">
                Select Staff Employee Profile
              </label>
              <select
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2.5 text-sm font-bold text-[#3B2314]"
              >
                {data.profiles.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.staffCode} — {emp.fullName} ({emp.jobTitle})
                  </option>
                ))}
              </select>

              {selectedMonthlySummary && (
                <div className="mt-4 rounded-2xl bg-[#3B2314] p-4 text-xs text-[#FAF6F0]">
                  <div className="flex justify-between">
                    <span>Monthly Basic ({monthKey})</span>
                    <span className="font-bold">{formatPKR(selectedMonthlySummary.basicSalary)}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-emerald-300">
                    <span>+ Bonuses &amp; Adjustments</span>
                    <span>+{formatPKR(selectedMonthlySummary.bonuses + selectedMonthlySummary.adjustments)}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-rose-300">
                    <span>− Salary Advances</span>
                    <span>-{formatPKR(selectedMonthlySummary.salaryAdvances)}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-rose-300">
                    <span>− Personal Food Expenses</span>
                    <span>-{formatPKR(selectedMonthlySummary.personalFoodExpenses)}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-rose-300">
                    <span>− Other Deductions</span>
                    <span>-{formatPKR(selectedMonthlySummary.otherDeductions)}</span>
                  </div>
                  <div className="mt-2 flex justify-between border-t border-white/15 pt-2 font-serif text-base font-bold text-[#E8D28A]">
                    <span>Net Salary Payable</span>
                    <span>{formatPKR(selectedMonthlySummary.netSalaryPayable)}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 flex items-center gap-2 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                <Plus className="h-4 w-4 text-[#5C3620]" />
                Record Staff Ledger Transaction
              </h3>
              <form onSubmit={handleAddLedgerTx} className="space-y-3">
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as StaffLedgerTxType)}
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-bold"
                >
                  <option value="PERSONAL_FOOD">Personal Food Expense (Meals / Drinks)</option>
                  <option value="SALARY_ADVANCE">Salary Advance (Cash / Bank / Wallet)</option>
                  <option value="OTHER_DEDUCTION">Other Deduction (Fine / Breakage / Misc)</option>
                  <option value="BONUS">Bonus (+)</option>
                  <option value="ADJUSTMENT">Salary Adjustment (+ / -)</option>
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="Amount (PKR)"
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-bold"
                    required
                  />
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-bold"
                    required
                  />
                </div>

                {txType === 'SALARY_ADVANCE' && (
                  <select
                    value={txPayMethod}
                    onChange={(e) => setTxPayMethod(e.target.value as FinanceAccountType)}
                    className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CASH">Paid via Cash</option>
                    <option value="BANK">Paid via Bank</option>
                    <option value="JAZZCASH">Paid via JazzCash</option>
                    <option value="EASYPAISA">Paid via Easypaisa</option>
                    <option value="RAAST">Paid via Raast</option>
                  </select>
                )}

                {txType === 'ADJUSTMENT' && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#5C4538] dark:text-[#CFC0B5]">
                    <input
                      type="checkbox"
                      checked={txNegAdj}
                      onChange={(e) => setTxNegAdj(e.target.checked)}
                    />
                    Negative Adjustment (Deduct from salary)
                  </label>
                )}

                <input
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  placeholder={
                    txType === 'PERSONAL_FOOD'
                      ? 'e.g. Zinger Burger & Cold Coffee'
                      : 'Description'
                  }
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                  required
                />

                {txType === 'OTHER_DEDUCTION' && (
                  <input
                    value={txReason}
                    onChange={(e) => setTxReason(e.target.value)}
                    placeholder="Deduction reason (mandatory for audit)"
                    className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                    required
                  />
                )}

                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#5C3620] py-2.5 text-xs font-bold text-white hover:bg-[#3B2314]"
                >
                  <Utensils className="h-3.5 w-3.5 text-[#E8D28A]" />
                  Post to Staff Ledger &amp; Accounting
                </button>
              </form>
            </div>
          </div>

          {/* Right: Individual Financial Ledger Statement with Running Balance */}
          <div className="lg:col-span-7 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DAC8] pb-3 dark:border-[#C9A227]/20">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  {selectedProfile.staffCode} — {selectedProfile.fullName}
                </h2>
                <p className="text-xs text-[#6E5648] dark:text-[#CFC0B5]">
                  Individual Financial Statement • Closing Balance: {formatPKR(closingBalance)}
                </p>
              </div>
              <button
                onClick={() => window.print()}
                className="no-print inline-flex items-center gap-1.5 rounded-xl bg-[#3B2314] px-3 py-1.5 text-xs font-bold text-[#E8D28A]"
              >
                <Printer className="h-3.5 w-3.5" /> Print Statement
              </button>
            </div>

            {/* Filters: Daily, Weekly, Monthly, Custom */}
            <div className="no-print mb-4 flex flex-wrap items-center gap-2">
              {(['daily', 'weekly', 'monthly', 'all', 'custom'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setStmtFilter(f)}
                  className={`rounded-lg px-3 py-1 text-[11px] font-bold capitalize ${
                    stmtFilter === f
                      ? 'bg-[#5C3620] text-white'
                      : 'border border-[#D8CCBA] bg-white text-[#3B2314]'
                  }`}
                >
                  {f}
                </button>
              ))}
              {stmtFilter === 'custom' && (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="rounded-lg border border-[#D8CCBA] px-2 py-1"
                  />
                  <span>to</span>
                  <input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="rounded-lg border border-[#D8CCBA] px-2 py-1"
                  />
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6DAC8] text-[#6E5648] dark:border-[#C9A227]/20 dark:text-[#CFC0B5]">
                    <th className="py-2 pr-2">Date</th>
                    <th className="py-2 pr-2">Transaction</th>
                    <th className="py-2 pr-2 text-right">Debit (+)</th>
                    <th className="py-2 pr-2 text-right">Credit (−)</th>
                    <th className="py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE3D8] dark:divide-[#C9A227]/15">
                  {statementRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#6E5648]">
                        No ledger transactions in this period.
                      </td>
                    </tr>
                  ) : (
                    statementRows.map((row) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-2 font-mono text-[11px]">{row.date}</td>
                        <td className="py-2.5 pr-2">
                          <p className="font-semibold text-[#3B2314] dark:text-[#FFFDF9]">{row.transaction}</p>
                          {row.note && <p className="text-[10px] text-[#6E5648]">Reason: {row.note}</p>}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                          {row.debit > 0 ? formatPKR(row.debit) : '—'}
                        </td>
                        <td className="py-2.5 pr-2 text-right font-bold text-rose-700 dark:text-rose-400">
                          {row.credit > 0 ? formatPKR(row.credit) : '—'}
                        </td>
                        <td className="py-2.5 text-right font-serif font-bold text-[#3B2314] dark:text-[#E8D28A]">
                          {formatPKR(row.balance)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SECURITY, PERMISSIONS & AUDIT LOG */}
      {tab === 'security' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-2 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              <UserCheck className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
              Accountant Financial Permissions
            </h2>
            <p className="mb-4 text-xs text-[#6E5648] dark:text-[#CFC0B5]">
              Cashiers, Kitchen staff, and general portal users are strictly blocked from payroll ledgers unless Owner/Admin explicitly grants access.
            </p>

            {data.currentActor.role !== 'OWNER' ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                Only Owner/Admin (`owner@cafetime.pk`) can grant or revoke financial permissions.
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                {data.staffUsersForPermissions.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-2xl border border-[#E6DAC8] bg-white p-3 dark:border-[#C9A227]/20 dark:bg-[#1A100A]"
                  >
                    <div>
                      <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{u.name}</p>
                      <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                        {u.email} • Role: {u.role}
                      </p>
                    </div>
                    {u.role === 'OWNER' ? (
                      <span className="rounded-full bg-[#3B2314] px-2.5 py-1 text-[10px] font-bold text-[#E8D28A]">
                        Admin Full Access
                      </span>
                    ) : (
                      <button
                        onClick={() => handleTogglePermission(u.id)}
                        className={`rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                          u.hasFinancialAccess
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            : 'bg-rose-100 text-rose-900 border border-rose-300'
                        }`}
                      >
                        {u.hasFinancialAccess ? 'Access Granted ✓ (Revoke)' : 'Blocked ✕ (Grant)'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-3 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              <History className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
              Financial &amp; Payroll Audit Log ({data.auditLogs.length})
            </h2>
            <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
              {data.auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[#E6DAC8] bg-white p-3 dark:border-[#C9A227]/20 dark:bg-[#1A100A]"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-bold text-[#5C3620] dark:text-[#E8D28A]">
                      {log.action} • {log.actorName} ({log.actorRole})
                    </span>
                    <span className="text-[10px] text-[#6E5648]">
                      {new Date(log.createdAt).toLocaleString('en-PK')}
                    </span>
                  </div>
                  <p className="mt-1 text-[#3B2314] dark:text-[#FAF6F0]">{log.details}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT STAFF MODAL */}
      {staffModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-[#C9A227]/40 bg-[#FFFDF9] p-6 text-[#24140B] shadow-2xl dark:bg-[#24160E] dark:text-[#FAF6F0]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                {editingStaff ? `Edit Staff: ${editingStaff.staffCode}` : 'Add New Staff Profile'}
              </h3>
              <button onClick={() => setStaffModalOpen(false)} className="rounded-lg p-1 hover:bg-black/10 dark:hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStaff} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={empCode}
                  onChange={(e) => setEmpCode(e.target.value)}
                  disabled={Boolean(editingStaff)}
                  placeholder="Staff ID (EMP-106)"
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-mono font-bold text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                  required
                />
                <select
                  value={empStatus}
                  onChange={(e) => setEmpStatus(e.target.value as EmploymentStatus)}
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-bold text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>
              <input
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-semibold text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={empJob}
                  onChange={(e) => setEmpJob(e.target.value)}
                  placeholder="Job Title (e.g. Grill Chef)"
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                  required
                />
                <input
                  value={empDept}
                  onChange={(e) => setEmpDept(e.target.value)}
                  placeholder="Department"
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={empPhone}
                  onChange={(e) => setEmpPhone(e.target.value)}
                  placeholder="Phone (03XX-XXXXXXX)"
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                />
                <input
                  value={empCnic}
                  onChange={(e) => setEmpCnic(e.target.value)}
                  placeholder="CNIC (optional)"
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-[#5C3620] dark:text-[#E8D28A]">
                  Basic Monthly Salary (PKR)
                </label>
                <input
                  type="number"
                  value={empSalary}
                  onChange={(e) => setEmpSalary(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-bold text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#5C3620] py-2.5 font-bold text-white hover:bg-[#3B2314]"
              >
                {editingStaff ? 'Save Staff Updates' : 'Create Staff Profile'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PAY SALARY MODAL */}
      {payingPayroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-[#C9A227]/40 bg-[#FFFDF9] p-6 text-[#24140B] shadow-2xl dark:bg-[#24160E] dark:text-[#FAF6F0]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Pay Monthly Salary
              </h3>
              <button onClick={() => setPayingPayroll(null)} className="rounded-lg p-1 hover:bg-black/10 dark:hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-[#6E5648] dark:text-[#CFC0B5]">
              {payingPayroll.staffCode} • {payingPayroll.staffName} • Remaining Net Payable:{' '}
              <strong className="text-[#3B2314] dark:text-[#E8D28A]">
                {formatPKR(payingPayroll.remainingPayable)}
              </strong>
            </p>
            <form onSubmit={handlePaySalary} className="space-y-3 text-xs">
              <input
                type="number"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                max={payingPayroll.remainingPayable}
                className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-sm font-bold text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as FinanceAccountType)}
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-semibold text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                >
                  <option value="CASH">Cash</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="RAAST">Raast</option>
                  <option value="JAZZCASH">JazzCash</option>
                  <option value="EASYPAISA">Easypaisa</option>
                </select>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 font-semibold text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
                  required
                />
              </div>
              <input
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Payment note / reference (optional)"
                className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-[#24140B] dark:border-[#C9A227]/35 dark:bg-[#1A100A] dark:text-[#FAF6F0]"
              />
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 font-bold text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4" /> Confirm Salary Payment
              </button>
            </form>
          </div>
        </div>
      )}

      {/* INDIVIDUAL SALARY SLIP PRINT MODAL */}
      {slipPayroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-[#C9A227]/50 bg-white p-6 text-xs text-[#24140B] shadow-2xl">
            <div className="no-print mb-3 flex justify-between items-center">
              <span className="font-bold text-[#5C3620]">Employee Salary Slip</span>
              <div className="flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="rounded-lg bg-[#5C3620] px-3 py-1.5 font-bold text-white"
                >
                  <Printer className="inline h-3.5 w-3.5 mr-1" /> Print Slip
                </button>
                <button
                  onClick={() => setSlipPayroll(null)}
                  className="rounded-lg border px-2.5 py-1.5 font-bold"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="border-b-2 border-[#3B2314] pb-3 text-center">
              <h3 className="font-serif text-xl font-bold text-[#3B2314]">CAFE TIME</h3>
              <p className="text-[11px] text-[#6E5648]">Monthly Salary Slip • {slipPayroll.monthKey}</p>
            </div>
            <div className="my-3 space-y-1">
              <p><strong>Staff ID:</strong> {slipPayroll.staffCode}</p>
              <p><strong>Employee:</strong> {slipPayroll.staffName}</p>
              <p><strong>Status:</strong> {slipPayroll.status} {slipPayroll.paymentDate ? `(${slipPayroll.paymentDate} via ${slipPayroll.paymentMethod})` : ''}</p>
            </div>
            <div className="space-y-1.5 border-y border-dashed border-[#D8CCBA] py-3">
              <div className="flex justify-between"><span>Monthly Basic Salary</span><span>{formatPKR(slipPayroll.basicSalary)}</span></div>
              <div className="flex justify-between text-emerald-700"><span>(+) Bonuses</span><span>{formatPKR(slipPayroll.bonuses)}</span></div>
              <div className="flex justify-between"><span>(+/-) Adjustments</span><span>{formatPKR(slipPayroll.adjustments)}</span></div>
              <div className="flex justify-between text-rose-700"><span>(−) Salary Advances</span><span>-{formatPKR(slipPayroll.salaryAdvances)}</span></div>
              <div className="flex justify-between text-rose-700"><span>(−) Personal Food Expenses</span><span>-{formatPKR(slipPayroll.personalFoodExpenses)}</span></div>
              <div className="flex justify-between text-rose-700"><span>(−) Other Deductions</span><span>-{formatPKR(slipPayroll.otherDeductions)}</span></div>
            </div>
            <div className="mt-3 flex justify-between font-serif text-base font-bold text-[#3B2314]">
              <span>Net Salary Payable</span>
              <span>{formatPKR(slipPayroll.netSalaryPayable)}</span>
            </div>
            <div className="mt-1 flex justify-between text-[11px]">
              <span>Paid: {formatPKR(slipPayroll.paidAmount)}</span>
              <span>Balance Due: {formatPKR(slipPayroll.remainingPayable)}</span>
            </div>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
