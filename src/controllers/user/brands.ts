import { Request, Response } from "express";
import { and, eq, sql, SQL } from "drizzle-orm";
import { brands } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildTextSearchCondition, extractSearchTerm } from "../../utils/search";

async function fetchUserBrands(req: Request, res: Response, featuredOnly: boolean) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);

  const conditions: SQL[] = [];
  if (featuredOnly) conditions.push(eq(brands.featured, true));
  const searchCondition = buildTextSearchCondition([brands.name], search);
  if (searchCondition) conditions.push(searchCondition);
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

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
