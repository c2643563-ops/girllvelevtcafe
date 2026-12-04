'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Calculator,
  ChefHat,
  Flame,
  Plus,
  ShoppingBag,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { formatPKR } from '@/lib/format';
import type {
  DishRecipe,
  FinanceAccountType,
  InventoryItem,
  MenuItem,
  PurchaseOrderRecord,
  PurchasePaymentMode,
  RawMaterialItem,
  StockLocation,
  StockTransferRecord,
  StockWastageRecord,
  SupplierPaymentRecord,
  SupplierRecord,
} from '@/lib/types';

interface RecipeCostItem {
  menuItem: MenuItem;
  recipe: DishRecipe;
  costing: {
    ingredientsCost: number;
    packagingCost: number;
    totalCost: number;
    marginAmount: number;
    marginPercent: number;
  };
}

type TabKey = 'recipes' | 'transfers' | 'suppliers' | 'wastage';

export default function SupplyChainPage() {
  const [tab, setTab] = useState<TabKey>('recipes');
  const [recipesData, setRecipesData] = useState<RecipeCostItem[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterialItem[]>([]);
  const [packagingItems, setPackagingItems] = useState<InventoryItem[]>([]);
  const [lowMaterials, setLowMaterials] = useState<RawMaterialItem[]>([]);
  const [transfers, setTransfers] = useState<StockTransferRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseOrderRecord[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPaymentRecord[]>([]);
  const [wastageRecords, setWastageRecords] = useState<StockWastageRecord[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  // Recipe Editor Modal state
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [editIngredients, setEditIngredients] = useState<{ materialId: string; quantity: string }[]>([]);
  const [editOverhead, setEditOverhead] = useState('60');

  // Add Material Form
  const [matName, setMatName] = useState('');
  const [matUnit, setMatUnit] = useState('kg');
  const [matCost, setMatCost] = useState('500');
  const [matCentralQty, setMatCentralQty] = useState('10');
  const [matThreshold, setMatThreshold] = useState('4');

  // Transfer Form
  const [trMatId, setTrMatId] = useState('');
  const [trFrom, setTrFrom] = useState<StockLocation>('CENTRAL_KITCHEN');
  const [trTo, setTrTo] = useState<StockLocation>('MAIN_KITCHEN');
  const [trQty, setTrQty] = useState('5');
  const [trNotes, setTrNotes] = useState('');

  // Supplier Form
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supCat, setSupCat] = useState('Ingredients');

  // Purchase Order Form
  const [poSupId, setPoSupId] = useState('');
  const [poMatId, setPoMatId] = useState('');
  const [poQty, setPoQty] = useState('10');
  const [poUnitCost, setPoUnitCost] = useState('');
  const [poLoc, setPoLoc] = useState<StockLocation>('CENTRAL_KITCHEN');
  const [poPayMode, setPoPayMode] = useState<PurchasePaymentMode>('CREDIT');
  const [poInvoice, setPoInvoice] = useState('');

  // Supplier Payment Form
  const [paySupId, setPaySupId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<FinanceAccountType>('CASH');

  // Wastage Form
  const [wSource, setWSource] = useState<'RAW_MATERIAL' | 'PACKAGING'>('RAW_MATERIAL');
  const [wItemId, setWItemId] = useState('');
  const [wLoc, setWLoc] = useState<StockLocation>('MAIN_KITCHEN');
  const [wQty, setWQty] = useState('1');
  const [wReason, setWReason] = useState<StockWastageRecord['reason']>('EXPIRED');
  const [wNotes, setWNotes] = useState('');

  const flash = (text: string) => {
    setMsg(text);
    setTimeout(() => setMsg(null), 4000);
  };

  const loadAll = useCallback(async () => {
    const [rRes, tRes, sRes, wRes, iRes] = await Promise.all([
      fetch('/api/erp/recipes'),
      fetch('/api/erp/transfers'),
      fetch('/api/erp/suppliers'),
      fetch('/api/erp/wastage'),
      fetch('/api/inventory'),
    ]);
    const rData = await rRes.json();
    const tData = await tRes.json();
    const sData = await sRes.json();
    const wData = await wRes.json();
    const iData = await iRes.json();

    const mats: RawMaterialItem[] = rData.rawMaterials || [];
    const sups: SupplierRecord[] = sData.suppliers || [];
    const packs: InventoryItem[] = iData.items || [];

    setRecipesData(rData.recipesWithCosting || []);
    setRawMaterials(mats);
    setLowMaterials(rData.lowMaterials || []);
    setTransfers(tData.transfers || []);
    setSuppliers(sups);
    setPurchases(sData.purchases || []);
    setSupplierPayments(sData.supplierPayments || []);
    setWastageRecords(wData.wastageRecords || []);
    setPackagingItems(packs);

    if (!trMatId && mats[0]) setTrMatId(mats[0].id);
    if (!poMatId && mats[0]) {
      setPoMatId(mats[0].id);
      setPoUnitCost(String(mats[0].unitCost));
    }
    if (!poSupId && sups[0]) setPoSupId(sups[0].id);
    if (!paySupId && sups[0]) setPaySupId(sups[0].id);
    if (!wItemId && mats[0]) setWItemId(mats[0].id);
  }, [paySupId, poMatId, poSupId, trMatId, wItemId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openRecipeEditor = (item: RecipeCostItem) => {
    setEditingMenuId(item.menuItem.id);
    setEditIngredients(
      item.recipe.ingredients.map((l) => ({ materialId: l.materialId, quantity: String(l.quantity) }))
    );
    setEditOverhead(String(item.recipe.extraOverheadCost || 0));
  };

  const saveRecipe = async () => {
    if (!editingMenuId) return;
    const res = await fetch('/api/erp/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'SAVE_RECIPE',
        menuItemId: editingMenuId,
        ingredients: editIngredients
          .filter((i) => i.materialId && Number(i.quantity) > 0)
          .map((i) => ({ materialId: i.materialId, quantity: Number(i.quantity) })),
        extraOverheadCost: Number(editOverhead || 0),
      }),
    });
    if (res.ok) {
      setEditingMenuId(null);
      flash('Recipe & Food Costing updated!');
      await loadAll();
    }
  };

  const handleAddMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matName.trim()) return;
    const res = await fetch('/api/erp/recipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ADD_MATERIAL',
        name: matName.trim(),
        unit: matUnit,
        unitCost: Number(matCost || 0),
        centralKitchenQty: Number(matCentralQty || 0),
        minThreshold: Number(matThreshold || 5),
      }),
    });
    if (res.ok) {
      setMatName('');
      flash('Raw ingredient added to Central Kitchen!');
      await loadAll();
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/erp/transfers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        materialId: trMatId,
        fromLocation: trFrom,
        toLocation: trTo,
        quantity: Number(trQty || 0),
        notes: trNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash(`Error: ${data.error}`);
      return;
    }
    setTrNotes('');
    flash(`Stock transferred: ${data.transfer.quantity} ${data.transfer.unit} ${data.transfer.materialName}`);
    await loadAll();
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    const res = await fetch('/api/erp/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'ADD_SUPPLIER',
        name: supName.trim(),
        contactPerson: supContact,
        phone: supPhone,
        category: supCat,
      }),
    });
    if (res.ok) {
      setSupName('');
      setSupContact('');
      setSupPhone('');
      flash('New supplier saved!');
      await loadAll();
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/erp/purchases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplierId: poSupId,
        targetLocation: poLoc,
        paymentMode: poPayMode,
        invoiceNumber: poInvoice,
        items: [
          {
            materialId: poMatId,
            quantity: Number(poQty || 0),
            unitCost: Number(poUnitCost || 0),
          },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash(`Error: ${data.error}`);
      return;
    }
    setPoInvoice('');
    flash(
      `Purchase ${data.purchase.poNumber} received (${formatPKR(data.purchase.totalAmount)}) — Double-Entry Ledger updated!`
    );
    await loadAll();
  };

  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/erp/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'PAY_SUPPLIER',
        supplierId: paySupId,
        amount: Number(payAmount || 0),
        method: payMethod,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash(`Error: ${data.error}`);
      return;
    }
    setPayAmount('');
    flash(`Paid ${formatPKR(data.supplierPayment.amount)} to ${data.supplierPayment.supplierName}!`);
    await loadAll();
  };

  const handleWastage = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/erp/wastage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: wSource,
        itemId: wItemId,
        location: wLoc,
        quantity: Number(wQty || 0),
        reason: wReason,
        notes: wNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flash(`Error: ${data.error}`);
      return;
    }
    setWNotes('');
    flash(`Wastage logged (${formatPKR(data.wastage.totalLoss)} loss) & recorded in Accounting Ledger!`);
    await loadAll();
  };

  const totalPayables = suppliers.reduce((s, sup) => s + sup.balanceOwed, 0);
  const totalWastageLoss = wastageRecords.reduce((s, w) => s + w.totalLoss, 0);

  return (
    <StaffShell
      title="Supply Chain, Recipes & Costing"
      subtitle="Recipe BOM & food costing, Central Kitchen transfers, supplier credit (Udhaar), purchases & wastage"
      allowedRoles={['OWNER', 'CASHIER', 'KITCHEN']}
    >
      {msg && (
        <div className="mb-4 rounded-2xl border border-[#C9A227]/60 bg-[#3B2314] px-4 py-3 text-sm font-semibold text-[#E8D28A] shadow-lg">
          {msg}
        </div>
      )}

      {lowMaterials.length > 0 && (
        <div className="mb-5 rounded-2xl border border-red-300 bg-red-50 p-4 text-red-950 dark:border-red-700/60 dark:bg-red-950/50 dark:text-red-200">
          <div className="flex items-center gap-2 text-sm font-bold">
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400" />
            Low Raw Material Alert ({lowMaterials.length} ingredients below threshold)
          </div>
          <p className="mt-1 text-xs">
            {lowMaterials
              .map((m) => `${m.name}: ${(m.centralKitchenQty + m.mainKitchenQty + m.outletQty).toFixed(1)} ${m.unit}`)
              .join(' • ')}
          </p>
        </div>
      )}

      {/* Top KPI Strip */}
      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
          <p className="text-xs font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Recipes Costed</p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
            {recipesData.length} Dishes
          </p>
        </div>
        <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
          <p className="text-xs font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Supplier Payables (Udhaar)</p>
          <p className="mt-1 font-serif text-2xl font-bold text-rose-700 dark:text-rose-400">
            {formatPKR(totalPayables)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
          <p className="text-xs font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Purchase Invoices</p>
          <p className="mt-1 font-serif text-2xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
            {purchases.length} POs
          </p>
        </div>
        <div className="rounded-2xl border border-[#E3D7C5] bg-[#FFFDF9] p-4 dark:border-[#C9A227]/25 dark:bg-[#24160E]">
          <p className="text-xs font-semibold text-[#6E5648] dark:text-[#CFC0B5]">Stock Wastage Loss</p>
          <p className="mt-1 font-serif text-2xl font-bold text-amber-700 dark:text-amber-400">
            {formatPKR(totalWastageLoss)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2">
        {[
          { key: 'recipes', label: 'Recipes & Food Costing', icon: Calculator },
          { key: 'transfers', label: 'Central Kitchen & Stock Transfers', icon: ArrowRightLeft },
          { key: 'suppliers', label: 'Suppliers, Credit & Purchases', icon: Truck },
          { key: 'wastage', label: 'Stock Wastage & Spoilage', icon: Flame },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key as TabKey)}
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

      {/* TAB 1: RECIPES & FOOD COSTING */}
      {tab === 'recipes' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-4 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              <ChefHat className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
              Menu Item Recipe Costing &amp; Profit Margin
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6DAC8] text-[#6E5648] dark:border-[#C9A227]/20 dark:text-[#CFC0B5]">
                    <th className="py-2.5 pr-3">Dish</th>
                    <th className="py-2.5 pr-3">Ingredients</th>
                    <th className="py-2.5 pr-3">Food Cost</th>
                    <th className="py-2.5 pr-3">Menu Price</th>
                    <th className="py-2.5 pr-3">Gross Margin</th>
                    <th className="py-2.5 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE3D8] dark:divide-[#C9A227]/15">
                  {recipesData.map((row) => (
                    <tr key={row.menuItem.id} className="hover:bg-[#FAF6F0]/60 dark:hover:bg-white/5">
                      <td className="py-3 pr-3">
                        <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{row.menuItem.name}</p>
                        <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">{row.menuItem.category}</p>
                      </td>
                      <td className="py-3 pr-3 text-[#5C4538] dark:text-[#D7C8BD]">
                        {row.recipe.ingredients.length === 0 ? (
                          <span className="italic opacity-70">Overhead only</span>
                        ) : (
                          row.recipe.ingredients
                            .map((ing) => {
                              const m = rawMaterials.find((x) => x.id === ing.materialId);
                              return m ? `${ing.quantity} ${m.unit} ${m.name}` : '';
                            })
                            .filter(Boolean)
                            .join(', ')
                        )}
                      </td>
                      <td className="py-3 pr-3 font-bold text-rose-700 dark:text-rose-400">
                        {formatPKR(row.costing.totalCost)}
                      </td>
                      <td className="py-3 pr-3 font-bold text-[#3B2314] dark:text-[#E8D28A]">
                        {formatPKR(row.menuItem.price)}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {formatPKR(row.costing.marginAmount)} ({row.costing.marginPercent}%)
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => openRecipeEditor(row)}
                          className="rounded-lg border border-[#C9A227]/50 bg-[#FAF6F0] px-3 py-1 font-bold text-[#3B2314] hover:bg-[#5C3620] hover:text-white dark:bg-[#2B1B12] dark:text-[#E8D28A] transition"
                        >
                          Edit Recipe
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {editingMenuId && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
              <div className="w-full max-w-lg rounded-3xl border border-[#C9A227]/40 bg-[#FFFDF9] p-6 shadow-2xl dark:bg-[#24160E]">
                <h3 className="font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                  Edit Recipe Ingredients
                </h3>
                <p className="text-xs text-[#6E5648] dark:text-[#CFC0B5] mb-4">
                  {recipesData.find((r) => r.menuItem.id === editingMenuId)?.menuItem.name}
                </p>
                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {editIngredients.map((line, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <select
                        value={line.materialId}
                        onChange={(e) => {
                          const next = [...editIngredients];
                          next[idx].materialId = e.target.value;
                          setEditIngredients(next);
                        }}
                        className="flex-1 rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-xs font-semibold text-[#24140B] dark:border-[#C9A227]/30 dark:bg-[#2B1B12] dark:text-[#FAF6F0]"
                      >
                        {rawMaterials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({formatPKR(m.unitCost)}/{m.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        value={line.quantity}
                        onChange={(e) => {
                          const next = [...editIngredients];
                          next[idx].quantity = e.target.value;
                          setEditIngredients(next);
                        }}
                        className="w-24 rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-xs font-bold"
                        placeholder="Qty"
                      />
                      <button
                        onClick={() => setEditIngredients(editIngredients.filter((_, i) => i !== idx))}
                        className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setEditIngredients([
                      ...editIngredients,
                      { materialId: rawMaterials[0]?.id || '', quantity: '0.1' },
                    ])
                  }
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#5C3620] dark:text-[#E8D28A]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Ingredient Line
                </button>
                <div className="mt-4">
                  <label className="block text-xs font-semibold text-[#6E5648] dark:text-[#CFC0B5] mb-1">
                    Spices / Oil / Prep Overhead (PKR per dish)
                  </label>
                  <input
                    type="number"
                    value={editOverhead}
                    onChange={(e) => setEditOverhead(e.target.value)}
                    className="w-full rounded-xl border border-[#D8CCBA] bg-white px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div className="mt-5 flex gap-2">
                  <button
                    onClick={saveRecipe}
                    className="flex-1 rounded-xl bg-[#5C3620] py-2.5 text-xs font-bold text-white hover:bg-[#3B2314]"
                  >
                    Save Recipe &amp; Recalculate Cost
                  </button>
                  <button
                    onClick={() => setEditingMenuId(null)}
                    className="rounded-xl border border-[#D8CCBA] px-4 py-2.5 text-xs font-bold text-[#3B2314] dark:text-[#E8D28A]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CENTRAL KITCHEN & TRANSFERS */}
      {tab === 'transfers' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-4 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Multi-Location Raw Stock (Central Kitchen → Main Kitchen → Outlet)
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E6DAC8] text-[#6E5648] dark:border-[#C9A227]/20 dark:text-[#CFC0B5]">
                      <th className="py-2 pr-2">Ingredient</th>
                      <th className="py-2 pr-2">Central Kitchen</th>
                      <th className="py-2 pr-2">Main Kitchen</th>
                      <th className="py-2 pr-2">Outlet</th>
                      <th className="py-2">Unit Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE3D8] dark:divide-[#C9A227]/15">
                    {rawMaterials.map((m) => {
                      const total = m.centralKitchenQty + m.mainKitchenQty + m.outletQty;
                      const isLow = total <= m.minThreshold;
                      return (
                        <tr key={m.id}>
                          <td className="py-2.5 pr-2">
                            <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{m.name}</p>
                            {isLow && (
                              <span className="text-[10px] font-bold text-red-600">LOW STOCK (Alert ≤ {m.minThreshold})</span>
                            )}
                          </td>
                          <td className="py-2.5 pr-2 font-semibold">{m.centralKitchenQty} {m.unit}</td>
                          <td className="py-2.5 pr-2 font-semibold">{m.mainKitchenQty} {m.unit}</td>
                          <td className="py-2.5 pr-2 font-semibold">{m.outletQty} {m.unit}</td>
                          <td className="py-2.5 font-bold text-[#5C3620] dark:text-[#E8D28A]">{formatPKR(m.unitCost)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Add New Raw Ingredient
              </h3>
              <form onSubmit={handleAddMaterial} className="grid gap-3 sm:grid-cols-5">
                <input
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="Ingredient name"
                  className="sm:col-span-2 rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                  required
                />
                <input
                  value={matUnit}
                  onChange={(e) => setMatUnit(e.target.value)}
                  placeholder="Unit (kg/L/pcs)"
                  className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={matCost}
                  onChange={(e) => setMatCost(e.target.value)}
                  placeholder="Cost PKR"
                  className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#5C3620] px-3 py-2 text-xs font-bold text-white hover:bg-[#3B2314]"
                >
                  + Add
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                <ArrowRightLeft className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
                Transfer Stock Between Locations
              </h2>
              <form onSubmit={handleTransfer} className="space-y-3">
                <select
                  value={trMatId}
                  onChange={(e) => setTrMatId(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2.5 text-xs font-semibold"
                >
                  {rawMaterials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} (Central: {m.centralKitchenQty} | Kitchen: {m.mainKitchenQty} | Outlet: {m.outletQty} {m.unit})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={trFrom}
                    onChange={(e) => setTrFrom(e.target.value as StockLocation)}
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CENTRAL_KITCHEN">From: Central Kitchen</option>
                    <option value="MAIN_KITCHEN">From: Main Kitchen</option>
                    <option value="OUTLET">From: Outlet / Branch</option>
                  </select>
                  <select
                    value={trTo}
                    onChange={(e) => setTrTo(e.target.value as StockLocation)}
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="MAIN_KITCHEN">To: Main Kitchen</option>
                    <option value="OUTLET">To: Outlet / Branch</option>
                    <option value="CENTRAL_KITCHEN">To: Central Kitchen</option>
                  </select>
                </div>
                <input
                  type="number"
                  step="0.1"
                  value={trQty}
                  onChange={(e) => setTrQty(e.target.value)}
                  placeholder="Quantity to transfer"
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                  required
                />
                <input
                  value={trNotes}
                  onChange={(e) => setTrNotes(e.target.value)}
                  placeholder="Transfer note (optional)"
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#5C3620] py-2.5 text-xs font-bold text-white hover:bg-[#3B2314]"
                >
                  Execute Stock Transfer
                </button>
              </form>
            </div>

            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Recent Stock Transfers
              </h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {transfers.map((tr) => (
                  <div key={tr.id} className="rounded-xl border border-[#E6DAC8] bg-white p-3 text-xs dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <div className="flex justify-between font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                      <span>{tr.quantity} {tr.unit} {tr.materialName}</span>
                      <span className="text-[#5C3620] dark:text-[#E8D28A]">{formatPKR(tr.costValue)}</span>
                    </div>
                    <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                      {tr.fromLocation.replace('_', ' ')} → {tr.toLocation.replace('_', ' ')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SUPPLIERS, CREDIT & PURCHASES */}
      {tab === 'suppliers' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-5">
            {/* Receive Purchase Order */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                <ShoppingBag className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
                Create &amp; Receive Purchase Order (PO)
              </h2>
              <form onSubmit={handleCreatePO} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={poSupId}
                    onChange={(e) => setPoSupId(e.target.value)}
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <select
                    value={poLoc}
                    onChange={(e) => setPoLoc(e.target.value as StockLocation)}
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                  >
                    <option value="CENTRAL_KITCHEN">To: Central Kitchen</option>
                    <option value="MAIN_KITCHEN">To: Main Kitchen</option>
                    <option value="OUTLET">To: Outlet</option>
                  </select>
                </div>
                <select
                  value={poMatId}
                  onChange={(e) => {
                    setPoMatId(e.target.value);
                    const found = rawMaterials.find((m) => m.id === e.target.value);
                    if (found) setPoUnitCost(String(found.unitCost));
                  }}
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                >
                  {rawMaterials.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    step="0.1"
                    value={poQty}
                    onChange={(e) => setPoQty(e.target.value)}
                    placeholder="Qty"
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                    required
                  />
                  <input
                    type="number"
                    value={poUnitCost}
                    onChange={(e) => setPoUnitCost(e.target.value)}
                    placeholder="Unit Cost PKR"
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                    required
                  />
                  <input
                    value={poInvoice}
                    onChange={(e) => setPoInvoice(e.target.value)}
                    placeholder="Invoice #"
                    className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                  />
                </div>
                <select
                  value={poPayMode}
                  onChange={(e) => setPoPayMode(e.target.value as PurchasePaymentMode)}
                  className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-bold"
                >
                  <option value="CREDIT">Supplier Credit (Udhaar — Increases Payable)</option>
                  <option value="CASH">Paid via Cash</option>
                  <option value="BANK">Paid via Bank</option>
                  <option value="JAZZCASH">Paid via JazzCash</option>
                  <option value="EASYPAISA">Paid via Easypaisa</option>
                  <option value="RAAST">Paid via Raast</option>
                </select>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-[#5C3620] py-2.5 text-xs font-bold text-white hover:bg-[#3B2314]"
                >
                  Receive Stock &amp; Post Accounting Entry
                </button>
              </form>
            </div>

            {/* Pay Supplier Credit */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Pay Supplier Payable (Settle Udhaar)
              </h3>
              <form onSubmit={handlePaySupplier} className="grid gap-3 sm:grid-cols-3">
                <select
                  value={paySupId}
                  onChange={(e) => setPaySupId(e.target.value)}
                  className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Owed: {formatPKR(s.balanceOwed)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Amount PKR"
                  className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                  required
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as FinanceAccountType)}
                  className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
                >
                  <option value="CASH">Cash</option>
                  <option value="BANK">Bank</option>
                  <option value="RAAST">Raast</option>
                  <option value="JAZZCASH">JazzCash</option>
                  <option value="EASYPAISA">Easypaisa</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-3 rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  Record Supplier Payment (Auto-Reduces Payable)
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            {/* Supplier Directory & Payables */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h2 className="mb-3 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                <Users className="h-5 w-5 text-[#5C3620] dark:text-[#E8D28A]" />
                Suppliers &amp; Payable Balances
              </h2>
              <div className="space-y-2.5">
                {suppliers.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-2xl border border-[#E6DAC8] bg-white p-3.5 text-xs dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <div>
                      <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{s.name}</p>
                      <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                        {s.category} • {s.contactPerson} ({s.phone})
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase text-[#6E5648] dark:text-[#CFC0B5]">Payable Due</p>
                      <p className={`text-sm font-bold ${s.balanceOwed > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {formatPKR(s.balanceOwed)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddSupplier} className="mt-4 pt-4 border-t border-[#E6DAC8] grid gap-2 sm:grid-cols-4">
                <input value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="New Supplier Name" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" required />
                <input value={supContact} onChange={(e) => setSupContact(e.target.value)} placeholder="Contact" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" />
                <input value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="Phone" className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs" />
                <button type="submit" className="rounded-xl bg-[#C9A227] px-3 py-2 text-xs font-bold text-[#24140B]">+ Add Supplier</button>
              </form>
            </div>

            {/* Recent POs & Supplier Payments */}
            <div className="rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
              <h3 className="mb-3 font-serif text-lg font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                Recent Purchase Orders &amp; Payments
              </h3>
              <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
                {purchases.map((p) => (
                  <div key={p.id} className="flex justify-between rounded-xl border border-[#E6DAC8] bg-white p-2.5 dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <div>
                      <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">{p.poNumber} • {p.supplierName}</p>
                      <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">{p.invoiceNumber} • {p.paymentMode}</p>
                    </div>
                    <span className="font-bold text-[#5C3620] dark:text-[#E8D28A]">{formatPKR(p.totalAmount)}</span>
                  </div>
                ))}
                {supplierPayments.map((sp) => (
                  <div key={sp.id} className="flex justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-950">
                    <div>
                      <p className="font-bold">Payment → {sp.supplierName}</p>
                      <p className="text-[11px]">{sp.method} • {sp.reference}</p>
                    </div>
                    <span className="font-bold">-{formatPKR(sp.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STOCK WASTAGE */}
      {tab === 'wastage' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h2 className="mb-3 flex items-center gap-2 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              <Flame className="h-5 w-5 text-rose-600" />
              Log Expired / Damaged / Wasted Stock
            </h2>
            <form onSubmit={handleWastage} className="space-y-3">
              <select
                value={wSource}
                onChange={(e) => {
                  const s = e.target.value as 'RAW_MATERIAL' | 'PACKAGING';
                  setWSource(s);
                  setWItemId(s === 'RAW_MATERIAL' ? rawMaterials[0]?.id || '' : packagingItems[0]?.id || '');
                }}
                className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
              >
                <option value="RAW_MATERIAL">Raw Ingredient / Kitchen Stock</option>
                <option value="PACKAGING">Cafe Packaging Item</option>
              </select>

              <select
                value={wItemId}
                onChange={(e) => setWItemId(e.target.value)}
                className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs font-semibold"
              >
                {(wSource === 'RAW_MATERIAL' ? rawMaterials : packagingItems).map((item) => (
                  <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <select value={wLoc} onChange={(e) => setWLoc(e.target.value as StockLocation)} className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs">
                  <option value="MAIN_KITCHEN">Main Kitchen</option>
                  <option value="CENTRAL_KITCHEN">Central Kitchen</option>
                  <option value="OUTLET">Outlet</option>
                </select>
                <select value={wReason} onChange={(e) => setWReason(e.target.value as StockWastageRecord['reason'])} className="rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs">
                  <option value="EXPIRED">Expired</option>
                  <option value="SPOILED">Spoiled</option>
                  <option value="DAMAGED">Damaged</option>
                  <option value="SPILLAGE">Spillage / Burn</option>
                </select>
              </div>

              <input
                type="number"
                step="0.1"
                value={wQty}
                onChange={(e) => setWQty(e.target.value)}
                placeholder="Wasted quantity"
                className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
                required
              />
              <input
                value={wNotes}
                onChange={(e) => setWNotes(e.target.value)}
                placeholder="Reason details"
                className="w-full rounded-xl border border-[#D8CCBA] px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-rose-700 py-2.5 text-xs font-bold text-white hover:bg-rose-800"
              >
                Record Wastage (Auto-Deducts Stock &amp; Posts Expense)
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-3xl border border-[#E3D7C5] bg-[#FFFDF9] p-5 shadow-sm dark:border-[#C9A227]/25 dark:bg-[#24160E]">
            <h3 className="mb-3 font-serif text-xl font-bold text-[#3B2314] dark:text-[#FFFDF9]">
              Wastage History Log
            </h3>
            {wastageRecords.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6E5648] dark:text-[#CFC0B5]">
                No wastage logged yet. Clean kitchen operations!
              </p>
            ) : (
              <div className="space-y-2.5">
                {wastageRecords.map((w) => (
                  <div key={w.id} className="flex items-center justify-between rounded-xl border border-[#E6DAC8] bg-white p-3 text-xs dark:border-[#C9A227]/20 dark:bg-[#1A100A]">
                    <div>
                      <p className="font-bold text-[#3B2314] dark:text-[#FFFDF9]">
                        {w.quantity} {w.unit} {w.itemName} <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] text-rose-800">{w.reason}</span>
                      </p>
                      <p className="text-[11px] text-[#6E5648] dark:text-[#CFC0B5]">
                        {w.location.replace('_', ' ')} • {w.notes}
                      </p>
                    </div>
                    <span className="font-bold text-rose-700 dark:text-rose-400">-{formatPKR(w.totalLoss)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </StaffShell>
  );
}
