import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { branches, posDiscounts, products } from "../../models/schema";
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

function formatPosDiscountRow(
  row: typeof posDiscounts.$inferSelect,
  lang?: string,
  branchMap?: Map<string, string>,
  prodMap?: Map<string, string>
) {
  const nameObj = parseJsonIfNeeded(row.name) as Record<string, string>;
  const bIds = parseIdArray(row.branch_ids);
  const pIds = parseIdArray(row.product_ids);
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
    start_date: row.start_date ?? null,
    end_date: row.end_date ?? null,
    status: Boolean(row.status),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function assertNoPosDiscountConflict(
  db: Request["db"],
  branchIds: string[],
  productIds: string[],
  excludeId?: string
) {
  const conds = [eq(posDiscounts.status, true)];
  if (excludeId) conds.push(ne(posDiscounts.id, excludeId));

  const others = await db
    .select()
    .from(posDiscounts)
    .where(and(...conds));

  for (const other of others) {
    const oBranches = parseIdArray(other.branch_ids);
    const oProducts = parseIdArray(other.product_ids);
    if (branchesOverlap(branchIds, oBranches) && idsOverlap(productIds, oProducts)) {
      throw new ConflictError(
        "A product already has an active POS discount on one or more of the selected branches"
      );
    }
  }
}

async function assertBranchesAndProductsExist(
  db: Request["db"],
  branchIds: string[],
  productIds: string[]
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
  const foundProds = await db
    .select({ id: products.id })
    .from(products)
    .where(inArray(products.id, productIds));
  if (foundProds.length !== productIds.length) {
    throw new BadRequest("One or more product_ids do not exist");
  }
}

export async function getPosDiscountLists(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const [prodRows, branchRows] = await Promise.all([
    db.select({ id: products.id, name: products.name }).from(products),
    db
      .select({ id: branches.id, name: branches.name, name_ar: branches.name_ar })
      .from(branches)
      .where(eq(branches.status, "active")),
  ]);

  return SuccessResponse(
    res,
    {
      products: prodRows.map((p) => ({ id: p.id, name: getLocalizedText(p.name, lang) })),
      branches: branchRows.map((b) => ({ id: b.id, name: getBranchLocalizedName(b, lang) })),
    },
    200
  );
}

export async function getAllPosDiscounts(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";

  const rows = await db.select().from(posDiscounts).orderBy(desc(posDiscounts.createdAt));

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
      pos_discounts: pageRows.map((r) => formatPosDiscountRow(r, lang)),
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getPosDiscountsSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const rows = await db
    .select({ id: posDiscounts.id, name: posDiscounts.name })
    .from(posDiscounts)
    .where(eq(posDiscounts.status, true));
  return SuccessResponse(
    res,
    rows.map((r) => ({ id: r.id, name: getLocalizedText(r.name, lang) })),
    200
  );
}

export async function getPosDiscountById(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const [row] = await db
    .select()
    .from(posDiscounts)
    .where(eq(posDiscounts.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("POS discount not found");

  const bIds = parseIdArray(row.branch_ids);
  const pIds = parseIdArray(row.product_ids);
  const [branchRows, prodRows] = await Promise.all([
    bIds.length > 0
      ? db
          .select({ id: branches.id, name: branches.name, name_ar: branches.name_ar })
          .from(branches)
          .where(inArray(branches.id, bIds))
      : Promise.resolve([]),
    pIds.length > 0
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, pIds))
      : Promise.resolve([]),
  ]);

  const branchMap = new Map(branchRows.map((b) => [b.id, getBranchLocalizedName(b, lang)]));
  const prodMap = new Map(prodRows.map((p) => [p.id, getLocalizedText(p.name, lang)]));

  return SuccessResponse(res, { pos_discount: formatPosDiscountRow(row, lang, branchMap, prodMap) }, 200);
}

export async function createPosDiscount(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const {
    name,
    type,
    amount,
    branch_ids = [],
    product_ids = [],
    start_date = null,
    end_date = null,
    status = true,
  } = req.body as {
    name: Record<string, string>;
    type: "percentage" | "value";
    amount: number;
    branch_ids?: string[];
    product_ids: string[];
    start_date?: string | null;
    end_date?: string | null;
    status?: boolean;
  };

  if (type === "percentage" && Number(amount) > 100) {
    throw new BadRequest("Percentage discount cannot exceed 100");
  }
  if (start_date && end_date && start_date > end_date) {
    throw new BadRequest("start_date cannot be greater than end_date");
  }

  const cleanBranchIds = Array.from(new Set(branch_ids));
  const cleanProductIds = Array.from(new Set(product_ids));
  if (cleanProductIds.length === 0) {
    throw new BadRequest("At least one product_id is required");
  }

  await assertBranchesAndProductsExist(db, cleanBranchIds, cleanProductIds);
  if (status) {
    await assertNoPosDiscountConflict(db, cleanBranchIds, cleanProductIds);
  }

  const id = randomUUID();
  await db.insert(posDiscounts).values({
    id,
    name,
    type,
    amount: toDecimalStr(amount, 2),
    branch_ids: cleanBranchIds,
    product_ids: cleanProductIds,
    start_date: start_date ?? null,
    end_date: end_date ?? null,
    status: Boolean(status),
  });

  const [created] = await db.select().from(posDiscounts).where(eq(posDiscounts.id, id)).limit(1);
  return SuccessResponse(res, { pos_discount: formatPosDiscountRow(created, lang) }, 201);
}

export async function updatePosDiscount(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { id } = req.params;

  const [existing] = await db
    .select()
    .from(posDiscounts)
    .where(eq(posDiscounts.id, id))
    .limit(1);
  if (!existing) throw new NotFound("POS discount not found");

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
  const nextStart = req.body.start_date !== undefined ? req.body.start_date : existing.start_date;
  const nextEnd = req.body.end_date !== undefined ? req.body.end_date : existing.end_date;
  const nextStatus = req.body.status !== undefined ? Boolean(req.body.status) : Boolean(existing.status);

  if (nextType === "percentage" && nextAmount > 100) {
    throw new BadRequest("Percentage discount cannot exceed 100");
  }
  if (nextStart && nextEnd && nextStart > nextEnd) {
    throw new BadRequest("start_date cannot be greater than end_date");
  }
  if (nextProductIds.length === 0) {
    throw new BadRequest("At least one product_id is required");
  }

  await assertBranchesAndProductsExist(db, nextBranchIds, nextProductIds);
  if (nextStatus) {
    await assertNoPosDiscountConflict(db, nextBranchIds, nextProductIds, id);
  }

  await db
    .update(posDiscounts)
    .set({
      name: req.body.name ?? existing.name,
      type: nextType,
      amount: toDecimalStr(nextAmount, 2),
      branch_ids: nextBranchIds,
      product_ids: nextProductIds,
      start_date: nextStart ?? null,
      end_date: nextEnd ?? null,
      status: nextStatus,
    })
    .where(eq(posDiscounts.id, id));

  const [updated] = await db.select().from(posDiscounts).where(eq(posDiscounts.id, id)).limit(1);
  return SuccessResponse(res, { pos_discount: formatPosDiscountRow(updated, lang) }, 200);
}

export async function deletePosDiscount(req: Request, res: Response) {
  const db = req.db;
  const [existing] = await db
    .select({ id: posDiscounts.id })
    .from(posDiscounts)
    .where(eq(posDiscounts.id, req.params.id))
    .limit(1);
  if (!existing) throw new NotFound("POS discount not found");

  await db.delete(posDiscounts).where(eq(posDiscounts.id, req.params.id));
  return SuccessResponse(res, { deleted: true }, 200);
}
