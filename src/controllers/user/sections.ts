import { Request, Response } from "express";
import { asc, eq, sql } from "drizzle-orm";
import { sections } from "../../models/schema";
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

function parseSectionSettings(rawSettings: string | null | undefined): Record<string, any> | null {
  if (!rawSettings) return null;
  if (typeof rawSettings === "object" && !Array.isArray(rawSettings)) return rawSettings;
  try {
    const parsed = JSON.parse(rawSettings);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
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
      theme_name: sections.theme_name,
      type: sections.type,
      order: sections.order,
      settings: sections.settings,
      data: sections.data,
      status: sections.status,
    })
    .from(sections)
    .where(whereClause)
    .orderBy(asc(sections.order), asc(sections.createdAt))
    .limit(limit)
    .offset(offset);

  const formatted = rows.map((row) => {
    const data = parseSectionData(row.data);
    const firstItem = data[0] && typeof data[0] === "object" ? data[0] : {};
    const settings =
      parseSectionSettings(row.settings) ??
      (firstItem._settings && typeof firstItem._settings === "object"
        ? firstItem._settings
        : { full_width: false, theme_variant: "default" });

    return {
      id: row.id,
      name: row.name,
      theme_name: row.theme_name,
      type: row.type ?? firstItem._section_type ?? "custom",
      order: row.order ?? firstItem._order ?? 1,
      settings,
      data,
      status: row.status,
    };
  });

  return SuccessResponse(
    res,
    {
      sections: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}
