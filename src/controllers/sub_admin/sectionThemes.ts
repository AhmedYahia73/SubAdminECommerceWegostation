import { Request, Response } from "express";
import { and, asc, eq, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { centralDb } from "../../models/tenantDb";
import { centralSections } from "../../models/central/sections";
import { centralSectionThemes } from "../../models/central/sectionThemes";
import { sections, sectionThemes } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

/**
 * 1. Fetch active central `section_themes` by central `section_id` (Paginated)
 * - Compares tenant `sections.name === centralSections.name` AND
 *   tenant `section_themes.name === centralSectionThemes.name`
 * - Adds `status: true` if active for this tenant, else `false`
 */
export async function getSectionThemesByCentralSection(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);
  const centralSectionId = String(req.query.section_id).trim();

  const [centralSection] = await centralDb
    .select({
      id: centralSections.id,
      name: centralSections.name,
    })
    .from(centralSections)
    .where(eq(centralSections.id, centralSectionId))
    .limit(1);

  if (!centralSection) {
    throw new NotFound("Section not found in central schema");
  }

  const whereClause = and(
    eq(centralSectionThemes.section_id, centralSectionId),
    eq(centralSectionThemes.status, true)
  );

  const [countResult] = await centralDb
    .select({ total: sql<number>`count(*)` })
    .from(centralSectionThemes)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const centralThemesList = await centralDb
    .select({
      id: centralSectionThemes.id,
      name: centralSectionThemes.name,
      section_id: centralSectionThemes.section_id,
      createdAt: centralSectionThemes.createdAt,
      updatedAt: centralSectionThemes.updatedAt,
    })
    .from(centralSectionThemes)
    .where(whereClause)
    .orderBy(asc(centralSectionThemes.createdAt))
    .limit(limit)
    .offset(offset);

  // Check if tenant has a section matching central section name and a selected section_theme
  const [tenantSection] = await db
    .select({ id: sections.id, name: sections.name })
    .from(sections)
    .where(eq(sections.name, centralSection.name))
    .limit(1);

  let tenantSectionThemeName: string | null = null;
  let tenantSectionThemeData: any[] | null = null;
  if (tenantSection) {
    const [tenantSectionTheme] = await db
      .select({ name: sectionThemes.name, data: sectionThemes.data })
      .from(sectionThemes)
      .where(eq(sectionThemes.section_id, tenantSection.id))
      .limit(1);
    tenantSectionThemeName = tenantSectionTheme?.name ?? null;
    tenantSectionThemeData = tenantSectionTheme?.data ?? null;
  }

  const formatted = centralThemesList.map((item) => {
    const isActive = Boolean(
      tenantSection &&
        tenantSection.name === centralSection.name &&
        tenantSectionThemeName !== null &&
        tenantSectionThemeName === item.name
    );

    return {
      ...item,
      section_name: centralSection.name,
      data: isActive ? (tenantSectionThemeData ?? []) : null,
      status: isActive,
    };
  });

  return SuccessResponse(
    res,
    {
      section_themes: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

/**
 * 2. Activate a central `section_theme` for the tenant:
 * - Looks up `centralSectionThemes` by `section_theme_id` and its related `centralSections`
 * - Finds the tenant's `sections` row where `sections.name === centralSections.name`
 * - If tenant `section_themes` already has a row for that `section_id`, updates `name`;
 *   otherwise inserts a new `section_themes` row
 */
export async function activateSectionTheme(req: Request, res: Response) {
  const db = req.db;
  const { section_theme_id } = req.body as { section_theme_id: string };

  const [centralRow] = await centralDb
    .select({
      id: centralSectionThemes.id,
      name: centralSectionThemes.name,
      section_id: centralSectionThemes.section_id,
      section_name: centralSections.name,
    })
    .from(centralSectionThemes)
    .innerJoin(centralSections, eq(centralSectionThemes.section_id, centralSections.id))
    .where(
      and(
        eq(centralSectionThemes.id, section_theme_id),
        eq(centralSectionThemes.status, true)
      )
    )
    .limit(1);

  if (!centralRow) {
    throw new NotFound("Section theme not found in central schema");
  }

  const [tenantSection] = await db
    .select({ id: sections.id, name: sections.name })
    .from(sections)
    .where(eq(sections.name, centralRow.section_name))
    .limit(1);

  if (!tenantSection) {
    throw new NotFound(`Section "${centralRow.section_name}" not found in tenant sections`);
  }

  const [existing] = await db
    .select()
    .from(sectionThemes)
    .where(eq(sectionThemes.section_id, tenantSection.id))
    .limit(1);

  if (existing) {
    await db
      .update(sectionThemes)
      .set({ name: centralRow.name })
      .where(eq(sectionThemes.id, existing.id));

    const [updated] = await db
      .select()
      .from(sectionThemes)
      .where(eq(sectionThemes.id, existing.id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Section theme updated successfully",
        section_theme: updated,
      },
      200
    );
  }

  const newId = randomUUID();
  await db.insert(sectionThemes).values({
    id: newId,
    name: centralRow.name,
    section_id: tenantSection.id,
  });

  const [created] = await db
    .select()
    .from(sectionThemes)
    .where(eq(sectionThemes.id, newId))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Section theme activated successfully",
      section_theme: created,
    },
    201
  );
}

/**
 * 3. Delete a tenant `section_themes` record by ID
 */
export async function deleteSectionTheme(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const [existing] = await db
    .select({ id: sectionThemes.id })
    .from(sectionThemes)
    .where(eq(sectionThemes.id, id))
    .limit(1);

  if (!existing) {
    throw new NotFound("Section theme not found");
  }

  await db.delete(sectionThemes).where(eq(sectionThemes.id, id));

  return SuccessResponse(
    res,
    {
      message: "Section theme deleted successfully",
    },
    200
  );
}

/**
 * 4. Update `data` JSON array on tenant `section_themes` by `section_name` and `section_theme_name`
 */
export async function updateSectionThemeData(req: Request, res: Response) {
  const db = req.db;
  const { section_name, section_theme_name, data } = req.body as {
    section_name: string;
    section_theme_name: string;
    data: any[];
  };

  const trimmedSectionName = section_name.trim();
  const trimmedThemeName = section_theme_name.trim();

  const [tenantSection] = await db
    .select({ id: sections.id })
    .from(sections)
    .where(eq(sections.name, trimmedSectionName))
    .limit(1);

  if (!tenantSection) {
    throw new NotFound(`Section "${trimmedSectionName}" not found`);
  }

  const [tenantSectionTheme] = await db
    .select()
    .from(sectionThemes)
    .where(
      and(
        eq(sectionThemes.section_id, tenantSection.id),
        eq(sectionThemes.name, trimmedThemeName)
      )
    )
    .limit(1);

  if (!tenantSectionTheme) {
    throw new NotFound(
      `Section theme "${trimmedThemeName}" not found for section "${trimmedSectionName}"`
    );
  }

  await db
    .update(sectionThemes)
    .set({ data })
    .where(eq(sectionThemes.id, tenantSectionTheme.id));

  const [updated] = await db
    .select()
    .from(sectionThemes)
    .where(eq(sectionThemes.id, tenantSectionTheme.id))
    .limit(1);

  return SuccessResponse(
    res,
    {
      message: "Section theme data updated successfully",
      section_theme: updated,
    },
    200
  );
}
