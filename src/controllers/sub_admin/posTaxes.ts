import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { branches, bundles, posTaxes, products } from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";
import { toDecimalStr, toNum } from "../../services/pos/helpers";
import {
  branchesOverlap,
  idsOverlap,
  parseIdArray,
} from "../../services/pos/posPricingService";

function getBranchLocalizedName(b: { name: string; name_ar: string }, lang?: string): string {
  if (lang && lang.toLowerCase().startsWith("ar")) {
    return b.name_ar?.trim() || b.name;
  }
  return b.name?.trim() || b.name_ar;
}

function formatPosTaxRow(
  row: typeof posTaxes.$inferSelect,
  lang?: string,
  branchMap?: Map<string, string>,
  prodMap?: Map<string, string>,
  bundleMap?: Map<string, string>
) {
  const nameObj = parseJsonIfNeeded(row.name) as Record<string, string>;
  const bIds = parseIdArray(row.branch_ids);
  const pIds = parseIdArray(row.product_ids);
  const bunIds = parseIdArray(row.bundle_ids);
  return {
    id: row.id,
    name: getLocalizedText(nameObj, lang),
    name_translations: nameObj,
    type: row.type,
    amount: toNum(row.amount, 0),
    branch_ids: bIds,
    allBranches: bIds.length === 0,
    ...(branchMap
      ? { branches: bIds.map((id) => ({ id, name: branchMap.get(id) ?? "" })) }
      : {}),
    product_ids: pIds,
    ...(prodMap
      ? { products: pIds.map((id) => ({ id, name: prodMap.get(id) ?? "" })) }
      : {}),
    bundle_ids: bunIds,
    ...(bundleMap
      ? { bundles: bunIds.map((id) => ({ id, name: bundleMap.get(id) ?? "" })) }
      : {}),
    status: Boolean(row.status),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function assertNoPosTaxConflict(
  db: Request["db"],
  branchIds: string[],
  productIds: string[],
  bundleIds: string[],
  excludeId?: string
) {
  const conds = [eq(posTaxes.status, true)];
  if (excludeId) conds.push(ne(posTaxes.id, excludeId));

  const others = await db
    .select()
    .from(posTaxes)
    .where(and(...conds));

  for (const other of others) {
    const oBranches = parseIdArray(other.branch_ids);
    if (!branchesOverlap(branchIds, oBranches)) continue;

    const oProducts = parseIdArray(other.product_ids);
    const oBundles = parseIdArray(other.bundle_ids);
    if (idsOverlap(productIds, oProducts) || idsOverlap(bundleIds, oBundles)) {
      throw new ConflictError(
        "A product or bundle already has an active POS tax on one or more of the selected branches"
      );
    }
  }
}

async function assertRelationsExist(
  db: Request["db"],
  branchIds: string[],
  productIds: string[],
  bundleIds: string[]
) {
  if (branchIds.length > 0) {
    const foundBranches = await db
      .select({ id: branches.id })
      .from(branches)
      .where(inArray(branches.id, branchIds));
    if (foundBranches.length !== branchIds.length) {
      throw new BadRequest("One or more branch_ids do not exist");
    }
  }
  if (productIds.length > 0) {
    const foundProds = await db
      .select({ id: products.id })
      .from(products)
      .where(inArray(products.id, productIds));
    if (foundProds.length !== productIds.length) {
      throw new BadRequest("One or more product_ids do not exist");
    }
  }
  if (bundleIds.length > 0) {
    const foundBundles = await db
      .select({ id: bundles.id })
      .from(bundles)
      .where(inArray(bundles.id, bundleIds));
    if (foundBundles.length !== bundleIds.length) {
      throw new BadRequest("One or more bundle_ids do not exist");
    }
  }
}

export async function getPosTaxLists(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const [prodRows, bundleRows, branchRows] = await Promise.all([
    db.select({ id: products.id, name: products.name }).from(products),
    db.select({ id: bundles.id, name: bundles.name }).from(bundles),
    db
      .select({ id: branches.id, name: branches.name, name_ar: branches.name_ar })
      .from(branches)
      .where(eq(branches.status, "active")),
  ]);

  return SuccessResponse(
    res,
    {
      products: prodRows.map((p) => ({ id: p.id, name: getLocalizedText(p.name, lang) })),
      bundles: bundleRows.map((b) => ({ id: b.id, name: getLocalizedText(b.name, lang) })),
      branches: branchRows.map((b) => ({ id: b.id, name: getBranchLocalizedName(b, lang) })),
    },
    200
  );
}

export async function getAllPosTaxes(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";

  const rows = await db.select().from(posTaxes).orderBy(desc(posTaxes.createdAt));

  const filtered = search
    ? rows.filter((r) => {
        const nameObj = parseJsonIfNeeded(r.name) as Record<string, string>;
        return Object.values(nameObj || {}).some((v) =>
          String(v).toLowerCase().includes(search)
        );
      })
    : rows;

  const total = filtered.length;
  const pageRows = filtered.slice(offset, offset + limit);

  return SuccessResponse(
    res,
    {
      pos_taxes: pageRows.map((r) => formatPosTaxRow(r, lang)),
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getPosTaxesSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const rows = await db
    .select({ id: posTaxes.id, name: posTaxes.name })
    .from(posTaxes)
    .where(eq(posTaxes.status, true));
  return SuccessResponse(
    res,
    rows.map((r) => ({ id: r.id, name: getLocalizedText(r.name, lang) })),
    200
  );
}

export async function getPosTaxById(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const [row] = await db
    .select()
    .from(posTaxes)
    .where(eq(posTaxes.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("POS tax not found");

  const bIds = parseIdArray(row.branch_ids);
  const pIds = parseIdArray(row.product_ids);
  const bunIds = parseIdArray(row.bundle_ids);
  const [branchRows, prodRows, bundleRows] = await Promise.all([
    bIds.length > 0
      ? db
          .select({ id: branches.id, name: branches.name, name_ar: branches.name_ar })
          .from(branches)
          .where(inArray(branches.id, bIds))
      : Promise.resolve([]),
    pIds.length > 0
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, pIds))
      : Promise.resolve([]),
    bunIds.length > 0
      ? db.select({ id: bundles.id, name: bundles.name }).from(bundles).where(inArray(bundles.id, bunIds))
      : Promise.resolve([]),
  ]);

  const branchMap = new Map(branchRows.map((b) => [b.id, getBranchLocalizedName(b, lang)]));
  const prodMap = new Map(prodRows.map((p) => [p.id, getLocalizedText(p.name, lang)]));
  const bundleMap = new Map(bundleRows.map((b) => [b.id, getLocalizedText(b.name, lang)]));

  return SuccessResponse(
    res,
    { pos_tax: formatPosTaxRow(row, lang, branchMap, prodMap, bundleMap) },
    200
  );
}

export async function createPosTax(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const {
    name,
    type,
    amount,
    branch_ids = [],
    product_ids = [],
    bundle_ids = [],
    status = true,
  } = req.body as {
    name: Record<string, string>;
    type: "percentage" | "value";
    amount: number;
    branch_ids?: string[];
    product_ids?: string[];
    bundle_ids?: string[];
    status?: boolean;
  };

  if (type === "percentage" && Number(amount) > 100) {
    throw new BadRequest("Percentage tax cannot exceed 100");
  }

  const cleanBranchIds = Array.from(new Set(branch_ids));
  const cleanProductIds = Array.from(new Set(product_ids));
  const cleanBundleIds = Array.from(new Set(bundle_ids));

  if (cleanProductIds.length === 0 && cleanBundleIds.length === 0) {
    throw new BadRequest("At least one product_id or bundle_id is required");
  }

  await assertRelationsExist(db, cleanBranchIds, cleanProductIds, cleanBundleIds);
  if (status) {
    await assertNoPosTaxConflict(db, cleanBranchIds, cleanProductIds, cleanBundleIds);
  }

  const id = randomUUID();
  await db.insert(posTaxes).values({
    id,
    name,
    type,
    amount: toDecimalStr(amount, 2),
    branch_ids: cleanBranchIds,
    product_ids: cleanProductIds,
    bundle_ids: cleanBundleIds,
    status: Boolean(status),
  });

  const [created] = await db.select().from(posTaxes).where(eq(posTaxes.id, id)).limit(1);
  return SuccessResponse(res, { pos_tax: formatPosTaxRow(created, lang) }, 201);
}

export async function updatePosTax(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { id } = req.params;

  const [existing] = await db.select().from(posTaxes).where(eq(posTaxes.id, id)).limit(1);
  if (!existing) throw new NotFound("POS tax not found");

  const nextType = (req.body.type ?? existing.type) as "percentage" | "value";
  const nextAmount =
    req.body.amount !== undefined ? Number(req.body.amount) : toNum(existing.amount, 0);
  const nextBranchIds =
    req.body.branch_ids !== undefined
      ? Array.from(new Set<string>(req.body.branch_ids))
      : parseIdArray(existing.branch_ids);
  const nextProductIds =
    req.body.product_ids !== undefined
      ? Array.from(new Set<string>(req.body.product_ids))
      : parseIdArray(existing.product_ids);
  const nextBundleIds =
    req.body.bundle_ids !== undefined
      ? Array.from(new Set<string>(req.body.bundle_ids))
      : parseIdArray(existing.bundle_ids);
  const nextStatus =
    req.body.status !== undefined ? Boolean(req.body.status) : Boolean(existing.status);

  if (nextType === "percentage" && nextAmount > 100) {
    throw new BadRequest("Percentage tax cannot exceed 100");
  }
  if (nextProductIds.length === 0 && nextBundleIds.length === 0) {
    throw new BadRequest("At least one product_id or bundle_id is required");
  }

  await assertRelationsExist(db, nextBranchIds, nextProductIds, nextBundleIds);
  if (nextStatus) {
    await assertNoPosTaxConflict(db, nextBranchIds, nextProductIds, nextBundleIds, id);
  }

  await db
    .update(posTaxes)
    .set({
      name: req.body.name ?? existing.name,
      type: nextType,
      amount: toDecimalStr(nextAmount, 2),
      branch_ids: nextBranchIds,
      product_ids: nextProductIds,
      bundle_ids: nextBundleIds,
      status: nextStatus,
    })
    .where(eq(posTaxes.id, id));

  const [updated] = await db.select().from(posTaxes).where(eq(posTaxes.id, id)).limit(1);
  return SuccessResponse(res, { pos_tax: formatPosTaxRow(updated, lang) }, 200);
}

export async function deletePosTax(req: Request, res: Response) {
  const db = req.db;
  const [existing] = await db
    .select({ id: posTaxes.id })
    .from(posTaxes)
    .where(eq(posTaxes.id, req.params.id))
    .limit(1);
  if (!existing) throw new NotFound("POS tax not found");

  await db.delete(posTaxes).where(eq(posTaxes.id, req.params.id));
  return SuccessResponse(res, { deleted: true }, 200);
}
