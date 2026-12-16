import { Request, Response } from "express";
import { zones, cities } from "../../models/schema";
import { eq, inArray, sql } from "drizzle-orm";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildJsonSearchCondition, extractSearchTerm } from "../../utils/search";
import { extractLang, getLocalizedText, getSelectionName, parseJsonIfNeeded } from "../../utils/localization";
import {
  deleteZonesWithDependencies,
  shouldDeleteChildren,
} from "../../services/cascadeDeleteService";

export async function getAllZones(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);
  const whereCondition = buildJsonSearchCondition([zones.name, cities.name], search);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(zones)
    .leftJoin(cities, eq(zones.city_id, cities.id))
    .where(whereCondition);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: zones.id,
      name: zones.name,
      city_id: zones.city_id,
      city_name: cities.name,
      price: zones.price,
      status: zones.status,
      createdAt: zones.createdAt,
      updatedAt: zones.updatedAt,
    })
    .from(zones)
    .leftJoin(cities, eq(zones.city_id, cities.id))
    .where(whereCondition)
    .limit(limit)
    .offset(offset);

  const formatted = list.map((item) => ({
    ...item,
    price: Number(item.price),
    name: parseJsonIfNeeded(item.name),
    city_name: getLocalizedText(item.city_name, lang),
  }));

  return SuccessResponse(
    res,
    {
      zones: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getZoneLists(req: Request, res: Response) {
  const db = req.db;
  const lang = extractLang(req);

  const citiesRaw = await db
    .select({
      id: cities.id,
      name: cities.name,
    })
    .from(cities)
    .where(eq(cities.status, true));

  const citiesList = citiesRaw.map((c) => ({
    id: c.id,
    name: getLocalizedText(c.name, lang),
  }));

  return SuccessResponse(res, { cities: citiesList }, 200);
}

export async function getZonesSelection(req: Request, res: Response) {
  const db = req.db;
  const list = await db
    .select({
      id: zones.id,
      name: zones.name,
      city_id: zones.city_id,
      price: zones.price,
    })
    .from(zones)
    .where(eq(zones.status, true));

  const formatted = list.map((item) => ({
    id: item.id,
    name: getSelectionName(item.name),
    city_id: item.city_id,
    price: Number(item.price),
  }));

  return SuccessResponse(res, { zones: formatted }, 200);
}

export async function getZoneById(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;

  const row = await db.select().from(zones).where(eq(zones.id, id)).limit(1);
  if (!row[0]) throw new NotFound("Zone not found");

  return SuccessResponse(
    res,
    {
      zone: {
        ...row[0],
        price: Number(row[0].price),
        name: parseJsonIfNeeded(row[0].name),
      },
    },
    200
  );
}

export async function createZone(req: Request, res: Response) {
  const db = req.db;
  const { name, city_id, price, status } = req.body;

  const cityExists = await db.select({ id: cities.id }).from(cities).where(eq(cities.id, city_id)).limit(1);
  if (!cityExists[0]) throw new NotFound("City not found");

  await db.insert(zones).values({
    name,
    city_id,
    price: Number(price).toFixed(2),
    status: status !== undefined ? status : true,
  });

  return SuccessResponse(res, { message: "Zone created successfully" }, 201);
}

export async function updateZone(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const { name, city_id, price, status } = req.body;

  const existing = await db.select().from(zones).where(eq(zones.id, id)).limit(1);
  if (!existing[0]) throw new NotFound("Zone not found");

  if (city_id) {
    const cityExists = await db.select({ id: cities.id }).from(cities).where(eq(cities.id, city_id)).limit(1);
    if (!cityExists[0]) throw new NotFound("City not found");
  }

  const updateData: Partial<typeof zones.$inferInsert> = {};
  if (name !== undefined) updateData.name = name;
  if (city_id !== undefined) updateData.city_id = city_id;
  if (price !== undefined) updateData.price = Number(price).toFixed(2);
  if (status !== undefined) updateData.status = status;

  if (Object.keys(updateData).length > 0) {
    await db.update(zones).set(updateData).where(eq(zones.id, id));
  }

  return SuccessResponse(res, { message: "Zone updated successfully" }, 200);
}

export async function deleteZone(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const deleteChildren = shouldDeleteChildren(req);

  const deletedCount = await deleteZonesWithDependencies(db, [id], deleteChildren);
  if (deletedCount === 0) throw new NotFound("Zone not found");

  return SuccessResponse(res, { message: "Zone deleted successfully" }, 200);
}

export async function bulkDeleteZones(req: Request, res: Response) {
  const db = req.db;
  const { ids } = req.body as { ids: string[] };
  const deleteChildren = shouldDeleteChildren(req);

  const deletedCount = await deleteZonesWithDependencies(db, ids, deleteChildren);
  if (deletedCount === 0) {
    return SuccessResponse(res, { message: "No matching zones found", deletedCount: 0 }, 200);
  }

  return SuccessResponse(
    res,
    {
      message: `${deletedCount} zone(s) deleted successfully`,
      deletedCount,
    },
    200
  );
}
