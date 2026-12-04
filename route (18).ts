import { NextResponse } from 'next/server';
import { ensureSupabaseHydrated, writeDB } from '@/lib/db';
import { computeMaterialStockTotal, computeRecipeCost } from '@/lib/erp';
import { requireStaffRole } from '@/lib/auth';
import type { RecipeIngredientLine } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await ensureSupabaseHydrated();
  const recipesWithCosting = db.menuItems.map((item) => {
    const recipe = (db.recipes || []).find((r) => r.menuItemId === item.id);
    const costing = computeRecipeCost(recipe, db.rawMaterials || [], item);
    return {
      menuItem: item,
      recipe: recipe || { menuItemId: item.id, ingredients: [], extraOverheadCost: 0, updatedAt: new Date().toISOString() },
      costing,
    };
  });

  const lowMaterials = (db.rawMaterials || []).filter(
    (m) => computeMaterialStockTotal(m) <= m.minThreshold
  );

  return NextResponse.json({
    recipesWithCosting,
    rawMaterials: db.rawMaterials || [],
    lowMaterials,
  });
}

export async function POST(request: Request) {
  const session = await requireStaffRole(['OWNER', 'KITCHEN', 'CASHIER']);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await request.json();
  const action = String(body.action || 'SAVE_RECIPE');
  const db = await ensureSupabaseHydrated();
  const now = new Date().toISOString();

  if (action === 'ADD_MATERIAL') {
    const name = String(body.name || '').trim();
    const unit = String(body.unit || 'kg').trim();
    const unitCost = Math.max(1, Number(body.unitCost || 0));
    const centralKitchenQty = Math.max(0, Number(body.centralKitchenQty || 0));
    const mainKitchenQty = Math.max(0, Number(body.mainKitchenQty || 0));
    const outletQty = Math.max(0, Number(body.outletQty || 0));
    const minThreshold = Math.max(1, Number(body.minThreshold || 5));

    if (!name) {
      return NextResponse.json({ error: 'Material name is required' }, { status: 400 });
    }

    const material = {
      id: `mat-${Date.now()}`,
      name,
      category: String(body.category || 'Ingredients'),
      unit,
      unitCost,
      centralKitchenQty,
      mainKitchenQty,
      outletQty,
      minThreshold,
      supplierId: body.supplierId ? String(body.supplierId) : undefined,
      updatedAt: now,
    };
    db.rawMaterials = db.rawMaterials || [];
    db.rawMaterials.push(material);
    writeDB(db);
    return NextResponse.json({ material }, { status: 201 });
  }

  const menuItemId = String(body.menuItemId || '');
  const menuItem = db.menuItems.find((m) => m.id === menuItemId);
  if (!menuItem) {
    return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
  }

  const rawIng = Array.isArray(body.ingredients) ? body.ingredients : [];
  const ingredients: RecipeIngredientLine[] = rawIng
    .filter((i: RecipeIngredientLine) => i.materialId && Number(i.quantity) > 0)
    .map((i: RecipeIngredientLine) => ({
      materialId: String(i.materialId),
      quantity: Number(i.quantity),
    }));
  const extraOverheadCost = Math.max(0, Number(body.extraOverheadCost || 0));

  db.recipes = db.recipes || [];
  const existingIdx = db.recipes.findIndex((r) => r.menuItemId === menuItemId);
  const updatedRecipe = { menuItemId, ingredients, extraOverheadCost, updatedAt: now };
  if (existingIdx >= 0) db.recipes[existingIdx] = updatedRecipe;
  else db.recipes.push(updatedRecipe);

  writeDB(db);
  return NextResponse.json({
    recipe: updatedRecipe,
    costing: computeRecipeCost(updatedRecipe, db.rawMaterials || [], menuItem),
  });
}
