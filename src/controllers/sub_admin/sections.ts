import { Request, Response } from "express";
import { and, asc, eq, or, sql, SQL } from "drizzle-orm";
import { centralDb } from "../../models/tenantDb";
import { centralSections } from "../../models/central/sections";
import { centralThemeSections } from "../../models/central/themeSections";
import { centralThemes } from "../../models/central/themes";
import { sections, theme } from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { getFileUrl } from "../../middlewares/upload";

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

function normalizeInputSettings(input: unknown): Record<string, any> | undefined {
  if (!input) return undefined;
  if (typeof input === "object" && !Array.isArray(input)) return input as Record<string, any>;
  if (typeof input === "string") {
    try {
      const parsed = JSON.parse(input);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Replaces `__file_<index>__` placeholders in section items with uploaded URLs from `image_<index>`.
 */
function resolveSectionDataFiles(req: Request, items: any[]): any[] {
  const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
  const fileUrlMap = new Map<string, string>();

  for (const file of files) {
    fileUrlMap.set(file.fieldname, getFileUrl(req, file));
  }

  return items.map((item) => {
    if (!item || typeof item !== "object") return item;
    const updatedItem = { ...item };

    for (const [key, val] of Object.entries(updatedItem)) {
      if (typeof val === "string") {
        const match = val.trim().match(/^__file_(\d+)__$/);
        if (match) {
          const fieldName = `image_${match[1]}`;
          const uploadedUrl = fileUrlMap.get(fieldName);
          if (uploadedUrl) {
            updatedItem[key] = uploadedUrl;
          }
        }
      }
    }

    return updatedItem;
  });
}

function formatSection(row: typeof sections.$inferSelect) {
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
    type: row.type ?? firstItem._section_type ?? "custom",
    order: row.order ?? firstItem._order ?? 1,
    settings,
    data,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// 1. Fetch All Sections from Central Schema matching Tenant's first Theme (Paginated)
export async function getAllSections(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);
  const nameFilter = typeof req.query.name === "string" ? req.query.name.trim() : undefined;

  const [tenantTheme] = await db.select().from(theme).limit(1);

  if (!tenantTheme) {
    return SuccessResponse(
      res,
      {
        sections: [],
        pagination: buildPaginationMeta(0, page, limit),
      },
      200
    );
  }

  const conditions: SQL[] = [
    eq(centralThemes.name, tenantTheme.name),
    eq(centralThemes.status, true),
    eq(centralSections.status, true),
  ];

  if (nameFilter) {
    conditions.push(eq(centralSections.name, nameFilter));
  }

  const whereClause = and(...conditions);

  const [countResult] = await centralDb
    .select({ total: sql<number>`count(*)` })
    .from(centralSections)
    .innerJoin(centralThemeSections, eq(centralSections.id, centralThemeSections.section_id))
    .innerJoin(centralThemes, eq(centralThemeSections.theme_id, centralThemes.id))
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const rows = await centralDb
    .select({
      id: centralSections.id,
      name: centralSections.name,
      theme_id: centralThemeSections.theme_id,
      theme_name: centralThemes.name,
      status: centralSections.status,
      createdAt: centralSections.createdAt,
      updatedAt: centralSections.updatedAt,
    })
    .from(centralSections)
    .innerJoin(centralThemeSections, eq(centralSections.id, centralThemeSections.section_id))
    .innerJoin(centralThemes, eq(centralThemeSections.theme_id, centralThemes.id))
    .where(whereClause)
    .orderBy(asc(centralSections.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      sections: rows,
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
  const { name, theme_name, type, order, settings, data, status } = req.body;

  const rawDataArray = data !== undefined ? resolveSectionDataFiles(req, normalizeInputArray(data)) : undefined;
  const firstItem = rawDataArray?.[0] && typeof rawDataArray[0] === "object" ? rawDataArray[0] : {};

  const resolvedType =
    type !== undefined
      ? String(type).trim() || null
      : firstItem._section_type
        ? String(firstItem._section_type).trim()
        : undefined;

  const trimmedName = name
    ? String(name).trim()
    : resolvedType
      ? resolvedType
      : "";

  if (!trimmedName) {
    throw new BadRequest("Section name or type is required");
  }

  // Get theme_name: use provided, or first theme from db, or error
  let resolvedThemeName = theme_name ? String(theme_name).trim() : undefined;
  if (!resolvedThemeName) {
    const [firstTheme] = await db.select().from(theme).limit(1);
    if (!firstTheme) {
      throw new BadRequest("No theme available. Please create a theme first.");
    }
    resolvedThemeName = firstTheme.name;
  }

  const resolvedOrder =
    order !== undefined
      ? Number(order)
      : firstItem._order !== undefined
        ? Number(firstItem._order)
        : undefined;

  const resolvedSettings =
    normalizeInputSettings(settings) ?? normalizeInputSettings(firstItem._settings);

  const [existing] = await db
    .select()
    .from(sections)
    .where(eq(sections.name, trimmedName))
    .limit(1);

  if (existing) {
    const updateData: Partial<typeof sections.$inferInsert> = {};

    if (theme_name !== undefined) {
      updateData.theme_name = resolvedThemeName;
    }
    if (resolvedType !== undefined) {
      updateData.type = resolvedType;
    }
    if (resolvedOrder !== undefined && !Number.isNaN(resolvedOrder)) {
      updateData.order = resolvedOrder;
    }
    if (resolvedSettings !== undefined) {
      updateData.settings = JSON.stringify(resolvedSettings);
    }
    if (rawDataArray !== undefined) {
      updateData.data = JSON.stringify(rawDataArray);
    }
    if (status !== undefined) {
      updateData.status =
        typeof status === "string" ? status === "true" || status === "1" : Boolean(status);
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
    theme_name: resolvedThemeName,
    type: resolvedType ?? null,
    order: resolvedOrder !== undefined && !Number.isNaN(resolvedOrder) ? resolvedOrder : 1,
    settings: resolvedSettings ? JSON.stringify(resolvedSettings) : null,
    data: JSON.stringify(rawDataArray ?? []),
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
