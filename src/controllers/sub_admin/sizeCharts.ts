import { Request, Response } from "express";
import { randomUUID } from "crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { attributes, measurementPoints, sizeCharts, values } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { uploadImage, deleteImage } from "../../services/imageService";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildJsonSearchCondition, extractSearchTerm } from "../../utils/search";
import {
  buildSizeChartMatrix,
  SizeChartCombinationInput,
  syncSizeChartCombinations,
} from "../../services/sizeChartService";

const FIT_TYPES = ["slim", "regular", "relaxed", "oversized"] as const;
const STRETCH_TYPES = ["no_stretch", "slight_stretch", "medium_stretch", "high_stretch"] as const;

export async function getAllSizeCharts(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);
  const whereCondition = buildJsonSearchCondition(
    [sizeCharts.name, sizeCharts.description],
    search
  );

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(sizeCharts)
    .where(whereCondition);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select()
    .from(sizeCharts)
    .where(whereCondition)
    .limit(limit)
    .offset(offset);
  const formatted = list.map((item) => {
    const parsedImages = parseJsonIfNeeded(item.images);
    return {
      ...item,
      name: getLocalizedText(item.name, lang),
      names: parseJsonIfNeeded(item.name),
      description: item.description ? getLocalizedText(item.description, lang) : null,
      descriptions: item.description ? parseJsonIfNeeded(item.description) : null,
      images: Array.isArray(parsedImages) ? (parsedImages as string[]) : [],
    };
  });

  return SuccessResponse(
    res,
    {
      size_charts: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getSizeChartLists(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  const [mpList, attrList, valList] = await Promise.all([
    db.select({ id: measurementPoints.id, name: measurementPoints.name }).from(measurementPoints),
    db.select({ id: attributes.id, name: attributes.name }).from(attributes),
    db
      .select({ id: values.id, name: values.name, attribute_id: values.attribute_id })
      .from(values),
  ]);

  const valuesByAttr = new Map<string, Array<{ id: string; name: string }>>();
  for (const v of valList) {
    const arr = valuesByAttr.get(v.attribute_id) ?? [];
    arr.push({ id: v.id, name: getLocalizedText(v.name, lang) });
    valuesByAttr.set(v.attribute_id, arr);
  }

  return SuccessResponse(
    res,
    {
      measurement_points: mpList.map((mp) => ({
        id: mp.id,
        name: getLocalizedText(mp.name, lang),
      })),
      attributes: attrList.map((attr) => ({
        id: attr.id,
        name: getLocalizedText(attr.name, lang),
        values: valuesByAttr.get(attr.id) ?? [],
      })),
      fit_types: FIT_TYPES,
      stretch_types: STRETCH_TYPES,
    },
    200
  );
}

export async function getSizeChartsSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  const list = await db
    .select({ id: sizeCharts.id, name: sizeCharts.name })
    .from(sizeCharts);

  return SuccessResponse(
    res,
    {
      size_charts: list.map((item) => ({
        id: item.id,
        name: getLocalizedText(item.name, lang),
      })),
    },
    200
  );
}

export async function getSizeChartById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const matrix = await buildSizeChartMatrix(db, id, {
    lang,
    rawMultilingual: true,
  });

  if (!matrix) throw new NotFound("Size chart not found");

  return SuccessResponse(res, { size_chart: matrix }, 200);
}

export async function createSizeChart(req: Request, res: Response) {
  const db = req.db;
  const {
    name,
    description,
    images,
    fit_type,
    stretch_type,
    has_inches,
    has_cm,
    combinations,
  } = req.body;

  let imageUrls: string[] = [];
  if (Array.isArray(images) && images.length > 0) {
    imageUrls = (
      await Promise.all(images.map((img: string) => uploadImage(req, img, "uploads")))
    ).filter(Boolean);
  }

  const sizeChartId = randomUUID();

  await db.transaction(async (tx) => {
    await tx.insert(sizeCharts).values({
      id: sizeChartId,
      name,
      description: description ?? null,
      images: imageUrls,
      fit_type: fit_type ?? null,
      stretch_type: stretch_type ?? null,
      has_inches: has_inches ?? false,
      has_cm: has_cm ?? true,
    });

    if (Array.isArray(combinations) && combinations.length > 0) {
      await syncSizeChartCombinations(
        tx as any,
        sizeChartId,
        combinations as SizeChartCombinationInput[]
      );
    }
  });

  return SuccessResponse(
    res,
    { message: "Size chart created successfully", id: sizeChartId },
    201
  );
}

export async function updateSizeChart(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const {
    name,
    description,
    images,
    fit_type,
    stretch_type,
    has_inches,
    has_cm,
    combinations,
  } = req.body;

  const [existing] = await db.select().from(sizeCharts).where(eq(sizeCharts.id, id)).limit(1);
  if (!existing) throw new NotFound("Size chart not found");

  const updateData: Partial<typeof sizeCharts.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (description !== undefined) updateData.description = description;
  if (fit_type !== undefined) updateData.fit_type = fit_type;
  if (stretch_type !== undefined) updateData.stretch_type = stretch_type;
  if (has_inches !== undefined) updateData.has_inches = has_inches;
  if (has_cm !== undefined) updateData.has_cm = has_cm;

  // Delete removed old images from server BEFORE saving the new list
  if (images !== undefined) {
    const parsedOld = parseJsonIfNeeded(existing.images);
    const oldImages: string[] = Array.isArray(parsedOld) ? parsedOld : [];
    const newImagesList: string[] = Array.isArray(images) ? images : [];

    for (const oldUrl of oldImages) {
      if (!newImagesList.includes(oldUrl)) {
        await deleteImage(oldUrl);
      }
    }

    updateData.images = (
      await Promise.all(newImagesList.map((img) => uploadImage(req, img, "uploads")))
    ).filter(Boolean);
  }

  await db.transaction(async (tx) => {
    if (Object.keys(updateData).length > 0) {
      await tx.update(sizeCharts).set(updateData).where(eq(sizeCharts.id, id));
    }

    if (combinations !== undefined && Array.isArray(combinations)) {
      await syncSizeChartCombinations(
        tx as any,
        id,
        combinations as SizeChartCombinationInput[]
      );
    }
  });

  return SuccessResponse(res, { message: "Size chart updated successfully" }, 200);
}

export async function deleteSizeChart(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const [existing] = await db.select().from(sizeCharts).where(eq(sizeCharts.id, id)).limit(1);
  if (!existing) throw new NotFound("Size chart not found");

  // Delete all physical images from server BEFORE deleting the DB record
  const parsedOld = parseJsonIfNeeded(existing.images);
  const oldImages: string[] = Array.isArray(parsedOld) ? parsedOld : [];
  for (const imgUrl of oldImages) {
    await deleteImage(imgUrl);
  }

  await db.delete(sizeCharts).where(eq(sizeCharts.id, id));

  return SuccessResponse(res, { message: "Size chart deleted successfully" }, 200);
}

export async function bulkDeleteSizeCharts(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  const rows = await db
    .select({ id: sizeCharts.id, images: sizeCharts.images })
    .from(sizeCharts)
    .where(inArray(sizeCharts.id, ids));

  // Delete all physical images from server BEFORE deleting the DB records
  for (const row of rows) {
    const parsedOld = parseJsonIfNeeded(row.images);
    const oldImages: string[] = Array.isArray(parsedOld) ? parsedOld : [];
    for (const imgUrl of oldImages) {
      await deleteImage(imgUrl);
    }
  }

  await db.delete(sizeCharts).where(inArray(sizeCharts.id, ids));

  return SuccessResponse(res, { message: "Size charts deleted successfully" }, 200);
}
