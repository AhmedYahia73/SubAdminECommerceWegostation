import { Request, Response } from "express";
import { customLabels } from "../../models/schema";
import { eq, inArray, sql } from "drizzle-orm";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildJsonSearchCondition, extractSearchTerm } from "../../utils/search";

export async function getAllCustomLabels(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);
  const whereCondition = buildJsonSearchCondition([customLabels.name], search);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(customLabels)
    .where(whereCondition);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select()
    .from(customLabels)
    .where(whereCondition)
    .limit(limit)
    .offset(offset);
  const formatted = list.map((item) => ({
    ...item,
    name: getLocalizedText(item.name, lang),
    names: parseJsonIfNeeded(item.name),
  }));

  return SuccessResponse(
    res,
    {
      custom_labels: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getCustomLabelsSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const list = await db
    .select({
      id: customLabels.id,
      name: customLabels.name,
    })
    .from(customLabels)
    .where(eq(customLabels.status, true));

  const formatted = list.map((item) => ({
    id: item.id,
    name: getLocalizedText(item.name, lang),
  }));

  return SuccessResponse(res, { custom_labels: formatted }, 200);
}

export async function getCustomLabelById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const row = await db.select().from(customLabels).where(eq(customLabels.id, id)).limit(1);
  if (!row[0]) throw new NotFound("Custom label not found");

  const custom_label = {
    ...row[0],
    name: parseJsonIfNeeded(row[0].name),
    localized_name: getLocalizedText(row[0].name, lang),
  };

  return SuccessResponse(res, { custom_label }, 200);
}

export async function createCustomLabel(req: Request, res: Response) {
  const db = req.db;
  const { name, status } = req.body;

  await db.insert(customLabels).values({
    name,
    status: status !== undefined ? status : true,
  });

  return SuccessResponse(res, { message: "Custom label created successfully" }, 201);
}

export async function updateCustomLabel(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name, status } = req.body;

  const existing = await db.select().from(customLabels).where(eq(customLabels.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Custom label not found");

  const updateData: Partial<typeof customLabels.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (status !== undefined) updateData.status = status;

  if (Object.keys(updateData).length > 0) {
    await db.update(customLabels).set(updateData).where(eq(customLabels.id, id));
  }

  return SuccessResponse(res, { message: "Custom label updated successfully" }, 200);
}

export async function deleteCustomLabel(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const existing = await db.select().from(customLabels).where(eq(customLabels.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Custom label not found");

  await db.delete(customLabels).where(eq(customLabels.id, id));
  return SuccessResponse(res, { message: "Custom label deleted successfully" }, 200);
}

export async function bulkDeleteCustomLabels(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const existing = await db
    .select({ id: customLabels.id })
    .from(customLabels)
    .where(inArray(customLabels.id, ids));

  if (existing.length === 0) throw new NotFound("No custom labels found for the provided IDs");

  await db.delete(customLabels).where(inArray(customLabels.id, ids));
  return SuccessResponse(
    res,
    { message: "Custom labels deleted successfully", deletedCount: existing.length },
    200
  );
}
