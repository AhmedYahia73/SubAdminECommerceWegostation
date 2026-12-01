import { Request, Response } from "express";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { contacts } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";

// 1. Fetch Contacts (Paginated, newest first, without message)
export async function getAllContacts(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db.select({ total: sql<number>`count(*)` }).from(contacts);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: contacts.id,
      f_name: contacts.f_name,
      l_name: contacts.l_name,
      phone: contacts.phone,
      email: contacts.email,
      title: contacts.title,
      createdAt: contacts.createdAt,
      updatedAt: contacts.updatedAt,
    })
    .from(contacts)
    .orderBy(desc(contacts.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      contacts: list,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Fetch Single Contact by ID (includes message)
export async function getContactById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const [contact] = await db
    .select()
    .from(contacts)
    .where(eq(contacts.id, id))
    .limit(1);

  if (!contact) throw new NotFound("Contact not found");

  return SuccessResponse(res, { contact }, 200);
}

// 3. Delete single contact by ID
export async function deleteContact(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const [existing] = await db
    .select({ id: contacts.id })
    .from(contacts)
    .where(eq(contacts.id, id))
    .limit(1);

  if (!existing) throw new NotFound("Contact not found");

  await db.delete(contacts).where(eq(contacts.id, id));

  return SuccessResponse(res, { message: "Contact deleted successfully" }, 200);
}

// 4. Delete contacts (specific ids if provided, or all contacts)
export async function deleteContacts(req: Request, res: Response) {
  const db = req.db;
  const ids = (req.body as { ids?: string[] } | undefined)?.ids;

  if (Array.isArray(ids) && ids.length > 0) {
    const existing = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(inArray(contacts.id, ids));

    if (existing.length === 0) {
      return SuccessResponse(res, { message: "No matching contacts found", deletedCount: 0 }, 200);
    }

    await db.delete(contacts).where(inArray(contacts.id, ids));
    return SuccessResponse(
      res,
      {
        message: `${existing.length} contact(s) deleted successfully`,
        deletedCount: existing.length,
      },
      200
    );
  }

  await db.delete(contacts);
  return SuccessResponse(res, { message: "All contacts deleted successfully" }, 200);
}
