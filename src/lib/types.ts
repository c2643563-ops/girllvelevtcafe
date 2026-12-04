export type StaffRole = 'OWNER' | 'CASHIER' | 'KITCHEN' | 'WAITER';

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: StaffRole;
  active: boolean;
  createdAt: string;
}

export type TableStatus = 'AVAILABLE' | 'OCCUPIED' | 'BILL_PENDING' | 'PAID';

export interface CafeTable {
  tableNumber: number;
  label: string;
  capacity: number;
  status: TableStatus;
  activeOrderId: string | null;
  lastPaymentMethod: PaymentMethod | null;
  lastPaidAt: string | null;
  updatedAt: string;
}

export type PackagingType = 'burger' | 'fries' | 'drink' | 'none';

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  tag?: string;
  prepMinutes: number;
  isAvailable: boolean;
  packagingType: PackagingType;
  imageUrl?: string;
  accentColor?: string;
}

export type OrderStatus = 'PENDING' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';
export type PaymentStatus = 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID' | 'CREDIT';
export type PaymentMethod = 'CASH' | 'EASYPAISA' | 'JAZZCASH' | 'BANK_TRANSFER' | 'CREDIT';
export type OrderType = 'DINE_IN' | 'TAKEAWAY';

export interface OrderItem {
  id: string;
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string;
  packagingType?: PackagingType;
}

export interface Order {
  id: string;
  orderNumber: string;
  tableNumber: number;
  customerName: string;
  customerPhone?: string;
  orderType: OrderType;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  discount?: number;
  tax: number;
  total: number;
  cogs?: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  notes?: string;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  tableNumber: number;
  method: PaymentMethod;
  amount: number;
  referenceId: string;
  accountOrPhone?: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  gatewayMode: 'SANDBOX' | 'PRODUCTION';
  createdAt: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  unitCost?: number;
  minThreshold: number;
  updatedAt: string;
}

export type FinanceAccountType = 'CASH' | 'BANK' | 'JAZZCASH' | 'EASYPAISA' | 'RAAST';

export interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number;
  paymentAccount?: FinanceAccountType;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

// ============================================================================
// SUPPLY CHAIN, RECIPE COSTING, ACCOUNTING & EOD TYPES
// ============================================================================

export type StockLocation = 'CENTRAL_KITCHEN' | 'MAIN_KITCHEN' | 'OUTLET';

export interface RawMaterialItem {
  id: string;
  name: string;
  category: string;
  unit: string; // kg, g, L, ml, pcs
  unitCost: number; // PKR per unit
  centralKitchenQty: number;
  mainKitchenQty: number;
  outletQty: number;
  minThreshold: number;
  supplierId?: string;
  updatedAt: string;
}

export interface RecipeIngredientLine {
  materialId: string;
  quantity: number; // in material's unit
}

export interface DishRecipe {
  menuItemId: string;
  ingredients: RecipeIngredientLine[];
  extraOverheadCost: number; // spices/oil/packaging buffer per serving
  updatedAt: string;
}

export interface SupplierRecord {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  category: string;
  creditLimit: number;
  balanceOwed: number; // Accounts Payable (Udhaar)
  totalPurchased: number;
  totalPaid: number;
  createdAt: string;
}

export interface PurchaseOrderLine {
  materialId: string;
  materialName: string;
  quantity: number;
  unit: string;
  unitCost: number;
  lineTotal: number;
}

export type PurchasePaymentMode = FinanceAccountType | 'CREDIT';

export interface PurchaseOrderRecord {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  invoiceNumber: string;
  targetLocation: StockLocation;
  items: PurchaseOrderLine[];
  totalAmount: number;
  paymentMode: PurchasePaymentMode;
  paidAmount: number;
  status: 'RECEIVED' | 'PENDING';
  notes?: string;
  createdAt: string;
}

export interface SupplierPaymentRecord {
  id: string;
  supplierId: string;
  supplierName: string;
  amount: number;
  method: FinanceAccountType;
  reference: string;
  notes?: string;
  createdAt: string;
}

export interface StockTransferRecord {
  id: string;
  materialId: string;
  materialName: string;
  quantity: number;
  unit: string;
  fromLocation: StockLocation;
  toLocation: StockLocation;
  costValue: number;
  notes?: string;
  createdAt: string;
}

export interface StockWastageRecord {
  id: string;
  source: 'RAW_MATERIAL' | 'PACKAGING';
  itemId: string;
  itemName: string;
  location: StockLocation;
  quantity: number;
  unit: string;
  unitCost: number;
  totalLoss: number;
  reason: 'EXPIRED' | 'DAMAGED' | 'SPOILED' | 'SPILLAGE';
  notes?: string;
  createdAt: string;
}

export interface CustomerCreditRecord {
  id: string;
  customerName: string;
  phone?: string;
  orderId?: string;
  orderNumber?: string;
  originalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  status: 'OPEN' | 'PARTIAL' | 'SETTLED';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type AccountCategory = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'CONTRA_INCOME' | 'EXPENSE';

export interface LedgerAccount {
  code: string;
  name: string;
  category: AccountCategory;
  balance: number;
}

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

export type JournalEventType =
  | 'ORDER_SALE'
  | 'COGS_DEDUCTION'
  | 'PAYMENT_COLLECTED'
  | 'CREDIT_SALE'
  | 'CREDIT_COLLECTION'
  | 'STOCK_PURCHASE'
  | 'SUPPLIER_PAYMENT'
  | 'EXPENSE_ENTRY'
  | 'STOCK_WASTAGE'
  | 'OPENING_BALANCE';

export interface JournalEntry {
  id: string;
  entryNumber: string;
  eventType: JournalEventType;
  description: string;
  referenceId?: string;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  createdAt: string;
}

export interface EODReportRecord {
  id: string;
  businessDate: string; // YYYY-MM-DD
  openingCash: number;
  grossSales: number;
  discounts: number;
  netSales: number;
  cashSales: number;
  onlineSales: number;
  onlineBreakdown: {
    jazzcash: number;
    easypaisa: number;
    raast: number;
    bank: number;
  };
  creditSales: number;
  totalExpenses: number;
  purchases: number;
  supplierPayments: number;
  stockWastage: number;
  cogs: number;
  grossProfit: number;
  netProfit: number;
  expectedCashInHand: number;
  actualCashCounted: number;
  cashDifference: number;
  ordersCount: number;
  closedBy: string;
  notes?: string;
  closedAt: string;
}

export interface VelvetDatabase {
  staffUsers: StaffUser[];
  tables: CafeTable[];
  menuItems: MenuItem[];
  orders: Order[];
  payments: PaymentRecord[];
  inventory: InventoryItem[];
  expenses: ExpenseRecord[];
  // ERP Extensions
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
}
