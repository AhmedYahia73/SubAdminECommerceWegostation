import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { and, desc, eq, gte, inArray, isNotNull, isNull, like, lte, ne, or, sql } from "drizzle-orm";
import {
  cashiers,
  cashierShiftCashiers,
  cashierShifts,
  expenses,
  pointsOfSale,
  shifts,
} from "../../models/schema";
import { BadRequest, ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { deleteImage, uploadImage } from "../../services/imageService";
import { getListPagination, parseDateRange, toNum } from "../../services/pos/helpers";

function parseDocImages(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : raw.trim() ? [raw.trim()] : [];
    } catch {
      return raw.trim() ? [raw.trim()] : [];
    }
  }
  return [];
}

async function formatCashier(db: Request["db"], row: typeof cashiers.$inferSelect) {
  let posName: string | null = null;
  if (row.current_point_of_sale_id) {
    const [pos] = await db
      .select({ name: pointsOfSale.name })
      .from(pointsOfSale)
      .where(eq(pointsOfSale.id, row.current_point_of_sale_id))
      .limit(1);
    posName = pos?.name ?? null;
  }

  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    docImage: parseDocImages(row.doc_images),
    shiftId: row.shift_id ?? null,
    isManager: Boolean(row.is_manager),
    reportAccess: row.report_access,
    status: row.status,
    pointOfSaleId: row.current_point_of_sale_id ?? null,
    pointOfSaleName: posName,
    cashierShiftId: row.current_cashier_shift_id ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function extractUploadedDocImages(req: Request): Promise<string[]> {
  const urls: string[] = [];
  const files = Array.isArray(req.files)
    ? req.files
    : req.file
      ? [req.file]
      : [];

  for (const file of files) {
    const u = await uploadImage(req, file, "uploads");
    if (u) urls.push(u);
  }
  if (req.body.docImage !== undefined && req.body.docImage !== null) {
    const existingList = parseDocImages(req.body.docImage);
    urls.push(...existingList);
  }
  return Array.from(new Set(urls));
}

export async function listCashiers(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search
    ? or(like(cashiers.name, `%${search}%`), like(cashiers.phone, `%${search}%`))
    : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(cashiers)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(cashiers)
    .where(whereClause)
    .orderBy(desc(cashiers.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatCashier(db, r)));
  return SuccessResponse(res, { items, page, limit, total }, 200);
}

export async function selectCashiers(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: cashiers.id, name: cashiers.name })
    .from(cashiers)
    .where(eq(cashiers.status, "active"))
    .orderBy(cashiers.name);
  return SuccessResponse(res, rows, 200);
}

export async function getCashierById(req: Request, res: Response) {
  const db = req.db;
  const [row] = await db.select().from(cashiers).where(eq(cashiers.id, req.params.id)).limit(1);
  if (!row) throw new NotFound("Cashier not found");
  return SuccessResponse(res, await formatCashier(db, row), 200);
}

export async function createCashier(req: Request, res: Response) {
  const db = req.db;
  const { name, phone, password, shiftId = null, isManager, reportAccess, status = "active" } =
    req.body;

  const [dup] = await db
    .select({ id: cashiers.id })
    .from(cashiers)
    .where(eq(cashiers.phone, phone))
    .limit(1);
  if (dup) throw new ConflictError("Phone number is already taken");

  if (shiftId) {
    const [sh] = await db.select().from(shifts).where(eq(shifts.id, shiftId)).limit(1);
    if (!sh || sh.status !== "active") throw new BadRequest("Assigned shift must exist and be active");
  }

  const docUrls = await extractUploadedDocImages(req);
  const hashedPassword = await bcrypt.hash(password, 10);
  const id = randomUUID();

  await db.insert(cashiers).values({
    id,
    name,
    phone,
    password: hashedPassword,
    doc_images: docUrls,
    shift_id: shiftId,
    is_manager: Boolean(isManager),
    report_access: reportAccess,
    status,
  });

  const [created] = await db.select().from(cashiers).where(eq(cashiers.id, id)).limit(1);
  return SuccessResponse(res, await formatCashier(db, created), 201);
}

export async function updateCashier(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(cashiers).where(eq(cashiers.id, id)).limit(1);
  if (!existing) throw new NotFound("Cashier not found");

  const updateData: Partial<typeof cashiers.$inferInsert> = {};
  if (req.body.name !== undefined) updateData.name = req.body.name;
  if (req.body.phone !== undefined) {
    const [dup] = await db
      .select({ id: cashiers.id })
      .from(cashiers)
      .where(and(eq(cashiers.phone, req.body.phone), ne(cashiers.id, id)))
      .limit(1);
    if (dup) throw new ConflictError("Phone number is already taken");
    updateData.phone = req.body.phone;
  }
  if (req.body.password !== undefined) {
    updateData.password = await bcrypt.hash(req.body.password, 10);
  }
  if (req.body.shiftId !== undefined) {
    if (req.body.shiftId) {
      const [sh] = await db
        .select()
        .from(shifts)
        .where(eq(shifts.id, req.body.shiftId))
        .limit(1);
      if (!sh || sh.status !== "active") {
        throw new BadRequest("Assigned shift must exist and be active");
      }
    }
    updateData.shift_id = req.body.shiftId;
  }
  if (req.body.isManager !== undefined) updateData.is_manager = Boolean(req.body.isManager);
  if (req.body.reportAccess !== undefined) updateData.report_access = req.body.reportAccess;
  if (req.body.status !== undefined) updateData.status = req.body.status;

  const hasFiles = (Array.isArray(req.files) && req.files.length > 0) || Boolean(req.file);
  if (hasFiles || req.body.docImage !== undefined) {
    const oldUrls = parseDocImages(existing.doc_images);
    const nextUrls = await extractUploadedDocImages(req);
    const removed = oldUrls.filter((u) => !nextUrls.includes(u));
    for (const u of removed) await deleteImage(u);
    updateData.doc_images = nextUrls;
  }

  if (Object.keys(updateData).length > 0) {
    await db.update(cashiers).set(updateData).where(eq(cashiers.id, id));
  }

  const [updated] = await db.select().from(cashiers).where(eq(cashiers.id, id)).limit(1);
  return SuccessResponse(res, await formatCashier(db, updated), 200);
}

export async function deleteCashier(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(cashiers).where(eq(cashiers.id, id)).limit(1);
  if (!existing) throw new NotFound("Cashier not found");

  const [[shiftRow], [expRow]] = await Promise.all([
    db
      .select({ id: cashierShiftCashiers.id })
      .from(cashierShiftCashiers)
      .where(eq(cashierShiftCashiers.cashier_id, id))
      .limit(1),
    db.select({ id: expenses.id }).from(expenses).where(eq(expenses.cashier_id, id)).limit(1),
  ]);
  if (shiftRow || expRow) {
    throw new ConflictError("Cannot delete cashier with shift history or expenses");
  }

  for (const url of parseDocImages(existing.doc_images)) {
    await deleteImage(url);
  }
  await db.delete(cashiers).where(eq(cashiers.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}

export async function logoutCashier(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(cashiers).where(eq(cashiers.id, id)).limit(1);
  if (!existing) throw new NotFound("Cashier not found");

  // Keep left_at as null so the cashier remains on the open shift history and
  // resumes (continueShift: true) on next login to close their drawer.
  await db
    .update(cashiers)
    .set({
      current_point_of_sale_id: null,
      current_cashier_shift_id: null,
      token_version: sql`${cashiers.token_version} + 1`,
    })
    .where(eq(cashiers.id, id));

  const [updated] = await db.select().from(cashiers).where(eq(cashiers.id, id)).limit(1);
  return SuccessResponse(res, await formatCashier(db, updated), 200);
}

async function queryCashierShifts(req: Request, forcedCashierId?: string) {
  const db = req.db;
  const { page, limit, offset } = getListPagination(req);
  const cashierId = forcedCashierId || (req.query.cashierId as string | undefined);
  const pointOfSaleId = req.query.pointOfSaleId as string | undefined;
  const shiftId = req.query.shiftId as string | undefined;
  const openParam = req.query.open as string | undefined;
  const { start, end } = parseDateRange(req.query.dateFrom, req.query.dateTo);

  const conditions = [];
  if (pointOfSaleId) conditions.push(eq(cashierShifts.point_of_sale_id, pointOfSaleId));
  if (shiftId) conditions.push(eq(cashierShifts.shift_id, shiftId));
  if (openParam === "true") conditions.push(isNull(cashierShifts.end_time));
  if (openParam === "false") conditions.push(isNotNull(cashierShifts.end_time));
  if (start) conditions.push(gte(cashierShifts.start_time, start));
  if (end) conditions.push(lte(cashierShifts.start_time, end));

  if (cashierId) {
    const joined = await db
      .select({ csid: cashierShiftCashiers.cashier_shift_id })
      .from(cashierShiftCashiers)
      .where(eq(cashierShiftCashiers.cashier_id, cashierId));
    if (joined.length === 0) return { items: [], page, limit, total: 0 };
    conditions.push(inArray(cashierShifts.id, joined.map((j) => j.csid)));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(cashierShifts)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(cashierShifts)
    .where(whereClause)
    .orderBy(desc(cashierShifts.start_time))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(
    rows.map(async (r) => {
      const members = await db
        .select()
        .from(cashierShiftCashiers)
        .where(eq(cashierShiftCashiers.cashier_shift_id, r.id));
      return {
        id: r.id,
        pointOfSaleId: r.point_of_sale_id,
        pointOfSaleName: r.point_of_sale_name,
        shiftId: r.shift_id ?? null,
        shiftName: r.shift_name ?? null,
        startTime: r.start_time,
        endTime: r.end_time ?? null,
        cashiers: members.map((m) => ({
          cashierId: m.cashier_id,
          cashierName: m.cashier_name,
          startedAt: m.joined_at,
          endedAt: m.left_at ?? null,
          startingBalance: toNum(m.starting_balance, 0),
          returnsBalance: toNum(m.returns_balance, 0),
          expensesBalance: toNum(m.expenses_balance, 0),
          balance: m.balance !== null ? toNum(m.balance) : null,
          cashCollected: m.cash_collected !== null ? toNum(m.cash_collected) : null,
          cashGap: m.cash_gap !== null ? toNum(m.cash_gap) : null,
        })),
        startingBalance: toNum(r.starting_balance, 0),
        returnsBalance: toNum(r.returns_balance, 0),
        expensesBalance: toNum(r.expenses_balance, 0),
        balance: r.balance !== null ? toNum(r.balance) : null,
        cashCollected: r.cash_collected !== null ? toNum(r.cash_collected) : null,
        cashGap: r.cash_gap !== null ? toNum(r.cash_gap) : null,
        closedBy: r.closed_by ?? null,
      };
    })
  );

  return { items, page, limit, total };
}

export async function getCashierShiftsByCashier(req: Request, res: Response) {
  const [exists] = await req.db
    .select({ id: cashiers.id })
    .from(cashiers)
    .where(eq(cashiers.id, req.params.id))
    .limit(1);
  if (!exists) throw new NotFound("Cashier not found");
  return SuccessResponse(res, await queryCashierShifts(req, req.params.id), 200);
}

export async function listAllCashierShifts(req: Request, res: Response) {
  return SuccessResponse(res, await queryCashierShifts(req), 200);
}

export async function selectCashierShifts(req: Request, res: Response) {
  const rows = await req.db
    .select({
      id: cashierShifts.id,
      shiftName: cashierShifts.shift_name,
      startTime: cashierShifts.start_time,
      pointOfSaleName: cashierShifts.point_of_sale_name,
    })
    .from(cashierShifts)
    .orderBy(desc(cashierShifts.start_time));

  const items = rows.map((r) => {
    const startIso = r.startTime instanceof Date ? r.startTime.toISOString() : String(r.startTime);
    const labelPrefix = r.shiftName ? `${r.shiftName} - ` : "";
    return {
      id: r.id,
      name: `${labelPrefix}${startIso}`,
      startTime: r.startTime,
      pointOfSaleName: r.pointOfSaleName,
    };
  });
  return SuccessResponse(res, items, 200);
}
