import type {
  CustomerCreditRecord,
  DishRecipe,
  EODReportRecord,
  ExpenseRecord,
  FinanceAccountType,
  InventoryItem,
  JournalEntry,
  JournalEventType,
  JournalLine,
  LedgerAccount,
  MenuItem,
  Order,
  PaymentMethod,
  PurchaseOrderLine,
  PurchaseOrderRecord,
  PurchasePaymentMode,
  OrderItem,
  RawMaterialItem,
  StockLocation,
  StockTransferRecord,
  StockWastageRecord,
  SupplierPaymentRecord,
  SupplierRecord,
  VelvetDatabase,
} from './types';

export const ACCOUNT_CODES = {
  CASH: '1001',
  CASH_COUNTER: '1005',
  BANK: '1010',
  JAZZCASH: '1020',
  EASYPAISA: '1030',
  RAAST: '1040',
  AR: '1100',
  STAFF_ADVANCE: '1150',
  STAFF_FOOD_RECEIVABLE: '1160',
  INVENTORY: '1200',
  EQUIPMENT: '1300',
  AP: '2001',
  SALARIES_PAYABLE: '2100',
  TAXES_PAYABLE: '2200',
  REFUND_PAYABLE: '2250',
  SHORT_TERM_LOAN: '2300',
  EQUITY: '3001',
  OWNER_DRAWINGS: '3010',
  RETAINED_EARNINGS: '3020',
  SALES: '4001',
  BEVERAGE_SALES: '4005',
  DISCOUNTS: '4010',
  SALES_RETURNS: '4015',
  STAFF_FOOD_RECOVERY: '4020',
  OTHER_INCOME: '4030',
  CANCELLATION_FEE: '4040',
  COGS: '5001',
  OP_EXPENSE: '5100',
  RENT_EXPENSE: '5110',
  UTILITIES_EXPENSE: '5120',
  MAINTENANCE_INTERNET_EXPENSE: '5130',
  MARKETING_PACKAGING_EXPENSE: '5140',
  STAFF_SALARIES_EXPENSE: '5150',
  WASTAGE: '5200',
} as const;

export function createDefaultAccounts(): LedgerAccount[] {
  return [
    { code: '1001', name: 'Cash in Hand (Vault / Main)', category: 'ASSET', balance: 0 },
    { code: '1005', name: 'Cash at Counter (POS Drawer)', category: 'ASSET', balance: 0 },
    { code: '1010', name: 'Meezan Bank Account', category: 'ASSET', balance: 0 },
    { code: '1020', name: 'JazzCash Business Wallet', category: 'ASSET', balance: 0 },
    { code: '1030', name: 'Easypaisa Business Wallet', category: 'ASSET', balance: 0 },
    { code: '1040', name: 'Raast Instant Account', category: 'ASSET', balance: 0 },
    { code: '1100', name: 'Accounts Receivable (Customer Udhaar)', category: 'ASSET', balance: 0 },
    { code: '1150', name: 'Employee Salary Advances (Asset)', category: 'ASSET', balance: 0 },
    { code: '1160', name: 'Staff Personal Food Receivable', category: 'ASSET', balance: 0 },
    { code: '1200', name: 'Inventory Asset (Raw & Packaging)', category: 'ASSET', balance: 0 },
    { code: '1300', name: 'Equipment & Furniture (Fixed Assets)', category: 'ASSET', balance: 0 },
    { code: '2001', name: 'Accounts Payable (Supplier Udhaar)', category: 'LIABILITY', balance: 0 },
    { code: '2100', name: 'Salaries Payable', category: 'LIABILITY', balance: 0 },
    { code: '2200', name: 'Taxes Payable', category: 'LIABILITY', balance: 0 },
    { code: '2250', name: 'Customer Advance / Refund Clearing', category: 'LIABILITY', balance: 0 },
    { code: '2300', name: 'Short-Term Loans', category: 'LIABILITY', balance: 0 },
    { code: '3001', name: 'Owner Capital & Opening Equity', category: 'EQUITY', balance: 0 },
    { code: '3010', name: 'Owner Drawings (Withdrawals)', category: 'CONTRA_EQUITY', balance: 0 },
    { code: '3020', name: 'Retained Earnings', category: 'EQUITY', balance: 0 },
    { code: '4001', name: 'Food & Grill Sales Revenue', category: 'INCOME', balance: 0 },
    { code: '4005', name: 'Beverage & Coffee Sales Revenue', category: 'INCOME', balance: 0 },
    { code: '4010', name: 'Sales Discounts', category: 'CONTRA_INCOME', balance: 0 },
    { code: '4015', name: 'Sales Returns & Refunds', category: 'CONTRA_INCOME', balance: 0 },
    { code: '4020', name: 'Staff Food Recovery Income', category: 'INCOME', balance: 0 },
    { code: '4030', name: 'Other Income & Catering', category: 'INCOME', balance: 0 },
    { code: '4040', name: 'Cancellation Fee Income', category: 'INCOME', balance: 0 },
    { code: '5001', name: 'Cost of Goods Sold (COGS)', category: 'EXPENSE', balance: 0 },
    { code: '5100', name: 'Other Operating & Cleaning Expenses', category: 'EXPENSE', balance: 0 },
    { code: '5110', name: 'Rent Expense', category: 'EXPENSE', balance: 0 },
    { code: '5120', name: 'Electricity, Gas & Water Utilities', category: 'EXPENSE', balance: 0 },
    { code: '5130', name: 'Internet & Maintenance Expenses', category: 'EXPENSE', balance: 0 },
    { code: '5140', name: 'Marketing, Packaging & Delivery Expenses', category: 'EXPENSE', balance: 0 },
    { code: '5150', name: 'Staff Salaries Expense', category: 'EXPENSE', balance: 0 },
    { code: '5200', name: 'Stock Wastage & Spoilage Expense', category: 'EXPENSE', balance: 0 },
  ];
}

export function mapExpenseCategoryToAccountCode(category: string): string {
  const c = category.toLowerCase();
  if (c.includes('rent')) return ACCOUNT_CODES.RENT_EXPENSE;
  if (c.includes('electric') || c.includes('gas') || c.includes('water') || c.includes('utilit')) {
    return ACCOUNT_CODES.UTILITIES_EXPENSE;
  }
  if (c.includes('internet') || c.includes('maint')) {
    return ACCOUNT_CODES.MAINTENANCE_INTERNET_EXPENSE;
  }
  if (c.includes('market') || c.includes('packag') || c.includes('deliver')) {
    return ACCOUNT_CODES.MARKETING_PACKAGING_EXPENSE;
  }
  if (c.includes('salary') || c.includes('payroll')) {
    return ACCOUNT_CODES.STAFF_SALARIES_EXPENSE;
  }
  return ACCOUNT_CODES.OP_EXPENSE;
}

export function ensurePayrollAccountsExist(db: VelvetDatabase): void {
  if (!db.accounts) db.accounts = createDefaultAccounts();
  for (const def of createDefaultAccounts()) {
    if (!db.accounts.some((a) => a.code === def.code)) {
      db.accounts.push({ ...def });
    }
  }
}

export function mapPaymentMethodToAccountCode(method: PaymentMethod | FinanceAccountType | string | null): string {
  switch (method) {
    case 'CASH':
      return ACCOUNT_CODES.CASH;
    case 'EASYPAISA':
      return ACCOUNT_CODES.EASYPAISA;
    case 'JAZZCASH':
      return ACCOUNT_CODES.JAZZCASH;
    case 'RAAST':
      return ACCOUNT_CODES.RAAST;
    case 'BANK':
    case 'BANK_TRANSFER':
      return ACCOUNT_CODES.BANK;
    case 'CREDIT':
      return ACCOUNT_CODES.AR;
    default:
      return ACCOUNT_CODES.CASH;
  }
}

export function postJournalEntry(
  db: VelvetDatabase,
  params: {
    eventType: JournalEventType;
    description: string;
    referenceId?: string;
    voucherNumber?: string;
    paymentMethod?: string;
    createdBy?: string;
    reversedEntryId?: string;
    lines: { accountCode: string; debit?: number; credit?: number }[];
    createdAt?: string;
  }
): JournalEntry {
  ensurePayrollAccountsExist(db);
  if (!db.journalEntries) {
    db.journalEntries = [];
  }

  // Duplicate prevention when an explicit referenceId + eventType is supplied (except reversals)
  if (params.referenceId && params.eventType !== 'REVERSAL_ADJUSTMENT') {
    const existing = db.journalEntries.find(
      (j) =>
        j.referenceId === params.referenceId &&
        j.eventType === params.eventType &&
        j.status !== 'REVERSED'
    );
    if (existing) {
      return existing;
    }
  }

  const normalizedLines: JournalLine[] = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (const raw of params.lines) {
    const debit = Math.round(Number(raw.debit || 0));
    const credit = Math.round(Number(raw.credit || 0));
    if (debit <= 0 && credit <= 0) continue;

    const acc = db.accounts.find((a) => a.code === raw.accountCode);
    if (!acc) continue;

    if (
      acc.category === 'ASSET' ||
      acc.category === 'EXPENSE' ||
      acc.category === 'CONTRA_INCOME' ||
      acc.category === 'CONTRA_EQUITY'
    ) {
      acc.balance += debit - credit;
    } else {
      acc.balance += credit - debit;
    }

    totalDebit += debit;
    totalCredit += credit;
    normalizedLines.push({
      accountCode: acc.code,
      accountName: acc.name,
      debit,
      credit,
    });
  }

  const nextNum = db.journalEntries.length + 1;
  const entryNumber = `JE-${String(nextNum).padStart(4, '0')}`;
  const entry: JournalEntry = {
    id: `je-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    entryNumber,
    voucherNumber: params.voucherNumber || `VCH-${String(nextNum).padStart(5, '0')}`,
    eventType: params.eventType,
    description: params.description,
    referenceId: params.referenceId,
    paymentMethod: params.paymentMethod,
    createdBy: params.createdBy || 'System Auto-Posting',
    status: 'POSTED',
    reversedEntryId: params.reversedEntryId,
    lines: normalizedLines,
    totalDebit,
    totalCredit,
    createdAt: params.createdAt || new Date().toISOString(),
  };

  db.journalEntries.unshift(entry);
  return entry;
}

export function computeMaterialStockTotal(m: RawMaterialItem): number {
  return Number((m.centralKitchenQty + m.mainKitchenQty + m.outletQty).toFixed(3));
}

export function computeRecipeCost(
  recipe: DishRecipe | undefined,
  rawMaterials: RawMaterialItem[],
  menuItem?: MenuItem
): { ingredientsCost: number; packagingCost: number; totalCost: number; marginAmount: number; marginPercent: number } {
  let ingredientsCost = 0;
  if (recipe) {
    for (const line of recipe.ingredients) {
      const mat = rawMaterials.find((m) => m.id === line.materialId);
      if (mat) {
        ingredientsCost += mat.unitCost * line.quantity;
      }
    }
    ingredientsCost += recipe.extraOverheadCost || 0;
  } else if (menuItem) {
    // Default 34% benchmark food cost if recipe not customized yet
    ingredientsCost = Math.round(menuItem.price * 0.34);
  }

  let packagingCost = 0;
  if (menuItem?.packagingType === 'burger') packagingCost = 28;
  else if (menuItem?.packagingType === 'fries') packagingCost = 22;
  else if (menuItem?.packagingType === 'drink') packagingCost = 24;

  const totalCost = Math.round(ingredientsCost + packagingCost);
  const price = menuItem?.price || 0;
  const marginAmount = Math.max(0, price - totalCost);
  const marginPercent = price > 0 ? Math.round((marginAmount / price) * 100) : 0;

  return {
    ingredientsCost: Math.round(ingredientsCost),
    packagingCost,
    totalCost,
    marginAmount,
    marginPercent,
  };
}

export function deductItemsIngredientsAndPostCOGS(
  db: VelvetDatabase,
  order: Order,
  itemsSubset: OrderItem[],
  batchLabel?: string
): number {
  if (!db.rawMaterials || !db.recipes) return 0;
  let batchCogs = 0;
  const now = new Date().toISOString();

  for (const item of itemsSubset) {
    const recipe = db.recipes.find((r) => r.menuItemId === item.menuItemId);
    const menuItem = db.menuItems.find((m) => m.id === item.menuItemId);
    const costInfo = computeRecipeCost(recipe, db.rawMaterials, menuItem);
    batchCogs += costInfo.totalCost * item.quantity;

    if (recipe) {
      for (const line of recipe.ingredients) {
        const mat = db.rawMaterials.find((m) => m.id === line.materialId);
        if (mat) {
          const used = line.quantity * item.quantity;
          if (mat.mainKitchenQty >= used) {
            mat.mainKitchenQty = Number((mat.mainKitchenQty - used).toFixed(3));
          } else {
            const rem = used - mat.mainKitchenQty;
            mat.mainKitchenQty = 0;
            mat.centralKitchenQty = Math.max(0, Number((mat.centralKitchenQty - rem).toFixed(3)));
          }
          mat.updatedAt = now;
        }
      }
    }
  }

  const roundedBatchCogs = Math.round(batchCogs);
  order.cogs = Math.round((order.cogs || 0) + roundedBatchCogs);
  if (roundedBatchCogs > 0) {
    postJournalEntry(db, {
      eventType: 'COGS_DEDUCTION',
      description: `COGS & recipe inventory deduction for ${order.orderNumber}${batchLabel ? ` (${batchLabel})` : ''}`,
      referenceId: batchLabel ? `${order.id}-${batchLabel}` : order.id,
      lines: [
        { accountCode: ACCOUNT_CODES.COGS, debit: roundedBatchCogs },
        { accountCode: ACCOUNT_CODES.INVENTORY, credit: roundedBatchCogs },
      ],
    });
  }

  return roundedBatchCogs;
}

export function deductOrderIngredientsAndPostCOGS(db: VelvetDatabase, order: Order): number {
  order.cogs = 0;
  return deductItemsIngredientsAndPostCOGS(db, order, order.items);
}

export function postOrderSaleAccounting(
  db: VelvetDatabase,
  order: Order,
  method: PaymentMethod,
  isCreditSale = false,
  overrideNetAmount?: number,
  paymentReferenceKey?: string
) {
  const refKey = paymentReferenceKey || order.id;
  // Prevent duplicate revenue entry for the same payment/order event
  const alreadyPosted = (db.journalEntries || []).some(
    (je) =>
      je.referenceId === refKey &&
      (je.eventType === 'ORDER_SALE' || je.eventType === 'CREDIT_SALE' || je.eventType === 'PAYMENT_COLLECTED')
  );
  if (alreadyPosted) return;

  const isIncremental = typeof overrideNetAmount === 'number' && overrideNetAmount > 0 && overrideNetAmount !== order.total;
  const net = Math.round(typeof overrideNetAmount === 'number' ? overrideNetAmount : order.total);
  const discount = isIncremental ? 0 : Math.round(order.discount || 0);
  const gross = isIncremental ? net : Math.round(order.subtotal || net + discount);

  if (net <= 0) return;

  if (isCreditSale || method === 'CREDIT') {
    const lines: { accountCode: string; debit?: number; credit?: number }[] = [
      { accountCode: ACCOUNT_CODES.AR, debit: net },
    ];
    if (discount > 0) lines.push({ accountCode: ACCOUNT_CODES.DISCOUNTS, debit: discount });
    lines.push({ accountCode: ACCOUNT_CODES.SALES, credit: gross });

    postJournalEntry(db, {
      eventType: 'CREDIT_SALE',
      description: `Credit Sale (Udhaar) ${order.orderNumber} — ${order.customerName}`,
      referenceId: refKey,
      lines,
    });

    const creditRec: CustomerCreditRecord = {
      id: `cr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      customerName: order.customerName,
      phone: order.customerPhone,
      orderId: order.id,
      orderNumber: order.orderNumber,
      originalAmount: net,
      paidAmount: 0,
      remainingBalance: net,
      status: 'OPEN',
      createdAt: order.createdAt,
      updatedAt: new Date().toISOString(),
    };
    db.customerCredits = db.customerCredits || [];
    db.customerCredits.unshift(creditRec);
  } else {
    const assetAcc = mapPaymentMethodToAccountCode(method);
    const lines: { accountCode: string; debit?: number; credit?: number }[] = [
      { accountCode: assetAcc, debit: net },
    ];
    if (discount > 0) lines.push({ accountCode: ACCOUNT_CODES.DISCOUNTS, debit: discount });
    lines.push({ accountCode: ACCOUNT_CODES.SALES, credit: gross });

    postJournalEntry(db, {
      eventType: 'ORDER_SALE',
      description: `Order ${order.orderNumber} paid via ${method.replace('_', ' ')}${isIncremental ? ' (Additional Items)' : ''}`,
      referenceId: refKey,
      lines,
    });
  }
}

export function createErpSeedData(menuItems: MenuItem[], inventory: InventoryItem[], expenses: ExpenseRecord[]): {
  rawMaterials: RawMaterialItem[];
  recipes: DishRecipe[];
  suppliers: SupplierRecord[];
  purchases: PurchaseOrderRecord[];
  supplierPayments: SupplierPaymentRecord[];
  stockTransfers: StockTransferRecord[];
  wastageRecords: StockWastageRecord[];
  customerCredits: CustomerCreditRecord[];
  accounts: LedgerAccount[];
  journalEntries: JournalEntry[];
  eodReports: EODReportRecord[];
  openingCashFloat: number;
} {
  const now = new Date().toISOString();

  const suppliers: SupplierRecord[] = [
    {
      id: 'sup-1',
      name: 'Al-Barakah Prime Meats',
      contactPerson: 'Haji Imran',
      phone: '0300-4411223',
      category: 'Meat & Poultry',
      creditLimit: 250000,
      balanceOwed: 32000,
      totalPurchased: 82000,
      totalPaid: 50000,
      createdAt: now,
    },
    {
      id: 'sup-2',
      name: 'Artisan Bakehouse & Dairy',
      contactPerson: 'Bilal Qureshi',
      phone: '0321-7788990',
      category: 'Buns, Cheese & Dairy',
      creditLimit: 120000,
      balanceOwed: 14500,
      totalPurchased: 34500,
      totalPaid: 20000,
      createdAt: now,
    },
    {
      id: 'sup-3',
      name: 'RoastCraft Coffee & Packaging',
      contactPerson: 'Usman Raza',
      phone: '0333-9091122',
      category: 'Espresso, Syrups & Packaging',
      creditLimit: 150000,
      balanceOwed: 0,
      totalPurchased: 45000,
      totalPaid: 45000,
      createdAt: now,
    },
  ];

  const rawMaterials: RawMaterialItem[] = [
    { id: 'mat-1', name: 'Beef Tenderloin Steak Cut', category: 'Proteins', unit: 'kg', unitCost: 2650, centralKitchenQty: 18, mainKitchenQty: 7, outletQty: 0, minThreshold: 6, supplierId: 'sup-1', updatedAt: now },
    { id: 'mat-2', name: 'Smashed Beef Patties (120g)', category: 'Proteins', unit: 'pcs', unitCost: 210, centralKitchenQty: 90, mainKitchenQty: 45, outletQty: 0, minThreshold: 30, supplierId: 'sup-1', updatedAt: now },
    { id: 'mat-3', name: 'Chicken Breast Fillet', category: 'Proteins', unit: 'kg', unitCost: 1180, centralKitchenQty: 22, mainKitchenQty: 9, outletQty: 0, minThreshold: 8, supplierId: 'sup-1', updatedAt: now },
    { id: 'mat-4', name: 'Toasted Brioche Burger Buns', category: 'Bakery', unit: 'pcs', unitCost: 55, centralKitchenQty: 110, mainKitchenQty: 50, outletQty: 0, minThreshold: 35, supplierId: 'sup-2', updatedAt: now },
    { id: 'mat-5', name: 'Aged Cheddar & Swiss Cheese', category: 'Dairy', unit: 'kg', unitCost: 1950, centralKitchenQty: 8, mainKitchenQty: 3.5, outletQty: 0, minThreshold: 3, supplierId: 'sup-2', updatedAt: now },
    { id: 'mat-6', name: 'Fresh Whole Milk', category: 'Dairy', unit: 'L', unitCost: 230, centralKitchenQty: 24, mainKitchenQty: 12, outletQty: 6, minThreshold: 10, supplierId: 'sup-2', updatedAt: now },
    { id: 'mat-7', name: 'Arabica Espresso Roast Beans', category: 'Beverages', unit: 'kg', unitCost: 3800, centralKitchenQty: 10, mainKitchenQty: 3, outletQty: 2, minThreshold: 3, supplierId: 'sup-3', updatedAt: now },
    { id: 'mat-8', name: 'Belgian Dark Chocolate & Cream', category: 'Desserts', unit: 'kg', unitCost: 2400, centralKitchenQty: 7, mainKitchenQty: 3, outletQty: 0, minThreshold: 2.5, supplierId: 'sup-3', updatedAt: now },
    { id: 'mat-9', name: 'Russet Potato Fries Cut', category: 'Produce', unit: 'kg', unitCost: 340, centralKitchenQty: 35, mainKitchenQty: 15, outletQty: 0, minThreshold: 12, supplierId: 'sup-2', updatedAt: now },
    { id: 'mat-10', name: 'Tiger Prawns (Cleaned)', category: 'Seafood', unit: 'kg', unitCost: 2900, centralKitchenQty: 8, mainKitchenQty: 3, outletQty: 0, minThreshold: 3, supplierId: 'sup-1', updatedAt: now },
    { id: 'mat-11', name: 'Fettuccine & Penne Pasta', category: 'Dry Pantry', unit: 'kg', unitCost: 620, centralKitchenQty: 14, mainKitchenQty: 6, outletQty: 0, minThreshold: 4, supplierId: 'sup-3', updatedAt: now },
    { id: 'mat-12', name: 'Lotus Biscoff & Syrups', category: 'Beverages', unit: 'kg', unitCost: 2100, centralKitchenQty: 6, mainKitchenQty: 2.5, outletQty: 1.5, minThreshold: 2, supplierId: 'sup-3', updatedAt: now },
  ];

  // Ensure unitCost on packaging inventory too
  for (const inv of inventory) {
    if (!inv.unitCost) {
      if (inv.name.toLowerCase().includes('burger')) inv.unitCost = 22;
      else if (inv.name.toLowerCase().includes('fries')) inv.unitCost = 18;
      else if (inv.name.toLowerCase().includes('cup') && !inv.name.toLowerCase().includes('lid')) inv.unitCost = 16;
      else if (inv.name.toLowerCase().includes('lid')) inv.unitCost = 6;
      else if (inv.name.toLowerCase().includes('straw')) inv.unitCost = 3;
      else if (inv.name.toLowerCase().includes('bag')) inv.unitCost = 14;
      else inv.unitCost = 5;
    }
  }

  const recipes: DishRecipe[] = [
    { menuItemId: 'menu-1', ingredients: [{ materialId: 'mat-1', quantity: 0.28 }, { materialId: 'mat-9', quantity: 0.15 }], extraOverheadCost: 110, updatedAt: now },
    { menuItemId: 'menu-2', ingredients: [{ materialId: 'mat-3', quantity: 0.45 }, { materialId: 'mat-9', quantity: 0.12 }], extraOverheadCost: 95, updatedAt: now },
    { menuItemId: 'menu-3', ingredients: [{ materialId: 'mat-3', quantity: 0.32 }, { materialId: 'mat-6', quantity: 0.12 }, { materialId: 'mat-5', quantity: 0.04 }], extraOverheadCost: 120, updatedAt: now },
    { menuItemId: 'menu-4', ingredients: [{ materialId: 'mat-2', quantity: 2 }, { materialId: 'mat-4', quantity: 1 }, { materialId: 'mat-5', quantity: 0.04 }], extraOverheadCost: 65, updatedAt: now },
    { menuItemId: 'menu-5', ingredients: [{ materialId: 'mat-3', quantity: 0.2 }, { materialId: 'mat-4', quantity: 1 }, { materialId: 'mat-5', quantity: 0.03 }], extraOverheadCost: 60, updatedAt: now },
    { menuItemId: 'menu-6', ingredients: [{ materialId: 'mat-2', quantity: 2 }, { materialId: 'mat-4', quantity: 1 }, { materialId: 'mat-5', quantity: 0.06 }], extraOverheadCost: 90, updatedAt: now },
    { menuItemId: 'menu-7', ingredients: [{ materialId: 'mat-11', quantity: 0.18 }, { materialId: 'mat-3', quantity: 0.18 }, { materialId: 'mat-6', quantity: 0.2 }, { materialId: 'mat-5', quantity: 0.05 }], extraOverheadCost: 80, updatedAt: now },
    { menuItemId: 'menu-8', ingredients: [{ materialId: 'mat-11', quantity: 0.18 }, { materialId: 'mat-10', quantity: 0.16 }], extraOverheadCost: 95, updatedAt: now },
    { menuItemId: 'menu-9', ingredients: [{ materialId: 'mat-9', quantity: 0.35 }, { materialId: 'mat-5', quantity: 0.04 }], extraOverheadCost: 55, updatedAt: now },
    { menuItemId: 'menu-10', ingredients: [{ materialId: 'mat-10', quantity: 0.18 }], extraOverheadCost: 85, updatedAt: now },
    { menuItemId: 'menu-11', ingredients: [{ materialId: 'mat-9', quantity: 0.28 }], extraOverheadCost: 30, updatedAt: now },
    { menuItemId: 'menu-12', ingredients: [{ materialId: 'mat-6', quantity: 0.28 }, { materialId: 'mat-12', quantity: 0.06 }], extraOverheadCost: 70, updatedAt: now },
    { menuItemId: 'menu-13', ingredients: [{ materialId: 'mat-12', quantity: 0.04 }], extraOverheadCost: 65, updatedAt: now },
    { menuItemId: 'menu-14', ingredients: [{ materialId: 'mat-7', quantity: 0.02 }, { materialId: 'mat-6', quantity: 0.25 }, { materialId: 'mat-12', quantity: 0.03 }], extraOverheadCost: 40, updatedAt: now },
    { menuItemId: 'menu-15', ingredients: [], extraOverheadCost: 95, updatedAt: now },
    { menuItemId: 'menu-16', ingredients: [{ materialId: 'mat-8', quantity: 0.12 }, { materialId: 'mat-6', quantity: 0.08 }], extraOverheadCost: 75, updatedAt: now },
    { menuItemId: 'menu-17', ingredients: [{ materialId: 'mat-5', quantity: 0.12 }, { materialId: 'mat-8', quantity: 0.06 }], extraOverheadCost: 85, updatedAt: now },
    { menuItemId: 'menu-18', ingredients: [{ materialId: 'mat-6', quantity: 0.25 }], extraOverheadCost: 65, updatedAt: now },
  ].filter((r) => menuItems.some((m) => m.id === r.menuItemId));

  // Initial financial balances matching realistic cafe setup
  const accounts = createDefaultAccounts();
  const invValue =
    rawMaterials.reduce((s, m) => s + computeMaterialStockTotal(m) * m.unitCost, 0) +
    inventory.reduce((s, i) => s + i.quantity * (i.unitCost || 10), 0);
  const apTotal = suppliers.reduce((s, sup) => s + sup.balanceOwed, 0);
  const openingCashFloat = 25000;
  const bankInit = 180000;
  const jcInit = 18000;
  const epInit = 22000;
  const raastInit = 30000;
  const totalAssets = openingCashFloat + bankInit + jcInit + epInit + raastInit + Math.round(invValue);
  const equityInit = totalAssets - apTotal;

  const setAcc = (code: string, val: number) => {
    const a = accounts.find((x) => x.code === code);
    if (a) a.balance = Math.round(val);
  };
  setAcc(ACCOUNT_CODES.CASH, openingCashFloat);
  setAcc(ACCOUNT_CODES.BANK, bankInit);
  setAcc(ACCOUNT_CODES.JAZZCASH, jcInit);
  setAcc(ACCOUNT_CODES.EASYPAISA, epInit);
  setAcc(ACCOUNT_CODES.RAAST, raastInit);
  setAcc(ACCOUNT_CODES.INVENTORY, Math.round(invValue));
  setAcc(ACCOUNT_CODES.AP, apTotal);
  setAcc(ACCOUNT_CODES.EQUITY, equityInit);

  const journalEntries: JournalEntry[] = [
    {
      id: 'je-opening-1',
      entryNumber: 'JE-0001',
      eventType: 'OPENING_BALANCE',
      description: 'Opening Capital, Cash/Digital Wallets, Inventory & Supplier Payables',
      lines: [
        { accountCode: ACCOUNT_CODES.CASH, accountName: 'Cash in Hand (Counter)', debit: openingCashFloat, credit: 0 },
        { accountCode: ACCOUNT_CODES.BANK, accountName: 'Meezan Bank Account', debit: bankInit, credit: 0 },
        { accountCode: ACCOUNT_CODES.JAZZCASH, accountName: 'JazzCash Business Wallet', debit: jcInit, credit: 0 },
        { accountCode: ACCOUNT_CODES.EASYPAISA, accountName: 'Easypaisa Business Wallet', debit: epInit, credit: 0 },
        { accountCode: ACCOUNT_CODES.RAAST, accountName: 'Raast Instant Account', debit: raastInit, credit: 0 },
        { accountCode: ACCOUNT_CODES.INVENTORY, accountName: 'Inventory Asset (Raw & Packaging)', debit: Math.round(invValue), credit: 0 },
        { accountCode: ACCOUNT_CODES.AP, accountName: 'Accounts Payable (Supplier Udhaar)', debit: 0, credit: apTotal },
        { accountCode: ACCOUNT_CODES.EQUITY, accountName: 'Owner Capital & Opening Equity', debit: 0, credit: equityInit },
      ],
      totalDebit: totalAssets,
      totalCredit: totalAssets,
      createdAt: now,
    },
  ];

  // Seed expenses into ledger
  const tempDb = { accounts, journalEntries } as VelvetDatabase;
  for (const exp of expenses) {
    if (!exp.paymentAccount) exp.paymentAccount = 'CASH';
    postJournalEntry(tempDb, {
      eventType: 'EXPENSE_ENTRY',
      description: `Expense: ${exp.title} (${exp.category})`,
      referenceId: exp.id,
      lines: [
        { accountCode: ACCOUNT_CODES.OP_EXPENSE, debit: exp.amount },
        { accountCode: mapPaymentMethodToAccountCode(exp.paymentAccount), credit: exp.amount },
      ],
      createdAt: exp.createdAt,
    });
  }

  const purchases: PurchaseOrderRecord[] = [
    {
      id: 'po-seed-1',
      poNumber: 'PO-101',
      supplierId: 'sup-1',
      supplierName: 'Al-Barakah Prime Meats',
      invoiceNumber: 'INV-AB-9921',
      targetLocation: 'CENTRAL_KITCHEN',
      items: [
        { materialId: 'mat-1', materialName: 'Beef Tenderloin Steak Cut', quantity: 10, unit: 'kg', unitCost: 2650, lineTotal: 26500 },
        { materialId: 'mat-2', materialName: 'Smashed Beef Patties (120g)', quantity: 26, unit: 'pcs', unitCost: 210, lineTotal: 5460 },
      ],
      totalAmount: 31960,
      paymentMode: 'CREDIT',
      paidAmount: 0,
      status: 'RECEIVED',
      notes: 'Weekly central kitchen meat restock on 15-day supplier credit',
      createdAt: now,
    },
  ];

  const stockTransfers: StockTransferRecord[] = [
    {
      id: 'tr-seed-1',
      materialId: 'mat-2',
      materialName: 'Smashed Beef Patties (120g)',
      quantity: 45,
      unit: 'pcs',
      fromLocation: 'CENTRAL_KITCHEN',
      toLocation: 'MAIN_KITCHEN',
      costValue: 9450,
      notes: 'Morning prep batch transfer to grill line',
      createdAt: now,
    },
  ];

  return {
    rawMaterials,
    recipes,
    suppliers,
    purchases,
    supplierPayments: [],
    stockTransfers,
    wastageRecords: [],
    customerCredits: [],
    accounts,
    journalEntries,
    eodReports: [],
    openingCashFloat,
  };
}

export function buildFinancialStatements(db: VelvetDatabase) {
  ensurePayrollAccountsExist(db);
  const accounts = db.accounts || [];
  const getBal = (code: string) => accounts.find((a) => a.code === code)?.balance || 0;

  const grossSales = getBal(ACCOUNT_CODES.SALES) + getBal(ACCOUNT_CODES.BEVERAGE_SALES);
  const staffFoodRecovery = getBal(ACCOUNT_CODES.STAFF_FOOD_RECOVERY);
  const otherIncome = getBal(ACCOUNT_CODES.OTHER_INCOME) + getBal(ACCOUNT_CODES.CANCELLATION_FEE);
  const discounts = getBal(ACCOUNT_CODES.DISCOUNTS) + getBal(ACCOUNT_CODES.SALES_RETURNS);
  const netSales = grossSales + staffFoodRecovery + otherIncome - discounts;
  const cogs = getBal(ACCOUNT_CODES.COGS);
  const grossProfit = netSales - cogs;
  const rentExpense = getBal(ACCOUNT_CODES.RENT_EXPENSE);
  const utilitiesExpense = getBal(ACCOUNT_CODES.UTILITIES_EXPENSE);
  const maintenanceInternetExpense = getBal(ACCOUNT_CODES.MAINTENANCE_INTERNET_EXPENSE);
  const marketingPackagingExpense = getBal(ACCOUNT_CODES.MARKETING_PACKAGING_EXPENSE);
  const otherOperatingExpenses = getBal(ACCOUNT_CODES.OP_EXPENSE);
  const operatingExpenses =
    otherOperatingExpenses +
    rentExpense +
    utilitiesExpense +
    maintenanceInternetExpense +
    marketingPackagingExpense;
  const staffSalariesExpense = getBal(ACCOUNT_CODES.STAFF_SALARIES_EXPENSE);
  const wastageExpense = getBal(ACCOUNT_CODES.WASTAGE);
  const operatingProfit = grossProfit - operatingExpenses - staffSalariesExpense;
  const netProfit = operatingProfit - wastageExpense;

  const cash = getBal(ACCOUNT_CODES.CASH) + getBal(ACCOUNT_CODES.CASH_COUNTER);
  const bank = getBal(ACCOUNT_CODES.BANK);
  const jazzcash = getBal(ACCOUNT_CODES.JAZZCASH);
  const easypaisa = getBal(ACCOUNT_CODES.EASYPAISA);
  const raast = getBal(ACCOUNT_CODES.RAAST);
  const accountsReceivable = getBal(ACCOUNT_CODES.AR);
  const staffAdvancesAsset = getBal(ACCOUNT_CODES.STAFF_ADVANCE);
  const staffFoodReceivable = getBal(ACCOUNT_CODES.STAFF_FOOD_RECEIVABLE);
  const inventoryAsset = getBal(ACCOUNT_CODES.INVENTORY);
  const fixedAssets = getBal(ACCOUNT_CODES.EQUIPMENT);
  const totalAssets =
    cash +
    bank +
    jazzcash +
    easypaisa +
    raast +
    accountsReceivable +
    staffAdvancesAsset +
    staffFoodReceivable +
    inventoryAsset +
    fixedAssets;

  const accountsPayable = getBal(ACCOUNT_CODES.AP);
  const salariesPayable = getBal(ACCOUNT_CODES.SALARIES_PAYABLE);
  const taxesPayable = getBal(ACCOUNT_CODES.TAXES_PAYABLE) + getBal(ACCOUNT_CODES.REFUND_PAYABLE);
  const shortTermLoans = getBal(ACCOUNT_CODES.SHORT_TERM_LOAN);
  const openingEquity = getBal(ACCOUNT_CODES.EQUITY);
  const retainedEarnings = getBal(ACCOUNT_CODES.RETAINED_EARNINGS);
  const ownerDrawings = getBal(ACCOUNT_CODES.OWNER_DRAWINGS);
  const totalEquity = openingEquity + retainedEarnings + netProfit - ownerDrawings;
  const totalLiabilitiesAndEquity =
    accountsPayable + salariesPayable + taxesPayable + shortTermLoans + totalEquity;

  // Cash flow from journal entries (excluding opening balance)
  const entries = (db.journalEntries || []).filter((j) => j.eventType !== 'OPENING_BALANCE');
  const liquidCodes = new Set<string>([
    ACCOUNT_CODES.CASH,
    ACCOUNT_CODES.CASH_COUNTER,
    ACCOUNT_CODES.BANK,
    ACCOUNT_CODES.JAZZCASH,
    ACCOUNT_CODES.EASYPAISA,
    ACCOUNT_CODES.RAAST,
  ]);
  let cashInflows = 0;
  let cashOutflows = 0;
  for (const je of entries) {
    for (const line of je.lines) {
      if (liquidCodes.has(line.accountCode)) {
        cashInflows += line.debit;
        cashOutflows += line.credit;
      }
    }
  }

  return {
    accounts,
    profitAndLoss: {
      grossSales,
      staffFoodRecovery,
      otherIncome,
      discounts,
      netSales,
      cogs,
      grossProfit,
      operatingExpenses,
      rentExpense,
      utilitiesExpense,
      maintenanceInternetExpense,
      marketingPackagingExpense,
      otherOperatingExpenses,
      staffSalariesExpense,
      wastageExpense,
      operatingProfit,
      netProfit,
    },
    balanceSheet: {
      assets: {
        cash,
        bank,
        jazzcash,
        easypaisa,
        raast,
        accountsReceivable,
        staffAdvancesAsset,
        staffFoodReceivable,
        inventoryAsset,
        fixedAssets,
        totalAssets,
      },
      liabilities: {
        accountsPayable,
        salariesPayable,
        taxesPayable,
        shortTermLoans,
      },
      equity: {
        openingEquity,
        retainedEarnings,
        ownerDrawings,
        currentNetProfit: netProfit,
        totalEquity,
      },
      totalLiabilitiesAndEquity,
      isBalanced: Math.abs(totalAssets - totalLiabilitiesAndEquity) <= 5,
    },
    cashFlow: {
      operatingInflows: cashInflows,
      operatingOutflows: cashOutflows,
      netCashFlow: cashInflows - cashOutflows,
      closingLiquidCash: cash + bank + jazzcash + easypaisa + raast,
    },
  };
}

export function computeLiveEODSummary(db: VelvetDatabase, targetDate?: string, actualCashInput?: number) {
  const businessDate = targetDate || new Date().toISOString().slice(0, 10);
  const isSameDay = (iso?: string | null) => Boolean(iso && iso.slice(0, 10) === businessDate);

  const allDayOrders = (db.orders || []).filter((o) => isSameDay(o.createdAt));
  const dayOrders = allDayOrders.filter((o) => o.status !== 'CANCELLED');
  const cancelledDayOrders = allDayOrders.filter((o) => o.status === 'CANCELLED');

  const dayCancelReqs = (db.cancellationRequests || []).filter((r) => isSameDay(r.requestedAt));
  const dayApprovedCancels = (db.cancellationRequests || []).filter(
    (r) => r.status === 'APPROVED' && isSameDay(r.reviewedAt || r.requestedAt)
  );
  const dayRejectedCancels = dayCancelReqs.filter((r) => r.status === 'REJECTED');
  const dayRefunds = (db.refundTransactions || []).filter((rf) => isSameDay(rf.createdAt));

  const cancelledOrderValue =
    cancelledDayOrders.reduce((s, o) => s + (o.cancelledAmount || o.total), 0) +
    dayOrders.reduce((s, o) => s + (o.cancelledAmount || 0), 0);
  const totalRefunds = dayRefunds.reduce((s, rf) => s + rf.amount, 0);
  const cashRefunds = dayRefunds
    .filter((rf) => rf.method === 'CASH')
    .reduce((s, rf) => s + rf.amount, 0);
  const cancellationCharges = dayApprovedCancels.reduce((s, r) => s + (r.cancellationCharge || 0), 0);

  const completedSales = dayOrders.reduce((s, o) => s + o.total, 0);
  const grossOrderValue = completedSales + cancelledOrderValue;
  const grossSales = dayOrders.reduce((s, o) => s + (o.subtotal || o.total), 0);
  const discounts = dayOrders.reduce((s, o) => s + (o.discount || 0), 0);
  const netSales = Math.max(0, completedSales - totalRefunds + cancellationCharges);

  let cashSales = 0;
  let jazzcash = 0;
  let easypaisa = 0;
  let raast = 0;
  let bank = 0;
  let creditSales = 0;

  for (const ord of dayOrders) {
    if (ord.paymentStatus === 'CREDIT' || ord.paymentMethod === 'CREDIT') {
      creditSales += ord.total;
    } else if (ord.paymentStatus === 'PAID') {
      if (ord.paymentMethod === 'CASH') cashSales += ord.total;
      else if (ord.paymentMethod === 'JAZZCASH') jazzcash += ord.total;
      else if (ord.paymentMethod === 'EASYPAISA') easypaisa += ord.total;
      else if (ord.paymentMethod === 'BANK_TRANSFER') {
        const ref = (ord.paymentReference || '').toUpperCase();
        if (ref.includes('RAAST')) raast += ord.total;
        else bank += ord.total;
      }
    }
  }
  const onlineSales = jazzcash + easypaisa + raast + bank;

  const dayExpenses = (db.expenses || []).filter((e) => isSameDay(e.createdAt));
  const totalExpenses = dayExpenses.reduce((s, e) => s + e.amount, 0);
  const cashExpenses = dayExpenses
    .filter((e) => !e.paymentAccount || e.paymentAccount === 'CASH')
    .reduce((s, e) => s + e.amount, 0);

  const dayPurchases = (db.purchases || []).filter((p) => isSameDay(p.createdAt));
  const purchases = dayPurchases.reduce((s, p) => s + p.totalAmount, 0);
  const cashPurchases = dayPurchases
    .filter((p) => p.paymentMode === 'CASH')
    .reduce((s, p) => s + p.paidAmount, 0);

  const daySupPays = (db.supplierPayments || []).filter((sp) => isSameDay(sp.createdAt));
  const supplierPayments = daySupPays.reduce((s, sp) => s + sp.amount, 0);
  const cashSupPays = daySupPays
    .filter((sp) => sp.method === 'CASH')
    .reduce((s, sp) => s + sp.amount, 0);

  const dayWastage = (db.wastageRecords || []).filter((w) => isSameDay(w.createdAt));
  const stockWastage = dayWastage.reduce((s, w) => s + w.totalLoss, 0);

  // COGS from orders (fallback to recipe cost calculation if order.cogs missing)
  const cogs = dayOrders.reduce((s, o) => {
    if (typeof o.cogs === 'number' && o.cogs > 0) return s + o.cogs;
    return (
      s +
      o.items
        .filter((item) => item.itemStatus !== 'CANCELLED')
        .reduce((isum, item) => {
          const rec = (db.recipes || []).find((r) => r.menuItemId === item.menuItemId);
          const mi = (db.menuItems || []).find((m) => m.id === item.menuItemId);
          return isum + computeRecipeCost(rec, db.rawMaterials || [], mi).totalCost * item.quantity;
        }, 0)
    );
  }, 0);

  const grossProfit = netSales - cogs;
  const netProfit = grossProfit - totalExpenses - stockWastage;

  // Cash AR collections today
  const cashCreditCollected = (db.journalEntries || [])
    .filter((je) => je.eventType === 'CREDIT_COLLECTION' && isSameDay(je.createdAt))
    .reduce(
      (s, je) =>
        s +
        je.lines
          .filter((l) => l.accountCode === ACCOUNT_CODES.CASH)
          .reduce((ls, l) => ls + l.debit, 0),
      0
    );

  const openingCash = db.openingCashFloat ?? 25000;
  const expectedCashInHand =
    openingCash + cashSales + cashCreditCollected - cashExpenses - cashPurchases - cashSupPays - cashRefunds;
  const actualCashCounted =
    typeof actualCashInput === 'number' ? actualCashInput : expectedCashInHand;
  const cashDifference = actualCashCounted - expectedCashInHand;

  return {
    businessDate,
    openingCash,
    grossSales,
    discounts,
    netSales,
    cashSales,
    onlineSales,
    onlineBreakdown: { jazzcash, easypaisa, raast, bank },
    creditSales,
    totalExpenses,
    purchases,
    supplierPayments,
    stockWastage,
    cogs,
    grossProfit,
    netProfit,
    expectedCashInHand,
    actualCashCounted,
    cashDifference,
    ordersCount: dayOrders.length,
    cancellationSummary: {
      totalOrdersReceived: allDayOrders.length,
      acceptedOrders: allDayOrders.filter((o) => o.status !== 'PENDING' && o.status !== 'CANCELLED').length,
      completedOrders: dayOrders.filter((o) => o.status === 'COMPLETED').length,
      pendingOrders: dayOrders.filter((o) => o.status === 'PENDING' || o.status === 'PREPARING' || o.status === 'READY').length,
      cancelledOrders: cancelledDayOrders.length,
      cancelledBeforePrep: dayApprovedCancels.filter(
        (r) => r.scope === 'FULL_ORDER' && r.kitchenPrepStatus === 'NOT_STARTED'
      ).length,
      cancelledAfterPrep: dayApprovedCancels.filter(
        (r) => r.scope === 'FULL_ORDER' && r.kitchenPrepStatus === 'ALREADY_STARTED'
      ).length,
      partiallyCancelledOrders: dayOrders.filter((o) =>
        o.items.some((i) => i.itemStatus === 'CANCELLED')
      ).length,
      cancellationRequests: dayCancelReqs.length,
      rejectedCancellationRequests: dayRejectedCancels.length,
      grossOrderValue,
      completedSales,
      cancelledOrderValue,
      totalRefunds,
      cashRefunds,
      cancellationCharges,
      wastageCostDueToCancellation: dayWastage
        .filter((w) => (w.notes || '').toLowerCase().includes('cancelled'))
        .reduce((s, w) => s + w.totalLoss, 0),
      netSalesAfterReturns: netSales,
    },
  };
}
