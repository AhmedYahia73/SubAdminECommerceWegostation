import { Request, Response } from "express";
import { sql } from "drizzle-orm";
import { brands } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";

export async function getUserBrands(req: Request, res: Response) {
  const db = req.db;
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db.select({ total: sql<number>`count(*)` }).from(brands);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: brands.id,
      name: brands.name,
      logo: brands.logo,
    })
    .from(brands)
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
