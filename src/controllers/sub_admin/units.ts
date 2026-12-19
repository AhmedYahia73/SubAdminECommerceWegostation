import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { desc, eq, like, or, sql } from "drizzle-orm";
import { products, units } from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination, toDecimalStr, toNum } from "../../services/pos/helpers";

function formatUnit(row: typeof units.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    nameAr: row.name_ar,
    abbreviation: row.abbreviation,
    baseUnitId: row.base_unit_id ?? null,
    value: row.value !== null ? toNum(row.value) : null,
    operator: row.operator ?? null,
    note: row.note ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function validateUnitHierarchy(
  db: Request["db"],
  selfId: string | null,
  baseUnitId: string | null | undefined,
  value: number | null | undefined,
  operator: "multiply" | "divide" | null | undefined
) {
  if (!baseUnitId) {
    if (value != null || operator != null) {
      throw new BadRequest("value and operator must be null for a base unit");
    }
    return;
  }
  if (selfId && baseUnitId === selfId) {
    throw new BadRequest("A unit cannot reference itself as baseUnitId");
  }
  const [base] = await db.select().from(units).where(eq(units.id, baseUnitId)).limit(1);
  if (!base) throw new BadRequest("baseUnitId not found");
  if (base.base_unit_id) {
    throw new BadRequest("Derived unit must reference a base unit, not another derived unit");
  }
  if (value == null || value <= 0 || !operator) {
    throw new BadRequest("value (> 0) and operator are required for a derived unit");
  }
}

export async function listUnits(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(like(units.name, `%${search}%`), like(units.name_ar, `%${search}%`))
    : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(units)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(units)
    .where(whereClause)
    .orderBy(desc(units.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(res, { items: rows.map(formatUnit), page, limit, total }, 200);
}

export async function selectUnits(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: units.id, name: units.name, nameAr: units.name_ar })
    .from(units)
    .orderBy(units.name);
  return SuccessResponse(res, rows, 200);
}

export async function getUnitById(req: Request, res: Response) {
  const [row] = await req.db.select().from(units).where(eq(units.id, req.params.id)).limit(1);
  if (!row) throw new NotFound("Unit not found");
  return SuccessResponse(res, formatUnit(row), 200);
}

export async function createUnit(req: Request, res: Response) {
  const db = req.db;
  const { name, nameAr, abbreviation, baseUnitId = null, value = null, operator = null, note = null } =
    req.body;
  await validateUnitHierarchy(db, null, baseUnitId, value, operator);

  const id = randomUUID();
  await db.insert(units).values({
    id,
    name,
    name_ar: nameAr,
    abbreviation,
    base_unit_id: baseUnitId,
    value: value !== null ? toDecimalStr(value, 4) : null,
    operator,
    note,
  });
  const [created] = await db.select().from(units).where(eq(units.id, id)).limit(1);
  return SuccessResponse(res, formatUnit(created), 201);
}

export async function updateUnit(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(units).where(eq(units.id, id)).limit(1);
  if (!existing) throw new NotFound("Unit not found");

  const nextBase = req.body.baseUnitId !== undefined ? req.body.baseUnitId : existing.base_unit_id;
  const nextVal =
    req.body.value !== undefined
      ? req.body.value
      : existing.value !== null
        ? toNum(existing.value)
        : null;
  const nextOp = req.body.operator !== undefined ? req.body.operator : existing.operator;

  await validateUnitHierarchy(db, id, nextBase, nextVal, nextOp);

  const updateData: Partial<typeof units.$inferInsert> = {};
  if (req.body.name !== undefined) updateData.name = req.body.name;
  if (req.body.nameAr !== undefined) updateData.name_ar = req.body.nameAr;
  if (req.body.abbreviation !== undefined) updateData.abbreviation = req.body.abbreviation;
  if (req.body.baseUnitId !== undefined) updateData.base_unit_id = nextBase;
  if (req.body.value !== undefined) {
    updateData.value = req.body.value !== null ? toDecimalStr(req.body.value, 4) : null;
  }
  if (req.body.operator !== undefined) updateData.operator = req.body.operator;
  if (req.body.note !== undefined) updateData.note = req.body.note;

  if (Object.keys(updateData).length > 0) {
    await db.update(units).set(updateData).where(eq(units.id, id));
  }
  const [updated] = await db.select().from(units).where(eq(units.id, id)).limit(1);
  return SuccessResponse(res, formatUnit(updated), 200);
}

export async function deleteUnit(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(units).where(eq(units.id, id)).limit(1);
  if (!existing) throw new NotFound("Unit not found");

  const [usedProduct] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.unit_id, id))
    .limit(1);
  if (usedProduct) throw new ConflictError("Cannot delete unit used by a product");

  const [derived] = await db
    .select({ id: units.id })
    .from(units)
    .where(eq(units.base_unit_id, id))
    .limit(1);
  if (derived) throw new ConflictError("Cannot delete base unit referenced by derived units");

  await db.delete(units).where(eq(units.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
