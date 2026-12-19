import { and, eq, inArray } from "drizzle-orm";
import type { Request } from "express";
import { branches, productSerials, productStock, warehouses } from "../../models/schema";
import { calculateAverageCost } from "./costService";
import { round2, round3, toNum } from "./helpers";
import { resolveVariantsByProductIds } from "./variantService";

/**
 * Returns Section 11 `branchQuantity` and `warehouseStock` arrays for a product,
 * including every location with a `product_stock` row (even quantity 0) and resolved `productValues`.
 */
export async function getProductLocationStocks(db: Request["db"], productId: string) {
  const rows = await db
    .select()
    .from(productStock)
    .where(eq(productStock.product_id, productId));

  if (rows.length === 0) {
    return { branchQuantity: [], warehouseStock: [] };
  }

  const branchIds = Array.from(new Set(rows.map((r) => r.branch_id).filter(Boolean) as string[]));
  const warehouseIds = Array.from(
    new Set(rows.map((r) => r.warehouse_id).filter(Boolean) as string[])
  );

  const [branchRows, warehouseRows, { byVariantId }] = await Promise.all([
    branchIds.length > 0
      ? db.select({ id: branches.id, name: branches.name }).from(branches).where(inArray(branches.id, branchIds))
      : Promise.resolve([]),
    warehouseIds.length > 0
      ? db.select({ id: warehouses.id, name: warehouses.name }).from(warehouses).where(inArray(warehouses.id, warehouseIds))
      : Promise.resolve([]),
    resolveVariantsByProductIds(db, [productId]),
  ]);

  const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
  const whMap = new Map(warehouseRows.map((w) => [w.id, w.name]));

  const buildLocationEntry = async (
    locationType: "branch" | "warehouse",
    locationId: string,
    locRows: typeof rows
  ) => {
    const hasVariants = locRows.some((r) => r.product_value_id !== null);
    let totalStock = 0;
    let totalShowed = 0;
    let totalHide = 0;
    let avgNum = 0;
    let avgDen = 0;
    let lastNum = 0;
    let lastDen = 0;
    const pvItems: any[] = [];

    for (const r of locRows) {
      const qty = toNum(r.quantity, 0);
      totalStock += qty;
      if (locationType === "branch") {
        totalShowed += toNum(r.showed_stock, 0);
        totalHide += toNum(r.hide_stock, 0);
      }
      const avg = await calculateAverageCost(db, {
        locationType,
        locationId,
        productId,
        productValueId: r.product_value_id ?? null,
      });
      const last = r.last_cost !== null ? toNum(r.last_cost) : null;
      if (avg !== null) {
        avgNum += qty * avg;
        avgDen += qty;
      }
      if (last !== null) {
        lastNum += qty * last;
        lastDen += qty;
      }
      if (r.product_value_id) {
        const meta = byVariantId.get(r.product_value_id);
        const item: any = {
          productValueId: r.product_value_id,
          sku: meta?.sku ?? null,
          stock: qty,
          attributes: meta?.attributes ?? [],
        };
        if (locationType === "branch") {
          item.showedStock = toNum(r.showed_stock, 0);
          item.hideStock = toNum(r.hide_stock, 0);
        }
        pvItems.push(item);
      }
    }

    const baseAvg =
      !hasVariants && locRows.length === 1
        ? await calculateAverageCost(db, {
            locationType,
            locationId,
            productId,
            productValueId: null,
          })
        : avgDen > 0
          ? round2(avgNum / avgDen)
          : null;
    const baseLast =
      !hasVariants && locRows.length === 1
        ? locRows[0].last_cost !== null
          ? toNum(locRows[0].last_cost)
          : null
        : lastDen > 0
          ? round2(lastNum / lastDen)
          : null;

    if (locationType === "branch") {
      return {
        branchId: locationId,
        branchName: branchMap.get(locationId) ?? "",
        stock: round3(totalStock),
        showedStock: round3(totalShowed),
        hideStock: round3(totalHide),
        averageCost: baseAvg,
        lastCost: baseLast,
        productValues: pvItems,
      };
    }

    return {
      warehouseId: locationId,
      warehouseName: whMap.get(locationId) ?? "",
      stock: round3(totalStock),
      averageCost: baseAvg,
      lastCost: baseLast,
      productValues: pvItems,
    };
  };

  const branchQuantity = await Promise.all(
    branchIds.map((bid) =>
      buildLocationEntry(
        "branch",
        bid,
        rows.filter((r) => r.branch_id === bid)
      )
    )
  );
  const warehouseStock = await Promise.all(
    warehouseIds.map((wid) =>
      buildLocationEntry(
        "warehouse",
        wid,
        rows.filter((r) => r.warehouse_id === wid)
      )
    )
  );

  return { branchQuantity, warehouseStock };
}

/**
 * Checks whether a product still has any serial currently `in_stock`.
 */
export async function hasActiveSerials(db: Request["db"], productId: string): Promise<boolean> {
  const [found] = await db
    .select({ id: productSerials.id })
    .from(productSerials)
    .where(and(eq(productSerials.product_id, productId), eq(productSerials.status, "in_stock")))
    .limit(1);
  return Boolean(found);
}
