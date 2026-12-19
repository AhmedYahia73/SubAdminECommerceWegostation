import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { desc, eq, like, sql } from "drizzle-orm";
import { cashiers, shifts } from "../../models/schema";
import { ConflictError, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination } from "../../services/pos/helpers";

function toHHMM(raw: unknown): string {
  const s = String(raw || "");
  return s.length >= 5 ? s.slice(0, 5) : s;
}

function formatShift(row: typeof shifts.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    startTime: toHHMM(row.start_time),
    maxStartTime: toHHMM(row.max_start_time),
    endTime: toHHMM(row.end_time),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listShifts(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search ? like(shifts.name, `%${search}%`) : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(shifts)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(shifts)
    .where(whereClause)
    .orderBy(desc(shifts.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(res, { items: rows.map(formatShift), page, limit, total }, 200);
}

export async function selectShifts(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: shifts.id, name: shifts.name })
    .from(shifts)
    .where(eq(shifts.status, "active"))
    .orderBy(shifts.name);
  return SuccessResponse(res, rows, 200);
}

export async function getShiftById(req: Request, res: Response) {
  const [row] = await req.db.select().from(shifts).where(eq(shifts.id, req.params.id)).limit(1);
  if (!row) throw new NotFound("Shift not found");
  return SuccessResponse(res, formatShift(row), 200);
}

export async function createShift(req: Request, res: Response) {
  const db = req.db;
  const { name, startTime, maxStartTime, endTime, status } = req.body;
  const id = randomUUID();
  await db.insert(shifts).values({
    id,
    name,
    start_time: `${startTime}:00`,
    max_start_time: `${maxStartTime}:00`,
    end_time: `${endTime}:00`,
    status,
  });
  const [created] = await db.select().from(shifts).where(eq(shifts.id, id)).limit(1);
  return SuccessResponse(res, formatShift(created), 201);
}

export async function updateShift(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(shifts).where(eq(shifts.id, id)).limit(1);
  if (!existing) throw new NotFound("Shift not found");

  const updateData: Partial<typeof shifts.$inferInsert> = {};
  if (req.body.name !== undefined) updateData.name = req.body.name;
  if (req.body.startTime !== undefined) updateData.start_time = `${req.body.startTime}:00`;
  if (req.body.maxStartTime !== undefined) updateData.max_start_time = `${req.body.maxStartTime}:00`;
  if (req.body.endTime !== undefined) updateData.end_time = `${req.body.endTime}:00`;
  if (req.body.status !== undefined) updateData.status = req.body.status;

  if (Object.keys(updateData).length > 0) {
    await db.update(shifts).set(updateData).where(eq(shifts.id, id));
  }
  const [updated] = await db.select().from(shifts).where(eq(shifts.id, id)).limit(1);
  return SuccessResponse(res, formatShift(updated), 200);
}

export async function deleteShift(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db.select().from(shifts).where(eq(shifts.id, id)).limit(1);
  if (!existing) throw new NotFound("Shift not found");

  const [c] = await db
    .select({ id: cashiers.id })
    .from(cashiers)
    .where(eq(cashiers.shift_id, id))
    .limit(1);
  if (c) throw new ConflictError("Cannot delete shift assigned to a cashier");

  await db.delete(shifts).where(eq(shifts.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
