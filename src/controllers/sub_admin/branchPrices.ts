import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, eq, inArray } from "drizzle-orm";
import {
  branches,
  bundleBranchPrices,
  bundles,
  productBranchPrices,
  productBranchPriceValues,
  products,
  productValues,
} from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { toDecimalStr, toNum } from "../../services/pos/helpers";
import { resolveVariantsByProductIds } from "../../services/pos/variantService";

export async function getProductBranchPrices(req: Request, res: Response) {
  const db = req.db;
  const productId = req.params.id;
  const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!prod) throw new NotFound("Product not found");

  const overrides = await db
    .select()
    .from(productBranchPrices)
    .where(eq(productBranchPrices.product_id, productId));
  if (overrides.length === 0) return SuccessResponse(res, [], 200);

  const branchIds = overrides.map((o) => o.branch_id);
  const [branchRows, valueOverrides, { byVariantId }] = await Promise.all([
    db.select({ id: branches.id, name: branches.name }).from(branches).where(inArray(branches.id, branchIds)),
    db
      .select()
      .from(productBranchPriceValues)
      .where(inArray(productBranchPriceValues.product_branch_price_id, overrides.map((o) => o.id))),
    resolveVariantsByProductIds(db, [productId]),
  ]);

  const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
  const items = overrides.map((o) => ({
    branchId: o.branch_id,
    branchName: branchMap.get(o.branch_id) ?? null,
    mainPrice: toNum(prod.price, 0),
    price: toNum(o.price, 0),
    active: Boolean(o.active),
    values: valueOverrides
      .filter((vo) => vo.product_branch_price_id === o.id)
      .map((vo) => ({
        productValueId: vo.product_value_id,
        price: toNum(vo.price, 0),
        attributes: byVariantId.get(vo.product_value_id)?.attributes ?? [],
      })),
  }));

  return SuccessResponse(res, items, 200);
}

export async function upsertProductBranchPrice(req: Request, res: Response) {
  const db = req.db;
  const productId = req.params.id;
  const { branchId, price, active, values: valOverrides = [] } = req.body;

  const [prod] = await db.select().from(products).where(eq(products.id, productId)).limit(1);
  if (!prod) throw new NotFound("Product not found");

  const [branch] = await db.select().from(branches).where(eq(branches.id, branchId)).limit(1);
  if (!branch) throw new BadRequest("Branch not found");

  if (valOverrides.length > 0) {
    const pvRows = await db
      .select({ id: productValues.id })
      .from(productValues)
      .where(eq(productValues.product_id, productId));
    const allowed = new Set(pvRows.map((r) => r.id));
    for (const v of valOverrides) {
      if (!allowed.has(v.productValueId)) {
        throw new BadRequest(`Unknown productValueId: ${v.productValueId}`);
      }
    }
  }

  const [existing] = await db
    .select()
    .from(productBranchPrices)
    .where(
      and(
        eq(productBranchPrices.product_id, productId),
        eq(productBranchPrices.branch_id, branchId)
      )
    )
    .limit(1);

  let recordId: string;
  if (existing) {
    recordId = existing.id;
    await db
      .update(productBranchPrices)
      .set({ price: toDecimalStr(price, 2), active: Boolean(active) })
      .where(eq(productBranchPrices.id, recordId));
    await db
      .delete(productBranchPriceValues)
      .where(eq(productBranchPriceValues.product_branch_price_id, recordId));
  } else {
    recordId = randomUUID();
    await db.insert(productBranchPrices).values({
      id: recordId,
      product_id: productId,
      branch_id: branchId,
      price: toDecimalStr(price, 2),
      active: Boolean(active),
    });
  }

  if (valOverrides.length > 0) {
    await db.insert(productBranchPriceValues).values(
      valOverrides.map((v: { productValueId: string; price: number }) => ({
        id: randomUUID(),
        product_branch_price_id: recordId,
        product_value_id: v.productValueId,
        price: toDecimalStr(v.price, 2),
      }))
    );
  }

  return getProductBranchPrices(req, res);
}

export async function getBundleBranchPrices(req: Request, res: Response) {
  const db = req.db;
  const bundleId = req.params.id;
  const [bundle] = await db.select().from(bundles).where(eq(bundles.id, bundleId)).limit(1);
  if (!bundle) throw new NotFound("Bundle not found");

  const overrides = await db
    .select()
    .from(bundleBranchPrices)
    .where(eq(bundleBranchPrices.bundle_id, bundleId));
  if (overrides.length === 0) return SuccessResponse(res, [], 200);

  const branchIds = overrides.map((o) => o.branch_id);
  const branchRows = await db
    .select({ id: branches.id, name: branches.name })
    .from(branches)
    .where(inArray(branches.id, branchIds));

  const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
  const items = overrides.map((o) => ({
    branchId: o.branch_id,
    branchName: branchMap.get(o.branch_id) ?? null,
    mainPrice: toNum(bundle.price, 0),
    price: toNum(o.price, 0),
    active: Boolean(o.active),
  }));

  return SuccessResponse(res, items, 200);
}

export async function upsertBundleBranchPrice(req: Request, res: Response) {
  const db = req.db;
  const bundleId = req.params.id;
  const { branchId, price, active } = req.body as {
    branchId: string;
    price: number;
    active: boolean;
  };

  const [bundle] = await db.select().from(bundles).where(eq(bundles.id, bundleId)).limit(1);
  if (!bundle) throw new NotFound("Bundle not found");

  const [branch] = await db.select().from(branches).where(eq(branches.id, branchId)).limit(1);
  if (!branch) throw new BadRequest("Branch not found");

  const [existing] = await db
    .select()
    .from(bundleBranchPrices)
    .where(
      and(
        eq(bundleBranchPrices.bundle_id, bundleId),
        eq(bundleBranchPrices.branch_id, branchId)
      )
    )
    .limit(1);

  if (existing) {
    await db
      .update(bundleBranchPrices)
      .set({ price: toDecimalStr(price, 2), active: Boolean(active) })
      .where(eq(bundleBranchPrices.id, existing.id));
  } else {
    await db.insert(bundleBranchPrices).values({
      id: randomUUID(),
      bundle_id: bundleId,
      branch_id: branchId,
      price: toDecimalStr(price, 2),
      active: Boolean(active),
    });
  }

  return getBundleBranchPrices(req, res);
}