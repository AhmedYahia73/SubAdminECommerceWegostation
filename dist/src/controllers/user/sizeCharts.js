"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserProductSizeChart = getUserProductSizeChart;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pricing_1 = require("../../utils/pricing");
const sizeChartService_1 = require("../../services/sizeChartService");
/**
 * Lazy-loaded endpoint: returns the full size chart matrix for a product
 * only when the user opens the Size Guide modal/drawer.
 */
async function getUserProductSizeChart(req, res) {
    const db = req.db;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const onlyAvailable = req.query.only_available === "true";
    const [p] = await db
        .select({
        id: schema_1.products.id,
        category_id: schema_1.products.category_id,
        sub_category_id: schema_1.products.sub_category_id,
        size_chart_id: schema_1.products.size_chart_id,
    })
        .from(schema_1.products)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.products.id, id), (0, drizzle_orm_1.eq)(schema_1.products.published, true)))
        .limit(1);
    if (!p)
        throw new Errors_1.NotFound("Product not found");
    const effectiveSizeChartId = await (0, sizeChartService_1.resolveProductSizeChartId)(db, p);
    if (!effectiveSizeChartId) {
        return (0, response_1.SuccessResponse)(res, { size_chart: null }, 200);
    }
    const variantRows = await db
        .select({ value_ids: schema_1.productValues.value_ids })
        .from(schema_1.productValues)
        .where((0, drizzle_orm_1.eq)(schema_1.productValues.product_id, id));
    const availableValueIds = variantRows.length > 0
        ? new Set(variantRows.flatMap((v) => (0, pricing_1.parseValueIds)(v.value_ids)))
        : undefined;
    const sizeChart = await (0, sizeChartService_1.buildSizeChartMatrix)(db, effectiveSizeChartId, {
        lang,
        availableValueIds,
        onlyAvailable,
    });
    return (0, response_1.SuccessResponse)(res, { size_chart: sizeChart }, 200);
}
