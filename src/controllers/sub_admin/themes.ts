import { Request, Response } from "express";
import { and, eq } from "drizzle-orm";
import { centralDb } from "../../models/tenantDb";
import { centralThemes } from "../../models/central/themes";
import { theme } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";

// 1. Fetch active themes from Central Schema
export async function getCentralThemes(_req: Request, res: Response) {
  const list = await centralDb
    .select({
      id: centralThemes.id,
      name: centralThemes.name,
      status: centralThemes.status,
      createdAt: centralThemes.createdAt,
      updatedAt: centralThemes.updatedAt,
    })
    .from(centralThemes)
    .where(eq(centralThemes.status, true));

  return SuccessResponse(res, { themes: list }, 200);
}

// 2. Fetch tenant's selected theme
export async function getTheme(req: Request, res: Response) {
  const db = req.db;
  const rows = await db.select().from(theme).limit(1);

  return SuccessResponse(res, { theme: rows[0] || null }, 200);
}

// 3. Select / Update tenant's theme (must exist & be active in central themes)
export async function upsertTheme(req: Request, res: Response) {
  const db = req.db;
  const trimmedName = String(req.body.name).trim();

  // Validate that the theme name exists and is active in central schema
  const [centralTheme] = await centralDb
    .select({
      id: centralThemes.id,
      name: centralThemes.name,
    })
    .from(centralThemes)
    .where(and(eq(centralThemes.name, trimmedName), eq(centralThemes.status, true)))
    .limit(1);

  if (!centralTheme) {
    throw new NotFound("Theme not found in central themes");
  }

  const existing = await db.select().from(theme).limit(1);

  if (existing[0]) {
    await db
      .update(theme)
      .set({ name: centralTheme.name })
      .where(eq(theme.id, existing[0].id));

    const [updated] = await db
      .select()
      .from(theme)
      .where(eq(theme.id, existing[0].id))
      .limit(1);

    return SuccessResponse(
      res,
      {
        message: "Theme updated successfully",
        theme: updated,
      },
      200
    );
  }

  await db.insert(theme).values({
    name: centralTheme.name,
  });

  const [created] = await db.select().from(theme).limit(1);

  return SuccessResponse(
    res,
    {
      message: "Theme created successfully",
      theme: created,
    },
    201
  );
}
