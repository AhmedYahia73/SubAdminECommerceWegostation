"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveProductSizeChartId = resolveProductSizeChartId;
exports.syncSizeChartCombinations = syncSizeChartCombinations;
exports.buildSizeChartMatrix = buildSizeChartMatrix;
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const localization_1 = require("../utils/localization");
/**
 * Resolve effective size_chart_id for a product using fallback:
 * product.size_chart_id -> subCategory.size_chart_id -> category.size_chart_id
 */
async function resolveProductSizeChartId(db, refs) {
    if (refs.size_chart_id)
        return refs.size_chart_id;
    const categoryIdsToCheck = [refs.sub_category_id, refs.category_id].filter((id) => Boolean(id));
    if (categoryIdsToCheck.length === 0)
        return null;
    const catRows = await db
        .select({
        id: schema_1.categories.id,
        size_chart_id: schema_1.categories.size_chart_id,
    })
        .from(schema_1.categories)
        .where((0, drizzle_orm_1.inArray)(schema_1.categories.id, categoryIdsToCheck));
    const catMap = new Map(catRows.map((c) => [c.id, c.size_chart_id]));
    if (refs.sub_category_id && catMap.get(refs.sub_category_id)) {
        return catMap.get(refs.sub_category_id) ?? null;
    }
    if (refs.category_id && catMap.get(refs.category_id)) {
        return catMap.get(refs.category_id) ?? null;
    }
    return null;
}
/**
 * Replace all combination cells for a given size chart inside a DB transaction or connection.
 */
async function syncSizeChartCombinations(db, sizeChartId, combinations) {
    await db
        .delete(schema_1.sizeChartCombinations)
        .where((0, drizzle_orm_1.eq)(schema_1.sizeChartCombinations.size_chart_id, sizeChartId));
    if (combinations.length === 0)
        return;
    // Deduplicate by (size_value_id, measurement_point_id) to respect uq_size_chart_cell
    const dedupedMap = new Map();
    for (const item of combinations) {
        dedupedMap.set(`${item.size_value_id}:${item.measurement_point_id}`, item);
    }
    const rowsToInsert = Array.from(dedupedMap.values()).map((item) => ({
        size_chart_id: sizeChartId,
        size_value_id: item.size_value_id,
        measurement_point_id: item.measurement_point_id,
        cm_value: item.cm_value ?? null,
        inch_value: item.inch_value ?? null,
    }));
    await db.insert(schema_1.sizeChartCombinations).values(rowsToInsert);
}
/**
 * Build structured size chart matrix (columns = measurement_points, rows = size values).
 */
async function buildSizeChartMatrix(db, sizeChartId, options) {
    const [chart] = await db
        .select()
        .from(schema_1.sizeCharts)
        .where((0, drizzle_orm_1.eq)(schema_1.sizeCharts.id, sizeChartId))
        .limit(1);
    if (!chart)
        return null;
    const comboRows = await db
        .select({
        size_value_id: schema_1.sizeChartCombinations.size_value_id,
        size_name: schema_1.values.name,
        measurement_point_id: schema_1.sizeChartCombinations.measurement_point_id,
        mp_name: schema_1.measurementPoints.name,
        cm_value: schema_1.sizeChartCombinations.cm_value,
        inch_value: schema_1.sizeChartCombinations.inch_value,
    })
        .from(schema_1.sizeChartCombinations)
        .innerJoin(schema_1.values, (0, drizzle_orm_1.eq)(schema_1.sizeChartCombinations.size_value_id, schema_1.values.id))
        .innerJoin(schema_1.measurementPoints, (0, drizzle_orm_1.eq)(schema_1.sizeChartCombinations.measurement_point_id, schema_1.measurementPoints.id))
        .where((0, drizzle_orm_1.eq)(schema_1.sizeChartCombinations.size_chart_id, sizeChartId));
    const lang = options?.lang;
    const availableSet = options?.availableValueIds;
    const onlyAvailable = Boolean(options?.onlyAvailable);
    const mpMap = new Map();
    const rowMap = new Map();
    for (const row of comboRows) {
        if (!mpMap.has(row.measurement_point_id)) {
            mpMap.set(row.measurement_point_id, {
                id: row.measurement_point_id,
                name: (0, localization_1.getLocalizedText)(row.mp_name, lang),
            });
        }
        const isAvailable = availableSet ? availableSet.has(row.size_value_id) : true;
        if (onlyAvailable && availableSet && !isAvailable) {
            continue;
        }
        if (!rowMap.has(row.size_value_id)) {
            rowMap.set(row.size_value_id, {
                size: {
                    id: row.size_value_id,
                    name: (0, localization_1.getLocalizedText)(row.size_name, lang),
                },
                is_available: isAvailable,
                measurements: {},
            });
        }
        rowMap.get(row.size_value_id).measurements[row.measurement_point_id] = {
            cm: row.cm_value,
            inch: row.inch_value,
        };
    }
    const parsedImages = (0, localization_1.parseJsonIfNeeded)(chart.images);
    const imagesArray = Array.isArray(parsedImages) ? parsedImages : [];
    const base = {
        id: chart.id,
        name: options?.rawMultilingual
            ? (0, localization_1.parseJsonIfNeeded)(chart.name)
            : (0, localization_1.getLocalizedText)(chart.name, lang),
        ...(options?.rawMultilingual
            ? { localized_name: (0, localization_1.getLocalizedText)(chart.name, lang) }
            : {}),
        description: options?.rawMultilingual
            ? chart.description
                ? (0, localization_1.parseJsonIfNeeded)(chart.description)
                : null
            : chart.description
                ? (0, localization_1.getLocalizedText)(chart.description, lang)
                : null,
        images: imagesArray,
        fit_type: chart.fit_type,
        stretch_type: chart.stretch_type,
        has_inches: chart.has_inches,
        has_cm: chart.has_cm,
        measurement_points: Array.from(mpMap.values()),
        rows: Array.from(rowMap.values()),
    };
    return base;
}
