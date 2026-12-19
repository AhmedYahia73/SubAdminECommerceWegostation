import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { desc, eq, inArray, like, sql } from "drizzle-orm";
import { customerGroups, customers } from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getListPagination } from "../../services/pos/helpers";

async function formatGroup(db: Request["db"], row: typeof customerGroups.$inferSelect) {
  const members = await db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers)
    .where(eq(customers.group_id, row.id));
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    customers: members,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function syncGroupMembers(db: Request["db"], groupId: string, customerIds: string[]) {
  const uniqueIds = Array.from(new Set(customerIds));
  if (uniqueIds.length > 0) {
    const found = await db
      .select({ id: customers.id })
      .from(customers)
      .where(inArray(customers.id, uniqueIds));
    if (found.length !== uniqueIds.length) {
      throw new BadRequest("One or more customerIds do not exist in this store");
    }
  }
  await db.update(customers).set({ group_id: null }).where(eq(customers.group_id, groupId));
  if (uniqueIds.length > 0) {
    await db.update(customers).set({ group_id: groupId }).where(inArray(customers.id, uniqueIds));
  }
}

export async function listCustomerGroups(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset, search } = getListPagination(req);
  const whereClause = search ? like(customerGroups.name, `%${search}%`) : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`count(*)` })
    .from(customerGroups)
    .where(whereClause);
  const total = Number(countRow?.total || 0);

  const rows = await db
    .select()
    .from(customerGroups)
    .where(whereClause)
    .orderBy(desc(customerGroups.createdAt))
    .limit(limit)
    .offset(offset);

  const items = await Promise.all(rows.map((r) => formatGroup(db, r)));
  return SuccessResponse(res, { items, page, limit, total }, 200);
}

export async function selectCustomerGroups(req: Request, res: Response) {
  const rows = await req.db
    .select({ id: customerGroups.id, name: customerGroups.name })
    .from(customerGroups)
    .where(eq(customerGroups.status, "active"))
    .orderBy(customerGroups.name);
  return SuccessResponse(res, rows, 200);
}

export async function getCustomerGroupById(req: Request, res: Response) {
  const db = req.db;
  const [row] = await db
    .select()
    .from(customerGroups)
    .where(eq(customerGroups.id, req.params.id))
    .limit(1);
  if (!row) throw new NotFound("Customer group not found");
  return SuccessResponse(res, await formatGroup(db, row), 200);
}

export async function createCustomerGroup(req: Request, res: Response) {
  const db = req.db;
  const { name, status, customerIds = [] } = req.body;
  const id = randomUUID();
  await db.insert(customerGroups).values({ id, name, status });
  if (customerIds.length > 0) {
    await syncGroupMembers(db, id, customerIds);
  }
  const [created] = await db
    .select()
    .from(customerGroups)
    .where(eq(customerGroups.id, id))
    .limit(1);
  return SuccessResponse(res, await formatGroup(db, created), 201);
}

export async function updateCustomerGroup(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(customerGroups)
    .where(eq(customerGroups.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Customer group not found");

  const { name, status, customerIds } = req.body;
  const updateData: Partial<typeof customerGroups.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (status !== undefined) updateData.status = status;
  if (Object.keys(updateData).length > 0) {
    await db.update(customerGroups).set(updateData).where(eq(customerGroups.id, id));
  }
  if (customerIds !== undefined) {
    await syncGroupMembers(db, id, customerIds);
  }

  const [updated] = await db
    .select()
    .from(customerGroups)
    .where(eq(customerGroups.id, id))
    .limit(1);
  return SuccessResponse(res, await formatGroup(db, updated), 200);
}

export async function deleteCustomerGroup(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const [existing] = await db
    .select()
    .from(customerGroups)
    .where(eq(customerGroups.id, id))
    .limit(1);
  if (!existing) throw new NotFound("Customer group not found");

  await db.update(customers).set({ group_id: null }).where(eq(customers.group_id, id));
  await db.delete(customerGroups).where(eq(customerGroups.id, id));
  return SuccessResponse(res, { deleted: true }, 200);
}
