import { Request, Response } from "express";
import { eq, inArray, sql } from "drizzle-orm";
import { measurementPoints } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, parseJsonIfNeeded } from "../../utils/localization";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

export async function getAllMeasurementPoints(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db.select({ total: sql<number>`count(*)` }).from(measurementPoints);
  const total = Number(countResult?.total || 0);

  const list = await db.select().from(measurementPoints).limit(limit).offset(offset);
  const formatted = list.map((item) => ({
    ...item,
    name: getLocalizedText(item.name, lang),
    names: parseJsonIfNeeded(item.name),
  }));

  return SuccessResponse(
    res,
    {
      measurement_points: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getMeasurementPointsSelection(req: Request, res: Response) {
  const db = req.db;
  const lang = req.query.lang as string | undefined;

  const list = await db
    .select({
      id: measurementPoints.id,
      name: measurementPoints.name,
    })
    .from(measurementPoints);

  const formatted = list.map((item) => ({
    id: item.id,
    name: getLocalizedText(item.name, lang),
  }));

  return SuccessResponse(res, { measurement_points: formatted }, 200);
}

export async function getMeasurementPointById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = req.query.lang as string | undefined;

  const [row] = await db.select().from(measurementPoints).where(eq(measurementPoints.id, id)).limit(1);
  if (!row) throw new NotFound("Measurement point not found");

  return SuccessResponse(
    res,
    {
      measurement_point: {
        ...row,
        name: parseJsonIfNeeded(row.name),
        localized_name: getLocalizedText(row.name, lang),
      },
    },
    200
  );
}

export async function createMeasurementPoint(req: Request, res: Response) {
  const db = req.db;
  const { name } = req.body;

  await db.insert(measurementPoints).values({ name });

  return SuccessResponse(res, { message: "Measurement point created successfully" }, 201);
}

export async function updateMeasurementPoint(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name } = req.body;

  const [existing] = await db.select().from(measurementPoints).where(eq(measurementPoints.id, id)).limit(1);
  if (!existing) throw new NotFound("Measurement point not found");

  if (name !== undefined) {
    await db.update(measurementPoints).set({ name }).where(eq(measurementPoints.id, id));
  }

  return SuccessResponse(res, { message: "Measurement point updated successfully" }, 200);
}

export async function deleteMeasurementPoint(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const [existing] = await db.select().from(measurementPoints).where(eq(measurementPoints.id, id)).limit(1);
  if (!existing) throw new NotFound("Measurement point not found");

  await db.delete(measurementPoints).where(eq(measurementPoints.id, id));

  return SuccessResponse(res, { message: "Measurement point deleted successfully" }, 200);
}

export async function bulkDeleteMeasurementPoints(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };

  await db.delete(measurementPoints).where(inArray(measurementPoints.id, ids));

  return SuccessResponse(res, { message: "Measurement points deleted successfully" }, 200);
}
