import { Request, Response } from "express";
import { and, eq, or, sql, SQL } from "drizzle-orm";
import { sections } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

function parseSectionData(rawData: string | null | undefined): any[] {
  if (!rawData) return [];
  if (Array.isArray(rawData)) return rawData;
  try {
    const parsed = JSON.parse(rawData);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeInputArray(input: unknown): any[] {
  if (Array.isArray(input)) return input;
  if (typeof input === "string") {
    try {
      const parsed = JSON.parse(input);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function formatSection(row: typeof sections.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    data: parseSectionData(row.data),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// 1. Fetch All Sections (Paginated, with optional ?name= or ?status= filters)
export async function getAllSections(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);
  const nameFilter = typeof req.query.name === "string" ? req.query.name.trim() : undefined;
  const statusFilter =
    typeof req.query.status === "string"
      ? req.query.status === "true" || req.query.status === "1"
      : undefined;

  const conditions: SQL[] = [];
  if (nameFilter) {
    conditions.push(eq(sections.name, nameFilter));
  }
  if (statusFilter !== undefined) {
    conditions.push(eq(sections.status, statusFilter));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(sections)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select()
    .from(sections)
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      sections: rows.map(formatSection),
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Fetch Single Section by ID or Name
export async function getSectionByIdentifier(req: Request, res: Response) {
  const db = req.db;
  const { identifier } = req.params;

  const [row] = await db
    .select()
    .from(sections)
    .where(or(eq(sections.id, identifier), eq(sections.name, identifier)))
    .limit(1);

  if (!row) {
    throw new NotFound("Section not found");
  }

  return SuccessResponse(res, { section: formatSection(row) }, 200);
}

// 3. Create or Update Section by Name (Upsert)
export async function upsertSection(req: Request, res: Response) {
  const db = req.db;
  const trimmedName = String(req.body.name).trim();
  const { data, status } = req.body;

  const [existing] = await db
    .select()
    .from(sections)
    .where(eq(sections.name, trimmedName))
    .limit(1);

  if (existing) {
    const updateData: Partial<typeof sections.$inferInsert> = {};

    if (data !== undefined) {
      updateData.data = JSON.stringify(normalizeInputArray(data));
    }
    if (status !== undefined) {
      updateData.status = typeof status === "string" ? status === "true" || status === "1" : Boolean(status);
    }

    if (Object.keys(updateData).length > 0) {
      await db.update(sections).set(updateData).where(eq(sections.id, existing.id));
    }

    const [updated] = await db
      .select()
      .from(sections)
      .where(eq(sections.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Section updated successfully",
        section: formatSection(updated),
      },
      200
    );
  }

  const parsedStatus =
    status !== undefined
      ? typeof status === "string"
        ? status === "true" || status === "1"
        : Boolean(status)
      : true;

  await db.insert(sections).values({
    name: trimmedName,
    data: JSON.stringify(data !== undefined ? normalizeInputArray(data) : []),
    status: parsedStatus,
  });

  const [created] = await db
    .select()
    .from(sections)
    .where(eq(sections.name, trimmedName))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Section created successfully",
      section: formatSection(created),
    },
    201
  );
}
