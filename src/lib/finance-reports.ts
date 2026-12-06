export interface ReportTableData {
  id: string;
  title: string;
  columns: string[];
  rows: (string | number)[][];
}

export function exportToCsv(filename: string, columns: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [columns.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const REPORT_CATALOG = [
  { id: '1', name: '1. Daily Sales Report' },
  { id: '2', name: '2. Monthly Sales Report' },
  { id: '3', name: '3. Annual Sales Report' },
  { id: '4', name: '4. Profit & Loss Report' },
  { id: '5', name: '5. Balance Sheet' },
  { id: '6', name: '6. Cash Flow Statement' },
  { id: '7', name: '7. Trial Balance' },
  { id: '8', name: '8. General Ledger Report' },
  { id: '9', name: '9. Cash Ledger Report' },
  { id: '10', name: '10. Bank Ledger Report' },
  { id: '11', name: '11. Supplier Ledger Report' },
  { id: '12', name: '12. Customer Ledger Report' },
  { id: '13', name: '13. Expense Report' },
  { id: '14', name: '14. Purchase Report' },
  { id: '15', name: '15. Inventory Valuation Report' },
  { id: '16', name: '16. Cost of Goods Sold (COGS) Report' },
  { id: '17', name: '17. Tax Report' },
  { id: '18', name: '18. Outstanding Payables Report' },
  { id: '19', name: '19. Outstanding Receivables Report' },
  { id: '20', name: '20. Payment Method Analysis' },
  { id: '21', name: '21. Daily Cash Closing Report' },
  { id: '22', name: '22. Staff Financial Activity Report' },
] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildReportData(reportId: string, data: any): ReportTableData {
  const adv = data.advanced;
  const pnl = adv.periodProfitAndLoss;
  const bs = data.balanceSheet;
  const cf = adv.detailedCashFlow;
  const tb = adv.trialBalance;
  const orders = data.orders || [];

  switch (reportId) {
    case '1':
      return {
        id: '1',
        title: 'Daily Sales Report',
        columns: ['Order #', 'Table', 'Customer', 'Status', 'Payment', 'Total (PKR)', 'Date'],
        rows: orders.map((o: any) => [
          o.orderNumber,
          `Table ${o.tableNumber}`,
          o.customerName,
          o.status,
          `${o.paymentStatus} (${o.paymentMethod || '—'})`,
          o.total,
          new Date(o.createdAt).toLocaleString('en-PK'),
        ]),
      };
    case '2':
    case '3':
      return {
        id: reportId,
        title: reportId === '2' ? 'Monthly Sales Trend Report' : 'Annual Revenue & Profit Summary',
        columns: ['Date', 'Revenue (PKR)', 'COGS (PKR)', 'Gross Profit (PKR)', 'Expenses (PKR)', 'Net Profit (PKR)'],
        rows: (adv.analytics.dailyTrend || []).map((d: any) => [
          d.date,
          d.revenue,
          d.cogs,
          d.grossProfit,
          d.expenses,
          d.netProfit,
        ]),
      };
    case '4':
      return {
        id: '4',
        title: `Profit & Loss Report (${adv.range.label})`,
        columns: ['Line Item', 'Amount (PKR)'],
        rows: [
          ['Gross Sales Revenue', pnl.grossSales],
          ['Other Income & Staff Food Recovery', pnl.otherIncome + pnl.staffFoodRecovery],
          ['Less: Discounts & Returns', -(pnl.discounts + pnl.returns)],
          ['Net Sales', pnl.netSales],
          ['Less: Cost of Goods Sold (COGS)', -pnl.cogs],
          ['Gross Profit', pnl.grossProfit],
          ['Salaries Expense', -pnl.salaries],
          ['Rent Expense', -pnl.rent],
          ['Electricity, Gas & Water Utilities', -pnl.utilities],
          ['Internet & Maintenance', -pnl.maintenanceInternet],
          ['Marketing & Packaging', -pnl.marketingPackaging],
          ['Other Operating Expenses', -pnl.otherExpenses],
          ['Operating Profit', pnl.operatingProfit],
          ['Stock Wastage Loss', -pnl.wastage],
          ['Net Profit After Tax', pnl.netProfitAfterTax],
        ],
      };
    case '5':
      return {
        id: '5',
        title: 'Balance Sheet',
        columns: ['Section', 'Account', 'Amount (PKR)'],
        rows: [
          ['Assets', 'Cash in Hand & Counter', bs.assets.cash],
          ['Assets', 'Meezan Bank', bs.assets.bank],
          ['Assets', 'JazzCash / Easypaisa / Raast', bs.assets.jazzcash + bs.assets.easypaisa + bs.assets.raast],
          ['Assets', 'Customer Receivables (Udhaar)', bs.assets.accountsReceivable],
          ['Assets', 'Staff Advances & Food Receivables', (bs.assets.staffAdvancesAsset || 0) + (bs.assets.staffFoodReceivable || 0)],
          ['Assets', 'Inventory Asset', bs.assets.inventoryAsset],
          ['Assets', 'Equipment & Furniture (Fixed)', bs.assets.fixedAssets || 0],
          ['Assets', 'TOTAL ASSETS', bs.assets.totalAssets],
          ['Liabilities', 'Supplier Payables', bs.liabilities.accountsPayable],
          ['Liabilities', 'Salaries Payable', bs.liabilities.salariesPayable || 0],
          ['Liabilities', 'Taxes Payable', bs.liabilities.taxesPayable || 0],
          ['Equity', 'Owner Capital', bs.equity.openingEquity],
          ['Equity', 'Less: Owner Drawings', -(bs.equity.ownerDrawings || 0)],
          ['Equity', 'Current Period Net Profit', bs.equity.currentNetProfit],
          ['Equity & Liab', 'TOTAL LIABILITIES + EQUITY', bs.totalLiabilitiesAndEquity],
        ],
      };
    case '6':
      return {
        id: '6',
        title: `Cash Flow Statement (${adv.range.label})`,
        columns: ['Activity Section', 'Description', 'Amount (PKR)'],
        rows: [
          ['Opening', 'Opening Cash & Digital Balance', cf.openingCash],
          ['Operating', 'Cash & Digital Sales Inflows', cf.operating.inflows],
          ['Operating', 'Operating Cash Outflows (Purchases/Exp/Payroll)', -cf.operating.outflows],
          ['Operating', 'Net Operating Cash Flow', cf.operating.net],
          ['Investing', 'Net Investing Cash Flow (Fixed Assets)', cf.investing.net],
          ['Financing', 'Net Financing Cash Flow (Capital/Drawings)', cf.financing.net],
          ['Closing', 'Closing Cash & Wallet Balance', cf.closingCash],
        ],
      };
    case '7':
      return {
        id: '7',
        title: `Trial Balance (${adv.range.label})`,
        columns: ['Code', 'Account', 'Opening Dr', 'Opening Cr', 'Period Dr', 'Period Cr', 'Closing Dr', 'Closing Cr'],
        rows: [
          ...tb.rows.map((r: any) => [
            r.code,
            r.name,
            r.openingDebit,
            r.openingCredit,
            r.periodDebit,
            r.periodCredit,
            r.closingDebit,
            r.closingCredit,
          ]),
          [
            'TOTAL',
            tb.isBalanced ? 'BALANCED' : 'IMBALANCE',
            tb.totals.openingDebit,
            tb.totals.openingCredit,
            tb.totals.periodDebit,
            tb.totals.periodCredit,
            tb.totals.closingDebit,
            tb.totals.closingCredit,
          ],
        ],
      };
    case '8':
    case '9':
    case '10':
      return {
        id: reportId,
        title: adv.activeLedger.title,
        columns: ['Date', 'Voucher #', 'Account', 'Description', 'Debit', 'Credit', 'Running Balance', 'Created By'],
        rows: adv.activeLedger.rows.map((r: any) => [
          new Date(r.date).toLocaleString('en-PK'),
          r.voucherNumber,
          `${r.accountCode} ${r.accountName}`,
          r.description,
          r.debit,
          r.credit,
          r.runningBalance,
          r.createdBy,
        ]),
      };
    case '11':
    case '18':
      return {
        id: reportId,
        title: reportId === '11' ? 'Supplier Ledger Report' : 'Outstanding Supplier Payables',
        columns: ['Supplier', 'Category', 'Phone', 'Total Purchased', 'Total Paid', 'Balance Owed (PKR)'],
        rows: (data.suppliers || []).map((s: any) => [
          s.name,
          s.category,
          s.phone,
          s.totalPurchased,
          s.totalPaid,
          s.balanceOwed,
        ]),
      };
    case '12':
    case '19':
      return {
        id: reportId,
        title: reportId === '12' ? 'Customer Credit Ledger' : 'Outstanding Customer Receivables',
        columns: ['Customer', 'Phone', 'Original Amount', 'Paid Amount', 'Remaining Balance', 'Status'],
        rows: (data.customerCredits || []).map((c: any) => [
          c.customerName,
          c.phone || '—',
          c.originalAmount,
          c.paidAmount,
          c.remainingBalance,
          c.status,
        ]),
      };
    case '13':
      return {
        id: '13',
        title: `Expense Report (${adv.range.label})`,
        columns: ['Date', 'Title', 'Category', 'Paid To', 'Method', 'Amount (PKR)', 'Recorded By'],
        rows: (adv.expenses || []).map((e: any) => [
          new Date(e.createdAt).toLocaleString('en-PK'),
          e.title,
          e.category,
          e.paidTo || '—',
          e.paymentAccount || 'CASH',
          e.amount,
          e.recordedBy,
        ]),
      };
    case '14':
      return {
        id: '14',
        title: 'Purchase Orders Report',
        columns: ['PO #', 'Supplier', 'Invoice #', 'Location', 'Payment Mode', 'Total (PKR)', 'Paid (PKR)'],
        rows: (data.purchases || []).map((p: any) => [
          p.poNumber,
          p.supplierName,
          p.invoiceNumber,
          p.targetLocation,
          p.paymentMode,
          p.totalAmount,
          p.paidAmount,
        ]),
      };
    case '15':
      return {
        id: '15',
        title: 'Inventory Valuation Report',
        columns: ['Material', 'Category', 'Central', 'Main Kitchen', 'Outlet', 'Unit Cost', 'Total Value (PKR)'],
        rows: (data.rawMaterials || []).map((m: any) => {
          const qty = m.centralKitchenQty + m.mainKitchenQty + m.outletQty;
          return [
            m.name,
            m.category,
            m.centralKitchenQty,
            m.mainKitchenQty,
            m.outletQty,
            m.unitCost,
            Math.round(qty * m.unitCost),
          ];
        }),
      };
    case '16':
      return {
        id: '16',
        title: 'Cost of Goods Sold & Product Profitability Report',
        columns: ['Menu Item', 'Qty Sold', 'Revenue (PKR)', 'Recipe COGS (PKR)', 'Gross Profit (PKR)'],
        rows: (adv.analytics.productProfitability || []).map((p: any) => [
          p.name,
          p.qty,
          p.revenue,
          p.cost,
          p.profit,
        ]),
      };
    case '17':
      return {
        id: '17',
        title: 'Tax Liability & Summary Report',
        columns: ['Metric', 'Amount (PKR)'],
        rows: [
          ['Period Taxable Sales', pnl.netSales],
          ['Taxes Payable Balance', bs.liabilities.taxesPayable || 0],
          ['Period Tax Accrued', pnl.taxes || 0],
        ],
      };
    case '20':
      return {
        id: '20',
        title: `Payment Method Analysis (${adv.range.label})`,
        columns: ['Payment Method', 'Total Volume (PKR)'],
        rows: Object.entries(adv.analytics.paymentMix || {}).map(([k, v]) => [k, Number(v)]),
      };
    case '21':
      return {
        id: '21',
        title: 'Daily Cash Closing (EOD) History',
        columns: ['Date', 'Opening Cash', 'Cash Sales', 'Expenses', 'Expected Cash', 'Actual Count', 'Difference', 'Closed By'],
        rows: (data.eodReports || []).map((r: any) => [
          r.businessDate,
          r.openingCash,
          r.cashSales,
          r.totalExpenses,
          r.expectedCashInHand,
          r.actualCashCounted,
          r.cashDifference,
          r.closedBy,
        ]),
      };
    case '22':
    default:
      return {
        id: '22',
        title: 'Staff Financial Activity & Audit Report',
        columns: ['Timestamp', 'User', 'Role', 'Action', 'Entity', 'Details'],
        rows: (adv.auditLogs || []).map((a: any) => [
          new Date(a.createdAt).toLocaleString('en-PK'),
          a.actorName,
          a.actorRole,
          a.action,
          a.entityType,
          a.updatedValue || a.reason || '—',
        ]),
      };
  }
}
