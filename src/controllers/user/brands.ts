import { Request, Response } from "express";
import { eq, sql } from "drizzle-orm";
import { brands } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

async function fetchUserBrands(req: Request, res: Response, featuredOnly: boolean) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);
  const whereClause = featuredOnly ? eq(brands.featured, true) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(brands)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: brands.id,
      name: brands.name,
      logo: brands.logo,
    })
    .from(brands)
    .where(whereClause)
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      brands: list,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getUserBrands(req: Request, res: Response) {
  return fetchUserBrands(req, res, false);
}

export async function getUserFeaturedBrands(req: Request, res: Response) {
  return fetchUserBrands(req, res, true);
}
