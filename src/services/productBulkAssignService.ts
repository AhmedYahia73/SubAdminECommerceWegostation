import { Request } from "express";
import { eq, inArray, or } from "drizzle-orm";
import { categories, discounts, flashDiscounts, products, taxes } from "../models/schema";
import { NotFound } from "../Errors";

export type AssignmentTargetType = "discount" | "flash_discount" | "tax";

const ASSIGNMENT_TARGETS = {
  discount: {
    table: discounts,
    column: "discount_id",
    label: "Discount",
  },
  flash_discount: {
    table: flashDiscounts,
    column: "flash_discount_id",
    label: "Flash discount",
  },
  tax: {
    table: taxes,
    column: "tax_id",
    label: "Tax",
  },
} as const;

type TenantDb = Request["db"];

async function ensureTargetExists(db: TenantDb, targetType: AssignmentTargetType, targetId: string) {
  const config = ASSIGNMENT_TARGETS[targetType];
  const existing = await db
    .select({ id: config.table.id })
    .from(config.table)
    .where(eq(config.table.id, targetId))
    .limit(1);

  if (!existing[0]) {
    throw new NotFound(`${config.label} not found`);
  }

  return config;
}

/**
 * Expands the selected category IDs to include all descendant subcategories.
 */
function expandCategoryHierarchy(
  allCategories: { id: string; parentId: string | null }[],
  selectedIds: string[]
): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const cat of allCategories) {
    if (cat.parentId) {
      const list = childrenByParent.get(cat.parentId) || [];
      list.push(cat.id);
      childrenByParent.set(cat.parentId, list);
    }
  }

  const visited = new Set<string>(selectedIds);
  const queue = [...selectedIds];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = childrenByParent.get(current) || [];
    for (const childId of children) {
      if (!visited.has(childId)) {
        visited.add(childId);
        queue.push(childId);
      }
    }
  }

  return Array.from(visited);
}

/**
 * Assigns a discount, flash discount, or tax to multiple selected products.
 */
export async function assignTargetToProducts(
  db: TenantDb,
  targetType: AssignmentTargetType,
  targetId: string,
  productIds: string[]
): Promise<{ updatedCount: number; message: string }> {
  const config = await ensureTargetExists(db, targetType, targetId);
  const uniqueProductIds = Array.from(new Set(productIds));

  const existingProducts = await db
    .select({ id: products.id })
    .from(products)
    .where(inArray(products.id, uniqueProductIds));

  if (existingProducts.length === 0) {
    throw new NotFound("No matching products found");
  }

  const matchedIds = existingProducts.map((p) => p.id);

  await db
    .update(products)
    .set({ [config.column]: targetId } as Partial<typeof products.$inferInsert>)
    .where(inArray(products.id, matchedIds));

  return {
    updatedCount: matchedIds.length,
    message: `${config.label} applied to ${matchedIds.length} product(s) successfully`,
  };
}

/**
 * Assigns a discount, flash discount, or tax to all products within the selected categories.
 */
export async function assignTargetToCategories(
  db: TenantDb,
  targetType: AssignmentTargetType,
  targetId: string,
  categoryIds: string[]
): Promise<{ updatedCount: number; message: string }> {
  const config = await ensureTargetExists(db, targetType, targetId);
  const uniqueCategoryIds = Array.from(new Set(categoryIds));

  const allCategories = await db
    .select({ id: categories.id, parentId: categories.category_id })
    .from(categories);

  const existingCategoryIdSet = new Set(allCategories.map((c) => c.id));
  const matchedRootIds = uniqueCategoryIds.filter((id) => existingCategoryIdSet.has(id));

  if (matchedRootIds.length === 0) {
    throw new NotFound("No matching categories found");
  }

  const expandedCategoryIds = expandCategoryHierarchy(allCategories, matchedRootIds);

  const matchingProducts = await db
    .select({ id: products.id })
    .from(products)
    .where(
      or(
        inArray(products.category_id, expandedCategoryIds),
        inArray(products.sub_category_id, expandedCategoryIds)
      )
    );

  if (matchingProducts.length === 0) {
    return {
      updatedCount: 0,
      message: "No products found in the selected categories",
    };
  }

  const matchedProductIds = matchingProducts.map((p) => p.id);

  await db
    .update(products)
    .set({ [config.column]: targetId } as Partial<typeof products.$inferInsert>)
    .where(inArray(products.id, matchedProductIds));

  return {
    updatedCount: matchedProductIds.length,
    message: `${config.label} applied to ${matchedProductIds.length} product(s) in the selected categories successfully`,
  };
}
