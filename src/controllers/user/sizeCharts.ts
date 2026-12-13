import { Request, Response } from "express";
import { and, eq } from "drizzle-orm";
import { products, productValues } from "../../models/schema";
import { NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang } from "../../utils/localization";
import { parseValueIds } from "../../utils/pricing";
import { buildSizeChartMatrix, resolveProductSizeChartId } from "../../services/sizeChartService";

/**
 * Lazy-loaded endpoint: returns the full size chart matrix for a product
 * only when the user opens the Size Guide modal/drawer.
 */
export async function getUserProductSizeChart(req: Request, res: Response) {
  const db = req.db;
  const { id } = req.params;
  const lang = extractLang(req);
  const onlyAvailable = req.query.only_available === "true";

  const [p] = await db
    .select({
      id: products.id,
      category_id: products.category_id,
      sub_category_id: products.sub_category_id,
      size_chart_id: products.size_chart_id,
    })
    .from(products)
    .where(and(eq(products.id, id), eq(products.published, true)))
    .limit(1);

  if (!p) throw new NotFound("Product not found");

  const effectiveSizeChartId = await resolveProductSizeChartId(db, p);
  if (!effectiveSizeChartId) {
    return SuccessResponse(res, { size_chart: null }, 200);
  }

  const variantRows = await db
    .select({ value_ids: productValues.value_ids })
    .from(productValues)
    .where(eq(productValues.product_id, id));

  const availableValueIds =
    variantRows.length > 0
      ? new Set(variantRows.flatMap((v) => parseValueIds(v.value_ids)))
      : undefined;

  const sizeChart = await buildSizeChartMatrix(db, effectiveSizeChartId, {
    lang,
    availableValueIds,
    onlyAvailable,
  });

  return SuccessResponse(res, { size_chart: sizeChart }, 200);
}
