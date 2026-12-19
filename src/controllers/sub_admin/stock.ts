import { Request, Response } from "express";
import { and, eq, inArray, like, or } from "drizzle-orm";
import { branches, products, productSerials, productStock, warehouses } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { calculateAverageCost } from "../../services/pos/costService";
import {
  extractLocalizedName,
  getListPagination,
  round2,
  round3,
  toNum,
} from "../../services/pos/helpers";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";

async function listLocationStock(req: Request, locationType: "warehouse" | "branch") {
  const db = req.db;
  const locationId = req.params.id;
  const { page, limit, offset, search } = getListPagination(req);

  if (locationType === "warehouse") {
    const [wh] = await db.select().from(warehouses).where(eq(warehouses.id, locationId)).limit(1);
    if (!wh) throw new NotFound("Warehouse not found");
  } else {
    const [br] = await db.select().from(branches).where(eq(branches.id, locationId)).limit(1);
    if (!br) throw new NotFound("Branch not found");
  }

  const stockRows = await db
    .select()
    .from(productStock)
    .where(
      locationType === "warehouse"
        ? eq(productStock.warehouse_id, locationId)
        : eq(productStock.branch_id, locationId)
    );

  const productIds = Array.from(new Set(stockRows.map((s) => s.product_id)));
  if (productIds.length === 0) {
    return { items: [], page, limit, total: 0 };
  }

  const prodFilter = search
    ? and(
        inArray(products.id, productIds),
        or(
          like(products.code, `%${search}%`),
          like(products.scan_code, `%${search}%`),
          like(products.name, `%${search}%`)
        )
      )
    : inArray(products.id, productIds);

  const matchedProducts = await db.select().from(products).where(prodFilter);
  const total = matchedProducts.length;
  const pagedProducts = matchedProducts.slice(offset, offset + limit);
  const pagedIds = pagedProducts.map((p) => p.id);

  const [{ byProductId }, serialRows] = await Promise.all([
    resolveVariantsByProductIds(db, pagedIds),
    pagedIds.length > 0
      ? db
          .select()
          .from(productSerials)
          .where(
            and(
              inArray(productSerials.product_id, pagedIds),
              eq(productSerials.status, "in_stock"),
              locationType === "warehouse"
                ? eq(productSerials.warehouse_id, locationId)
                : eq(productSerials.branch_id, locationId)
            )
          )
      : Promise.resolve([]),
  ]);

  const items = await Promise.all(
    pagedProducts.map(async (p) => {
      const variants = byProductId.get(p.id) ?? [];
      const rowsForProd = stockRows.filter((s) => s.product_id === p.id);
      const { name } = extractLocalizedName(p.name);

      if (variants.length === 0) {
        const sr = rowsForProd.find((r) => !r.product_value_id);
        const avg = await calculateAverageCost(db, {
          locationType,
          locationId,
          productId: p.id,
          productValueId: null,
        });
        const serials = serialRows
          .filter((s) => s.product_id === p.id && !s.product_value_id)
          .map((s) => s.serial);

        const base: any = {
          productId: p.id,
          name,
          code: p.code ?? null,
          scanCode: p.scan_code ?? null,
          hasSerial: Boolean(p.has_serial),
          stock: sr ? toNum(sr.quantity, 0) : 0,
          averageCost: avg,
          lastCost: sr?.last_cost != null ? toNum(sr.last_cost) : null,
          serials,
          productValues: [],
        };
        if (locationType === "branch") {
          base.showedStock = sr?.showed_stock != null ? toNum(sr.showed_stock) : 0;
          base.hideStock = sr?.hide_stock != null ? toNum(sr.hide_stock) : 0;
        }
        return base;
      }

      const pvItems = await Promise.all(
        variants.map(async (v) => {
          const sr = rowsForProd.find((r) => r.product_value_id === v.productValueId);
          const avg = await calculateAverageCost(db, {
            locationType,
            locationId,
            productId: p.id,
            productValueId: v.productValueId,
          });
          const serials = serialRows
            .filter((s) => s.product_id === p.id && s.product_value_id === v.productValueId)
            .map((s) => s.serial);
          const item: any = {
            productValueId: v.productValueId,
            sku: v.sku,
            price: v.price,
            stock: sr ? toNum(sr.quantity, 0) : 0,
            averageCost: avg,
            lastCost: sr?.last_cost != null ? toNum(sr.last_cost) : null,
            serials,
            attributes: v.attributes,
          };
          if (locationType === "branch") {
            item.showedStock = sr?.showed_stock != null ? toNum(sr.showed_stock) : 0;
            item.hideStock = sr?.hide_stock != null ? toNum(sr.hide_stock) : 0;
          }
          return item;
        })
      );

      const totalStock = round3(pvItems.reduce((sum, v) => sum + v.stock, 0));
      const weightedAvgNum = pvItems.reduce(
        (sum, v) => sum + (v.averageCost !== null ? v.stock * v.averageCost : 0),
        0
      );
      const weightedAvgDen = pvItems.reduce(
        (sum, v) => sum + (v.averageCost !== null ? v.stock : 0),
        0
      );
      const weightedLastNum = pvItems.reduce(
        (sum, v) => sum + (v.lastCost !== null ? v.stock * v.lastCost : 0),
        0
      );
      const weightedLastDen = pvItems.reduce(
        (sum, v) => sum + (v.lastCost !== null ? v.stock : 0),
        0
      );

      const base: any = {
        productId: p.id,
        name,
        code: p.code ?? null,
        scanCode: p.scan_code ?? null,
        hasSerial: Boolean(p.has_serial),
        stock: totalStock,
        averageCost: weightedAvgDen > 0 ? round2(weightedAvgNum / weightedAvgDen) : null,
        lastCost: weightedLastDen > 0 ? round2(weightedLastNum / weightedLastDen) : null,
        serials: [],
        productValues: pvItems,
      };
      if (locationType === "branch") {
        base.showedStock = round3(pvItems.reduce((sum, v) => sum + v.showedStock, 0));
        base.hideStock = round3(pvItems.reduce((sum, v) => sum + v.hideStock, 0));
      }
      return base;
    })
  );

  return { items, page, limit, total };
}

export async function getWarehouseStock(req: Request, res: Response) {
  return SuccessResponse(res, await listLocationStock(req, "warehouse"), 200);
}

export async function getBranchStock(req: Request, res: Response) {
  return SuccessResponse(res, await listLocationStock(req, "branch"), 200);
}
