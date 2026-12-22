import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { desc, eq, like, or, sql } from "drizzle-orm";
import { cities, purchases, suppliers } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination, round2, toDecimalStr, toNum } from "../../services/pos/helpers";
import { extractLang, getLocalizedText } from "../../utils/localization";

function formatSupplier(row: typeof suppliers.$inferSelect) {
  const debit = toNum(row.debit, 0);
  const credit = toNum(row.credit, 0);
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    companyName: row.company_name ?? null,
    email: row.email ?? null,
    address: row.address ?? null,
    city_id: row.city_id ?? null,
    debit: round2(debit),
    credit: round2(credit),
    balance: round2(credit - debit),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getSupplierLists(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const citiesRaw = await db
    .select({ id: cities.id, name: cities.name })
    .from(cities)
    .where(eq(cities.status, true));
  const citiesList = citiesRaw.map((c) => ({
    id: c.id,
    name: getLocalizedText(c.name, lang),
  }));
  return SuccessResponse(res, { cities: citiesList }, 200);
}

export async function listSuppliers(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(like(suppliers.name, `%${search}%`), like(suppliers.phone, `%${search}%`))
    : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(suppliers)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(suppliers)
    .where(whereClause)
    .orderBy(desc(suppliers.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(res, { items: rows.map(formatSupplier), page, limit, total }, 200);
}

export async function selectSuppliers(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: suppliers.id, name: suppliers.name })
    .from(suppliers)
    .orderBy(suppliers.name);
  return SuccessResponse(res, rows, 200);
}

export async function getSupplierById(req: Request, res: Response) {
  const [row] = await req.db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Supplier not found");
  return SuccessResponse(res, formatSupplier(row), 200);
}

export async function createSupplier(req: Request, res: Response) {
  const db = req.db;
  const { name, phone, companyName, email, address, city_id, debit, credit } = req.body;
  if (city_id) {
    const [cityExists] = await db.select({ id: cities.id }).from(cities).where(eq(cities.id, city_id)).limit(1);
    if (!cityExists) throw new NotFound("City not found");
  }
  const id = randomUUID();
  await db.insert(suppliers).values({
    id,
    name,
    phone,
    company_name: companyName ?? null,
    email: email ?? null,
    address: address ?? null,
    city_id: city_id ?? null,
    debit: toDecimalStr(toNum(debit, 0), 2),
    credit: toDecimalStr(toNum(credit, 0), 2),
  });
  const [created] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
  return SuccessResponse(res, formatSupplier(created), 201);
}

export async function updateSupplier(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
  if (!existing) throw new NotFound("Supplier not found");

  const { name, phone, companyName, email, address, city_id } = req.body;
  if (city_id !== undefined && city_id !== null) {
    const [cityExists] = await db.select({ id: cities.id }).from(cities).where(eq(cities.id, city_id)).limit(1);
    if (!cityExists) throw new NotFound("City not found");
  }
  const updateData: Partial<typeof suppliers.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (phone !== undefined) updateData.phone = phone;
  if (companyName !== undefined) updateData.company_name = companyName;
  if (email !== undefined) updateData.email = email;
  if (address !== undefined) updateData.address = address;
  if (city_id !== undefined) updateData.city_id = city_id;

  if (Object.keys(updateData).length > 0) {
    await db.update(suppliers).set(updateData).where(eq(suppliers.id, id));
  }
  const [updated] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
  return SuccessResponse(res, formatSupplier(updated), 200);
}

export async function deleteSupplier(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
  if (!existing) throw new NotFound("Supplier not found");

  const [p] = await db
    .select({ id: purchases.id })
    .from(purchases)
    .where(eq(purchases.supplier_id, id))
    .limit(1);
  if (p) throw new ConflictError("Cannot delete supplier with existing purchases");

  await db.delete(suppliers).where(eq(suppliers.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
