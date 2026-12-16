import { Request, Response } from "express";
import { cities } from "../../models/schema";
import { eq, inArray, sql } from "drizzle-orm";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildJsonSearchCondition, extractSearchTerm } from "../../utils/search";
import { getSelectionName, parseJsonIfNeeded } from "../../utils/localization";
import {
  deleteCitiesWithDependencies,
  shouldDeleteChildren,
} from "../../services/cascadeDeleteService";

export async function getAllCities(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);
  const whereCondition = buildJsonSearchCondition([cities.name], search);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(cities)
    .where(whereCondition);
  const total = Number(countResult?.total || 0);

  const list = await db.select().from(cities).where(whereCondition).limit(limit).offset(offset);
  const formatted = list.map((item) => ({
    ...item,
    name: parseJsonIfNeeded(item.name),
  }));

  return SuccessResponse(
    res,
    {
      cities: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getCitiesSelection(req: Request, res: Response) {
  const db = req.db;
  const list = await db
    .select({
      id: cities.id,
      name: cities.name,
    })
    .from(cities)
    .where(eq(cities.status, true));

  const formatted = list.map((item) => ({
    id: item.id,
    name: getSelectionName(item.name),
  }));

  return SuccessResponse(res, { cities: formatted }, 200);
}

export async function getCityById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const row = await db.select().from(cities).where(eq(cities.id, id)).limit(1);
  if (!row[0]) throw new NotFound("City not found");

  return SuccessResponse(
    res,
    {
      city: {
        ...row[0],
        name: parseJsonIfNeeded(row[0].name),
      },
    },
    200
  );
}

export async function createCity(req: Request, res: Response) {
  const db = req.db;
  const { name, status } = req.body;

  await db.insert(cities).values({
    name,
    status: status !== undefined ? status : true,
  });

  return SuccessResponse(res, { message: "City created successfully" }, 201);
}

export async function updateCity(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name, status } = req.body;

  const existing = await db.select().from(cities).where(eq(cities.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("City not found");

  const updateData: Partial<typeof cities.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (status !== undefined) updateData.status = status;

  if (Object.keys(updateData).length > 0) {
    await db.update(cities).set(updateData).where(eq(cities.id, id));
  }

  return SuccessResponse(res, { message: "City updated successfully" }, 200);
}

export async function deleteCity(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const deleteChildren = shouldDeleteChildren(req);

  const deletedCount = await deleteCitiesWithDependencies(db, [id], deleteChildren);
  if (deletedCount === 0) throw new NotFound("City not found");

  return SuccessResponse(res, { message: "City deleted successfully" }, 200);
}

export async function bulkDeleteCities(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };
  const deleteChildren = shouldDeleteChildren(req);

  const deletedCount = await deleteCitiesWithDependencies(db, ids, deleteChildren);
  if (deletedCount === 0) {
    return SuccessResponse(res, { message: "No matching cities found", deletedCount: 0 }, 200);
  }

  return SuccessResponse(
    res,
    {
      message: `${deletedCount} city(ies) deleted successfully`,
      deletedCount,
    },
    200
  );
}
