import { Request, Response } from "express";
import { eq, sql } from "drizzle-orm";
import { sections } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

function parseSectionData(rawData: string | null | undefined): unknown[] {
  if (!rawData) return [];
  if (Array.isArray(rawData)) return rawData;
  try {
    const parsed = JSON.parse(rawData);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function getUserSections(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);

  const whereClause = eq(sections.status, true);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(sections)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: sections.id,
      name: sections.name,
      data: sections.data,
      status: sections.status,
    })
    .from(sections)
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  const formatted = rows.map((row) => ({
    id: row.id,
    name: row.name,
    data: parseSectionData(row.data),
    status: row.status,
  }));

  return SuccessResponse(
    res,
    {
      sections: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}
