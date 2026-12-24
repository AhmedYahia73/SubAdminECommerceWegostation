import { desc, eq } from "drizzle-orm";
import type { Request } from "express";
import { posDiscounts, posTaxes } from "../../models/schema";
import { parseJsonIfNeeded } from "../../utils/localization";

export interface PosPricingRule {
  type: "percentage" | "value";
  amount: string;
}

export function parseIdArray(raw: unknown): string[] {
  const parsed = parseJsonIfNeeded(raw);
  if (!Array.isArray(parsed)) return [];
  return Array.from(new Set(parsed.map((x) => String(x).trim()).filter(Boolean)));
}

export function appliesToBranch(branchIds: string[], branchId: string): boolean {
  return branchIds.length === 0 || branchIds.includes(branchId);
}

export function branchesOverlap(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return true;
  const setA = new Set(a);
  return b.some((id) => setA.has(id));
}

export function idsOverlap(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const setA = new Set(a);
  return b.some((id) => setA.has(id));
}

export function isWithinDateWindow(
  startDate: string | Date | null | undefined,
  endDate: string | Date | null | undefined,
  todayStr: string
): boolean {
  const start = startDate
    ? startDate instanceof Date
      ? startDate.toISOString().slice(0, 10)
      : String(startDate).slice(0, 10)
    : null;
  const end = endDate
    ? endDate instanceof Date
      ? endDate.toISOString().slice(0, 10)
      : String(endDate).slice(0, 10)
    : null;

  if (!start && !end) return true;
  if (start && todayStr < start) return false;
  if (end && todayStr > end) return false;
  return true;
}

/**
 * Resolves active branch-specific (or all-branches) POS discounts and POS taxes for a branch.
 * Falls back cleanly to legacy product/bundle discount & tax when no POS rule matches.
 */
export async function resolvePosBranchPricingRules(db: Request["db"], branchId: string) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [activeDiscounts, activeTaxes] = await Promise.all([
    db
      .select()
      .from(posDiscounts)
      .where(eq(posDiscounts.status, true))
      .orderBy(desc(posDiscounts.createdAt)),
    db
      .select()
      .from(posTaxes)
      .where(eq(posTaxes.status, true))
      .orderBy(desc(posTaxes.createdAt)),
  ]);

  const posDiscountByProductId = new Map<string, PosPricingRule>();
  for (const d of activeDiscounts) {
    const bIds = parseIdArray(d.branch_ids);
    if (!appliesToBranch(bIds, branchId)) continue;
    if (!isWithinDateWindow(d.start_date, d.end_date, todayStr)) continue;

    const pIds = parseIdArray(d.product_ids);
    for (const pid of pIds) {
      if (!posDiscountByProductId.has(pid)) {
        posDiscountByProductId.set(pid, { type: d.type, amount: d.amount });
      }
    }
  }

  const posTaxByProductId = new Map<string, PosPricingRule>();
  const posTaxByBundleId = new Map<string, PosPricingRule>();
  for (const t of activeTaxes) {
    const bIds = parseIdArray(t.branch_ids);
    if (!appliesToBranch(bIds, branchId)) continue;

    const pIds = parseIdArray(t.product_ids);
    for (const pid of pIds) {
      if (!posTaxByProductId.has(pid)) {
        posTaxByProductId.set(pid, { type: t.type, amount: t.amount });
      }
    }

    const bunIds = parseIdArray(t.bundle_ids);
    for (const bid of bunIds) {
      if (!posTaxByBundleId.has(bid)) {
        posTaxByBundleId.set(bid, { type: t.type, amount: t.amount });
      }
    }
  }

  return {
    posDiscountByProductId,
    posTaxByProductId,
    posTaxByBundleId,
  };
}
