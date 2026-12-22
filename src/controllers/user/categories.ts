import { Request, Response } from "express";
import { and, asc, eq, sql, SQL } from "drizzle-orm";
import { categories } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";
import { getLocalizedText, extractLang } from "../../utils/localization";
import { getPaginationParams, buildPaginationMeta } from "../../utils/pagination";
import { buildJsonSearchCondition, extractSearchTerm } from "../../utils/search";

async function fetchUserCategories(req: Request, res: Response, featuredOnly: boolean) {
  const db = req.db;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);
  const search = extractSearchTerm(req);

  const conditions: SQL[] = [];
  if (featuredOnly) conditions.push(eq(categories.featured, true));
  const searchCondition = buildJsonSearchCondition([categories.name], search);
  if (searchCondition) conditions.push(searchCondition);
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(categories)
    .where(whereClause);
  const total = Number(countResult?.total || 0);

  const list = await db
    .select({
      id: categories.id,
      name: categories.name,
      category_id: categories.category_id,
      order_number: categories.order_number,
      banner: categories.banner,
      cover_image: categories.cover_image,
    })
    .from(categories)
    .where(whereClause)
    .orderBy(asc(categories.order_number))
    .limit(limit)
    .offset(offset);

  const formatted = list.map((item) => ({
    id: item.id,
    name: getLocalizedText(item.name, lang),
    category_id: item.category_id,
    order_number: item.order_number,
    banner: item.banner,
    cover_image: item.cover_image,
  }));

  return SuccessResponse(
    res,
    {
      categories: formatted,
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

export async function getUserCategories(req: Request, res: Response) {
  return fetchUserCategories(req, res, false);
}

export async function getUserFeaturedCategories(req: Request, res: Response) {
  return fetchUserCategories(req, res, true);
}
