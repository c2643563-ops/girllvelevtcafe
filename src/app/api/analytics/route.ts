import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated } from '@/lib/db';
import { buildFinancialStatements } from '@/lib/erp';
import { isSupabaseConfigured } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await ensureSupabaseHydrated();

  const validOrders = db.orders.filter((o) => o.status !== 'CANCELLED');
  const paidOrders = validOrders.filter((o) => o.paymentStatus === 'PAID');
  const totalRevenue = paidOrders.reduce((sum, o) => sum + o.total, 0);
  const pendingAmount = validOrders
    .filter((o) => o.paymentStatus !== 'PAID')
    .reduce((sum, o) => sum + o.total, 0);

  const totalExpenses = db.expenses.reduce((sum, e) => sum + e.amount, 0);
  const statements = buildFinancialStatements(db);

  const paymentBreakdown = {
    CASH: 0,
    EASYPAISA: 0,
    JAZZCASH: 0,
    BANK_TRANSFER: 0,
    CREDIT: 0,
  };

  for (const ord of validOrders) {
    if (ord.paymentStatus === 'PAID' && ord.paymentMethod && ord.paymentMethod in paymentBreakdown) {
      paymentBreakdown[ord.paymentMethod] += ord.total;
    } else if (ord.paymentStatus === 'CREDIT') {
      paymentBreakdown.CREDIT += ord.total;
    }
  }

  const itemSalesMap = new Map<string, { name: string; count: number; revenue: number }>();
  for (const ord of validOrders) {
    for (const item of ord.items) {
      if (item.itemStatus === 'CANCELLED') continue;
      const existing = itemSalesMap.get(item.name) || { name: item.name, count: 0, revenue: 0 };
      existing.count += item.quantity;
      existing.revenue += item.price * item.quantity;
      itemSalesMap.set(item.name, existing);
    }
  }

  const topDishes = Array.from(itemSalesMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const lowStockItems = db.inventory.filter((i) => i.quantity <= i.minThreshold);
  const lowMaterialsCount = db.rawMaterials.filter(
    (m) => m.centralKitchenQty + m.mainKitchenQty + m.outletQty <= m.minThreshold
  ).length;
  const occupiedTables = db.tables.filter((t) => t.status !== 'AVAILABLE').length;

  return NextResponse.json({
    totalRevenue,
    pendingAmount,
    totalOrders: validOrders.length,
    paidOrdersCount: paidOrders.length,
    occupiedTables,
    totalTables: db.tables.length,
    totalExpenses,
    cogs: statements.profitAndLoss.cogs,
    grossProfit: statements.profitAndLoss.grossProfit,
    netProfit: statements.profitAndLoss.netProfit,
    accountsReceivable: statements.balanceSheet.assets.accountsReceivable,
    accountsPayable: statements.balanceSheet.liabilities.accountsPayable,
    wastageTotal: statements.profitAndLoss.wastageExpense,
    paymentBreakdown,
    topDishes,
    lowStockItems,
    lowMaterialsCount,
    supabaseEnabled: isSupabaseConfigured(),
    recentPayments: db.payments.slice(0, 8),
  });
}
