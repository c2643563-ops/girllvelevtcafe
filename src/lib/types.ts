export type StaffRole = 'OWNER' | 'ACCOUNTANT' | 'CASHIER' | 'KITCHEN' | 'WAITER';

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: StaffRole;
  hasFinancialAccess?: boolean;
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
export type OrderItemStatus = 'PENDING' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
export type PaymentStatus = 'UNPAID' | 'PENDING_VERIFICATION' | 'PARTIAL' | 'PAID' | 'CREDIT' | 'REFUNDED';
export type PaymentMethod = 'CASH' | 'EASYPAISA' | 'JAZZCASH' | 'BANK_TRANSFER' | 'CREDIT';
export type OrderType = 'DINE_IN' | 'TAKEAWAY';

export type CancellationReasonCode =
  | 'ORDERED_BY_MISTAKE'
  | 'CHANGED_MY_MIND'
  | 'ORDERED_WRONG_ITEMS'
  | 'LONG_WAITING_TIME'
  | 'DUPLICATE_ORDER'
  | 'OTHER';

export type KitchenPrepVerification = 'UNKNOWN' | 'NOT_STARTED' | 'ALREADY_STARTED';
export type CancellationWorkflowStatus =
  | 'NONE'
  | 'CANCELLATION_REQUESTED'
  | 'APPROVED'
  | 'REJECTED';

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  fromStatus: string;
  toStatus: string;
  actor: string;
  note?: string;
  createdAt: string;
}

export interface OrderCancellationRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  tableNumber: number;
  scope: 'FULL_ORDER' | 'ITEM_LEVEL';
  targetItemId?: string;
  targetItemName?: string;
  targetQuantity?: number;
  reasonCode: CancellationReasonCode;
  reasonLabel: string;
  reasonDetails?: string;
  requestedBy: string;
  requestedByType: 'CUSTOMER' | 'STAFF';
  requestedAt: string;
  orderStatusAtRequest: OrderStatus;
  kitchenPrepStatus: KitchenPrepVerification;
  kitchenConfirmedBy?: string;
  kitchenConfirmedAt?: string;
  kitchenNotes?: string;
  itemsPreparedNames: string[];
  itemsNotPreparedNames: string[];
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  reviewedRole?: StaffRole;
  reviewedAt?: string;
  rejectionReason?: string;
  originalOrderAmount: number;
  cancelledAmount: number;
  paidBeforeCancel: number;
  refundAmount: number;
  cancellationCharge: number;
  refundMethod?: FinanceAccountType | PaymentMethod;
  refundReference?: string;
  inventoryAction: 'RELEASED_TO_STOCK' | 'CONSUMED_NO_RESTORE' | 'RECORDED_AS_WASTAGE' | 'NONE';
  wastageLossAmount: number;
  accountingEntryId?: string;
  refundEntryId?: string;
}

export interface RefundTransaction {
  id: string;
  cancellationRequestId: string;
  orderId: string;
  orderNumber: string;
  tableNumber: number;
  amount: number;
  cancellationCharge: number;
  method: FinanceAccountType | PaymentMethod;
  referenceId: string;
  processedBy: string;
  notes?: string;
  createdAt: string;
}

export interface OrderItem {
  id: string;
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string;
  packagingType?: PackagingType;
  ticketId?: string;
  batchNumber?: number;
  itemStatus?: OrderItemStatus;
  addedAt?: string;
}

export interface KitchenTicketBatch {
  id: string;
  ticketNumber: number;
  isAdditional: boolean;
  status: OrderStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderModificationRecord {
  id: string;
  ticketNumber: number;
  itemsCount: number;
  addedAmount: number;
  notes?: string;
  clientRequestId?: string;
  createdAt: string;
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
  paidAmount?: number;
  remainingBalance?: number;
  cogs?: number;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  paymentReference: string | null;
  notes?: string;
  paidAt: string | null;
  isSettledClosed?: boolean;
  kitchenTickets?: KitchenTicketBatch[];
  modificationHistory?: OrderModificationRecord[];
  cancellationStatus?: CancellationWorkflowStatus;
  activeCancellationRequestId?: string;
  cancelledAmount?: number;
  refundedAmount?: number;
  cancellationCharge?: number;
  statusHistory?: OrderStatusHistoryEntry[];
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
  paidTo?: string;
  referenceNumber?: string;
  approvalStatus?: 'APPROVED' | 'PENDING';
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

export type AccountCategory =
  | 'ASSET'
  | 'LIABILITY'
  | 'EQUITY'
  | 'CONTRA_EQUITY'
  | 'INCOME'
  | 'CONTRA_INCOME'
  | 'EXPENSE';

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
  | 'STAFF_ADVANCE'
  | 'STAFF_FOOD_EXPENSE'
  | 'STAFF_SALARY_PAYMENT'
  | 'OWNER_CAPITAL'
  | 'OWNER_DRAWING'
  | 'FIXED_ASSET_PURCHASE'
  | 'REVERSAL_ADJUSTMENT'
  | 'ORDER_CANCELLATION_REVERSAL'
  | 'ORDER_REFUND'
  | 'CANCELLATION_FEE_INCOME'
  | 'TAX_ADJUSTMENT'
  | 'OPENING_BALANCE';

// ============================================================================
// STAFF PROFILE, INDIVIDUAL LEDGER & MONTHLY PAYROLL TYPES
// ============================================================================

export type EmploymentStatus = 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';

export interface StaffEmployeeProfile {
  id: string;
  staffCode: string; // Unique Staff ID e.g. EMP-101
  fullName: string;
  jobTitle: string;
  department: string;
  phone: string;
  email?: string;
  cnic?: string;
  employmentStatus: EmploymentStatus;
  active: boolean;
  basicMonthlySalary: number;
  joinDate: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type StaffLedgerTxType =
  | 'PERSONAL_FOOD'
  | 'SALARY_ADVANCE'
  | 'OTHER_DEDUCTION'
  | 'BONUS'
  | 'ADJUSTMENT';

export interface StaffLedgerTransaction {
  id: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  type: StaffLedgerTxType;
  amount: number; // Positive PKR (for ADJUSTMENT, negative allowed or signedAmount)
  isNegativeAdjustment?: boolean;
  paymentMethod?: FinanceAccountType;
  description: string;
  reason?: string;
  recordedBy: string;
  createdAt: string;
}

export type SalaryPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

export interface MonthlyPayrollRecord {
  id: string;
  monthKey: string; // YYYY-MM
  staffId: string;
  staffCode: string;
  staffName: string;
  basicSalary: number;
  bonuses: number;
  adjustments: number;
  salaryAdvances: number;
  personalFoodExpenses: number;
  otherDeductions: number;
  netSalaryPayable: number;
  paidAmount: number;
  remainingPayable: number;
  status: SalaryPaymentStatus;
  expenseRecognized: boolean;
  paymentDate?: string;
  paymentMethod?: FinanceAccountType;
  notes?: string;
  paidBy?: string;
  updatedAt: string;
}

export interface PayrollAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  targetStaffId?: string;
  targetStaffName?: string;
  details: string;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  voucherNumber?: string;
  eventType: JournalEventType;
  description: string;
  referenceId?: string;
  paymentMethod?: string;
  createdBy?: string;
  status?: 'POSTED' | 'REVERSED';
  reversedEntryId?: string;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  createdAt: string;
}

export interface BankReconciliationRecord {
  id: string;
  accountCode: string;
  accountName: string;
  statementDate: string;
  systemBalance: number;
  statementBalance: number;
  difference: number;
  status: 'MATCHED' | 'DISCREPANCY';
  notes?: string;
  reconciledBy: string;
  createdAt: string;
}

export interface FinancialAuditLog {
  id: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  entityType: string;
  entityId: string;
  previousValue?: string;
  updatedValue?: string;
  reason?: string;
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
  status?: 'CLOSED' | 'REOPENED';
  reopenedBy?: string;
  reopenedAt?: string;
  reopenReason?: string;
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
  // Staff Management, Individual Ledger & Payroll
  staffProfiles: StaffEmployeeProfile[];
  staffLedgerTransactions: StaffLedgerTransaction[];
  monthlyPayrolls: MonthlyPayrollRecord[];
  payrollAuditLogs: PayrollAuditLog[];
  // Complete Finance & Reconciliation Extensions
  customExpenseCategories?: string[];
  bankReconciliations?: BankReconciliationRecord[];
  financialAuditLogs?: FinancialAuditLog[];
  // Smart Order Cancellation & Refund Extensions
  cancellationRequests?: OrderCancellationRequest[];
  refundTransactions?: RefundTransaction[];
}
