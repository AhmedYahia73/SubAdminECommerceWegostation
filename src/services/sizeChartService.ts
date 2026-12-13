import { eq, inArray } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import {
  categories,
  measurementPoints,
  sizeChartCombinations,
  sizeCharts,
  values,
} from "../models/schema";
import { getLocalizedText, parseJsonIfNeeded } from "../utils/localization";

export interface SizeChartCombinationInput {
  size_value_id: string;
  measurement_point_id: string;
  cm_value?: string | null;
  inch_value?: string | null;
}

/**
 * Resolve effective size_chart_id for a product using fallback:
 * product.size_chart_id -> subCategory.size_chart_id -> category.size_chart_id
 */
export async function resolveProductSizeChartId(
  db: MySql2Database<typeof tenantSchema>,
  refs: {
    size_chart_id?: string | null;
    sub_category_id?: string | null;
    category_id?: string | null;
  }
): Promise<string | null> {
  if (refs.size_chart_id) return refs.size_chart_id;

  const categoryIdsToCheck = [refs.sub_category_id, refs.category_id].filter(
    (id): id is string => Boolean(id)
  );
  if (categoryIdsToCheck.length === 0) return null;

  const catRows = await db
    .select({
      id: categories.id,
      size_chart_id: categories.size_chart_id,
    })
    .from(categories)
    .where(inArray(categories.id, categoryIdsToCheck));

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
export async function syncSizeChartCombinations(
  db: MySql2Database<typeof tenantSchema>,
  sizeChartId: string,
  combinations: SizeChartCombinationInput[]
): Promise<void> {
  await db
    .delete(sizeChartCombinations)
    .where(eq(sizeChartCombinations.size_chart_id, sizeChartId));

  if (combinations.length === 0) return;

  // Deduplicate by (size_value_id, measurement_point_id) to respect uq_size_chart_cell
  const dedupedMap = new Map<string, SizeChartCombinationInput>();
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

  await db.insert(sizeChartCombinations).values(rowsToInsert);
}

/**
 * Build structured size chart matrix (columns = measurement_points, rows = size values).
 */
export async function buildSizeChartMatrix(
  db: MySql2Database<typeof tenantSchema>,
  sizeChartId: string,
  options?: {
    lang?: string;
    availableValueIds?: Set<string>;
    onlyAvailable?: boolean;
    rawMultilingual?: boolean;
  }
) {
  const [chart] = await db
    .select()
    .from(sizeCharts)
    .where(eq(sizeCharts.id, sizeChartId))
    .limit(1);

  if (!chart) return null;

  const comboRows = await db
    .select({
      size_value_id: sizeChartCombinations.size_value_id,
      size_name: values.name,
      measurement_point_id: sizeChartCombinations.measurement_point_id,
      mp_name: measurementPoints.name,
      cm_value: sizeChartCombinations.cm_value,
      inch_value: sizeChartCombinations.inch_value,
    })
    .from(sizeChartCombinations)
    .innerJoin(values, eq(sizeChartCombinations.size_value_id, values.id))
    .innerJoin(
      measurementPoints,
      eq(sizeChartCombinations.measurement_point_id, measurementPoints.id)
    )
    .where(eq(sizeChartCombinations.size_chart_id, sizeChartId));

  const lang = options?.lang;
  const availableSet = options?.availableValueIds;
  const onlyAvailable = Boolean(options?.onlyAvailable);

  const mpMap = new Map<string, { id: string; name: string }>();
  const rowMap = new Map<
    string,
    {
      size: { id: string; name: string };
      is_available: boolean;
      measurements: Record<string, { cm: string | null; inch: string | null }>;
    }
  >();

  for (const row of comboRows) {
    if (!mpMap.has(row.measurement_point_id)) {
      mpMap.set(row.measurement_point_id, {
        id: row.measurement_point_id,
        name: getLocalizedText(row.mp_name, lang),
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
          name: getLocalizedText(row.size_name, lang),
        },
        is_available: isAvailable,
        measurements: {},
      });
    }

    rowMap.get(row.size_value_id)!.measurements[row.measurement_point_id] = {
      cm: row.cm_value,
      inch: row.inch_value,
    };
  }

  const parsedImages = parseJsonIfNeeded(chart.images);
  const imagesArray = Array.isArray(parsedImages) ? (parsedImages as string[]) : [];

  const base = {
    id: chart.id,
    name: options?.rawMultilingual
      ? parseJsonIfNeeded(chart.name)
      : getLocalizedText(chart.name, lang),
    ...(options?.rawMultilingual
      ? { localized_name: getLocalizedText(chart.name, lang) }
      : {}),
    description: options?.rawMultilingual
      ? chart.description
        ? parseJsonIfNeeded(chart.description)
        : null
      : chart.description
      ? getLocalizedText(chart.description, lang)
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
