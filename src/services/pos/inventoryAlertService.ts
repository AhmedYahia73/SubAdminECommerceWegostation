import { randomUUID } from "crypto";
import cron from "node-cron";
import { and, desc, eq, gt, inArray, isNotNull, isNull, or } from "drizzle-orm";
import type { Request } from "express";
import {
  branches,
  notifications,
  products,
  productStock,
  purchaseLines,
  purchases,
  warehouses,
} from "../../models/schema";
import { centralDb } from "../../models/centralDb";
import { users } from "../../models/central/users";
import { getTenantDb } from "../../models/tenantDb";
import { emitNewNotification } from "../../utils/socket";
import { getLocalizedText } from "../../utils/localization";
import { extractLocalizedName, round3, toNum } from "./helpers";
import { resolveVariantsByProductIds } from "./variantService";
import {
  getConnectedBranchIdsForWarehouse,
  getConnectedWarehouseIdsForBranch,
} from "./costService";

function toStartOfUtcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function parseIsoDateToUtcMs(raw: Date | string): number | null {
  if (!raw) return null;
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return toStartOfUtcDay(raw);
  }
  const s = String(raw).trim().slice(0, 10);
  const parts = s.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function formatDateYmd(raw: Date | string): string {
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  return String(raw).trim().slice(0, 10);
}

async function createAndEmitNotification(
  db: Request["db"],
  subdomain: string | undefined,
  params: {
    type: "low_stock" | "expiry_warning" | "expired";
    dedupeKey: string;
    onlyDedupeUnread?: boolean;
    body: string;
    meta: Record<string, unknown>;
  }
): Promise<boolean> {
  const dedupeConds = [eq(notifications.dedupe_key, params.dedupeKey)];
  if (params.onlyDedupeUnread) {
    dedupeConds.push(eq(notifications.is_read, false));
  }

  const [existing] = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(...dedupeConds))
    .limit(1);

  if (existing) return false;

  const id = randomUUID();
  const now = new Date();
  await db.insert(notifications).values({
    id,
    type: params.type,
    dedupe_key: params.dedupeKey,
    body: params.body,
    meta: params.meta,
    is_read: false,
  });

  if (subdomain) {
    emitNewNotification(subdomain, {
      id,
      type: params.type,
      body: params.body,
      meta: params.meta,
      is_read: false,
      createdAt: now,
    });
  }
  return true;
}

/**
 * Real-time low-stock check (`stock <= products.alert_stock`).
 * Called whenever branch or warehouse stock changes.
 */
export async function checkAndNotifyLowStock(
  db: Request["db"],
  subdomain: string | undefined,
  params: {
    productId: string;
    productValueId: string | null;
    branchId: string | null;
    warehouseId: string | null;
    newQty: number;
  }
): Promise<void> {
  try {
    const { productId, productValueId, branchId, warehouseId, newQty } = params;
    const locationType: "branch" | "warehouse" = branchId ? "branch" : "warehouse";
    const locationId = branchId || warehouseId;
    if (!locationId) return;

    const [prod] = await db
      .select({
        id: products.id,
        name: products.name,
        alert_stock: products.alert_stock,
      })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);

    if (!prod) return;
    const alertStock = toNum(prod.alert_stock, 0);
    if (alertStock <= 0) return;

    const dedupeKey = `low_stock:${locationType}:${locationId}:${productId}:${productValueId ?? "base"}`;

    if (newQty > alertStock) {
      // Stock recovered above threshold — mark any unread low-stock alert as read so future drops notify again
      await db
        .update(notifications)
        .set({ is_read: true })
        .where(and(eq(notifications.dedupe_key, dedupeKey), eq(notifications.is_read, false)));
      return;
    }

    const [locRow, variantLookup] = await Promise.all([
      locationType === "branch"
        ? db.select({ name: branches.name }).from(branches).where(eq(branches.id, locationId)).limit(1)
        : db.select({ name: warehouses.name }).from(warehouses).where(eq(warehouses.id, locationId)).limit(1),
      productValueId
        ? resolveVariantsByProductIds(db, [productId])
        : Promise.resolve({ byVariantId: new Map(), byProductId: new Map() }),
    ]);

    const productName = extractLocalizedName(prod.name).name;
    const locationName = locRow[0]?.name ?? locationId;
    const variantInfo = productValueId ? variantLookup.byVariantId.get(productValueId) : undefined;
    const attrs = variantInfo?.attributes ?? [];
    const variantLabel =
      attrs.length > 0
        ? ` (${attrs.map((a: { name: string; value: { name: string } }) => `${a.name}: ${a.value.name}`).join(", ")})`
        : "";
    const locLabel = locationType === "branch" ? "Branch" : "Warehouse";

    const body = `Low stock alert: "${productName}"${variantLabel} in ${locLabel} "${locationName}" has ${round3(newQty)} left (threshold: ${alertStock}).`;

    await createAndEmitNotification(db, subdomain, {
      type: "low_stock",
      dedupeKey,
      onlyDedupeUnread: true,
      body,
      meta: {
        productId,
        productName,
        productValueId: productValueId ?? null,
        attributes: attrs,
        locationType,
        locationId,
        locationName,
        currentStock: round3(newQty),
        alertStock,
      },
    });
  } catch (err) {
    console.error("[InventoryAlert] Low-stock check error:", err);
  }
}

export interface ExpiryBatchAlert {
  status: "expired" | "expiry_warning";
  productId: string;
  productName: string;
  productValueId: string | null;
  attributes: Array<{
    id: string;
    name: string;
    nameAr: string;
    value: { id: string; name: string; nameAr: string };
  }>;
  locationType: "branch" | "warehouse";
  locationId: string;
  locationName: string;
  currentStock: number;
  affectedQty: number;
  expiryDate: string;
  daysRemaining: number;
  alertExpiryDays: number;
  purchaseLineId: string;
  purchaseReference: string;
}

/**
 * Evaluates expiry alerts for a single location + product (+ optional variant),
 * walking backwards from newest purchases across the location & its connected warehouse/branches
 * (same scope as costService.ts) until `currentStock` is covered.
 */
async function evaluateStockRowExpiry(
  db: Request["db"],
  params: {
    locationType: "branch" | "warehouse";
    locationId: string;
    locationName: string;
    productId: string;
    productName: string;
    productValueId: string | null;
    attributes: ExpiryBatchAlert["attributes"];
    currentStock: number;
    alertExpiryDays: number;
    todayMs: number;
  }
): Promise<ExpiryBatchAlert[]> {
  const {
    locationType,
    locationId,
    locationName,
    productId,
    productName,
    productValueId,
    attributes,
    currentStock,
    alertExpiryDays,
    todayMs,
  } = params;

  if (currentStock <= 0) return [];

  const branchIds =
    locationType === "warehouse"
      ? await getConnectedBranchIdsForWarehouse(db, locationId)
      : [locationId];
  const warehouseIds =
    locationType === "warehouse"
      ? [locationId]
      : await getConnectedWarehouseIdsForBranch(db, locationId);

  const locFilters = [];
  if (branchIds.length > 0) locFilters.push(inArray(purchases.branch_id, branchIds));
  if (warehouseIds.length > 0) locFilters.push(inArray(purchases.warehouse_id, warehouseIds));
  if (locFilters.length === 0) return [];

  const lineRows = await db
    .select({
      lineId: purchaseLines.id,
      quantity: purchaseLines.quantity,
      expiryDate: purchaseLines.expiry_date,
      reference: purchases.reference,
      purchaseCreatedAt: purchases.createdAt,
      lineCreatedAt: purchaseLines.createdAt,
    })
    .from(purchaseLines)
    .innerJoin(purchases, eq(purchaseLines.purchase_id, purchases.id))
    .where(
      and(
        eq(purchaseLines.product_id, productId),
        productValueId
          ? eq(purchaseLines.product_value_id, productValueId)
          : isNull(purchaseLines.product_value_id),
        or(...locFilters)!
      )
    )
    .orderBy(desc(purchases.createdAt), desc(purchaseLines.createdAt));

  let remaining = currentStock;
  const alerts: ExpiryBatchAlert[] = [];

  for (const line of lineRows) {
    if (remaining <= 0) break;
    const lineQty = toNum(line.quantity, 0);
    if (lineQty <= 0) continue;

    const takenQty = round3(Math.min(remaining, lineQty));
    remaining = round3(remaining - takenQty);

    if (!line.expiryDate) continue;
    const expMs = parseIsoDateToUtcMs(line.expiryDate);
    if (expMs === null) continue;

    const daysRemaining = Math.ceil((expMs - todayMs) / 86_400_000);
    if (daysRemaining <= alertExpiryDays) {
      alerts.push({
        status: daysRemaining <= 0 ? "expired" : "expiry_warning",
        productId,
        productName,
        productValueId,
        attributes,
        locationType,
        locationId,
        locationName,
        currentStock: round3(currentStock),
        affectedQty: takenQty,
        expiryDate: formatDateYmd(line.expiryDate),
        daysRemaining,
        alertExpiryDays,
        purchaseLineId: line.lineId,
        purchaseReference: line.reference,
      });
    }
  }

  return alerts;
}

/**
 * Scans a tenant's stock for expiry alerts (optionally filtered to specific productIds),
 * persists deduplicated notifications, and emits real-time Socket.IO events to admin.
 */
export async function scanTenantExpiryAlerts(
  db: Request["db"],
  subdomain: string | undefined,
  options?: { productIds?: string[] }
): Promise<ExpiryBatchAlert[]> {
  const prodConds = [isNotNull(products.alert_expiry_date_by_days)];
  if (options?.productIds && options.productIds.length > 0) {
    prodConds.push(inArray(products.id, options.productIds));
  }

  const prodRows = await db
    .select({
      id: products.id,
      name: products.name,
      alert_expiry_date_by_days: products.alert_expiry_date_by_days,
    })
    .from(products)
    .where(and(...prodConds));

  if (prodRows.length === 0) return [];
  const prodIds = prodRows.map((p) => p.id);
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  const [stockRows, branchRows, whRows, variantLookup] = await Promise.all([
    db
      .select()
      .from(productStock)
      .where(and(inArray(productStock.product_id, prodIds), gt(productStock.quantity, "0.000"))),
    db.select({ id: branches.id, name: branches.name }).from(branches),
    db.select({ id: warehouses.id, name: warehouses.name }).from(warehouses),
    resolveVariantsByProductIds(db, prodIds),
  ]);

  const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
  const whMap = new Map(whRows.map((w) => [w.id, w.name]));
  const todayMs = toStartOfUtcDay(new Date());

  const allAlerts: ExpiryBatchAlert[] = [];

  for (const s of stockRows) {
    const prod = prodMap.get(s.product_id);
    if (!prod || prod.alert_expiry_date_by_days === null) continue;

    const locationType: "branch" | "warehouse" = s.branch_id ? "branch" : "warehouse";
    const locationId = s.branch_id || s.warehouse_id;
    if (!locationId) continue;

    const locationName =
      locationType === "branch"
        ? (branchMap.get(locationId) ?? locationId)
        : (whMap.get(locationId) ?? locationId);

    const variantInfo = s.product_value_id
      ? variantLookup.byVariantId.get(s.product_value_id)
      : undefined;

    const rowAlerts = await evaluateStockRowExpiry(db, {
      locationType,
      locationId,
      locationName,
      productId: prod.id,
      productName: extractLocalizedName(prod.name).name,
      productValueId: s.product_value_id ?? null,
      attributes: variantInfo?.attributes ?? [],
      currentStock: toNum(s.quantity, 0),
      alertExpiryDays: Number(prod.alert_expiry_date_by_days),
      todayMs,
    });

    for (const alert of rowAlerts) {
      allAlerts.push(alert);
      const dedupeKey = `${alert.status}:${alert.locationType}:${alert.locationId}:${alert.productId}:${alert.productValueId ?? "base"}:${alert.purchaseLineId}`;
      const locLabel = alert.locationType === "branch" ? "Branch" : "Warehouse";
      const varLabel =
        alert.attributes.length > 0
          ? ` (${alert.attributes.map((a) => `${a.name}: ${a.value.name}`).join(", ")})`
          : "";
      const body =
        alert.status === "expired"
          ? `Expired product alert: "${alert.productName}"${varLabel} in ${locLabel} "${alert.locationName}" — ${alert.affectedQty} unit(s) expired on ${alert.expiryDate} (Purchase #${alert.purchaseReference}).`
          : `Expiry warning: "${alert.productName}"${varLabel} in ${locLabel} "${alert.locationName}" — ${alert.affectedQty} unit(s) expire in ${alert.daysRemaining} day(s) on ${alert.expiryDate} (Purchase #${alert.purchaseReference}).`;

      await createAndEmitNotification(db, subdomain, {
        type: alert.status,
        dedupeKey,
        onlyDedupeUnread: false,
        body,
        meta: alert as unknown as Record<string, unknown>,
      });
    }
  }

  return allAlerts;
}

/**
 * Live summary endpoint data for `GET /api/sub_admin/alerts/inventory`.
 * Computes current low-stock rows (`stock <= alert_stock`) and expiry alerts across all branches & warehouses.
 */
export async function getLiveInventoryAlerts(db: Request["db"], lang?: string) {
  const [allProds, stockRows, branchRows, whRows] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        alert_stock: products.alert_stock,
        alert_expiry_date_by_days: products.alert_expiry_date_by_days,
      })
      .from(products),
    db.select().from(productStock),
    db.select({ id: branches.id, name: branches.name }).from(branches),
    db.select({ id: warehouses.id, name: warehouses.name }).from(warehouses),
  ]);

  const prodIds = allProds.map((p) => p.id);
  const variantLookup = await resolveVariantsByProductIds(db, prodIds);
  const prodMap = new Map(allProds.map((p) => [p.id, p]));
  const branchMap = new Map(branchRows.map((b) => [b.id, b.name]));
  const whMap = new Map(whRows.map((w) => [w.id, w.name]));
  const todayMs = toStartOfUtcDay(new Date());

  const lowStock: Array<Record<string, unknown>> = [];
  const expiryAlerts: ExpiryBatchAlert[] = [];

  for (const s of stockRows) {
    const prod = prodMap.get(s.product_id);
    if (!prod) continue;

    const locationType: "branch" | "warehouse" = s.branch_id ? "branch" : "warehouse";
    const locationId = s.branch_id || s.warehouse_id;
    if (!locationId) continue;

    const locationName =
      locationType === "branch"
        ? (branchMap.get(locationId) ?? locationId)
        : (whMap.get(locationId) ?? locationId);
    const productName =
      (lang ? getLocalizedText(prod.name, lang) : null) || extractLocalizedName(prod.name).name;
    const qty = round3(toNum(s.quantity, 0));
    const alertStock = toNum(prod.alert_stock, 0);
    const variantInfo = s.product_value_id
      ? variantLookup.byVariantId.get(s.product_value_id)
      : undefined;
    const attrs = variantInfo?.attributes ?? [];

    if (alertStock > 0 && qty <= alertStock) {
      lowStock.push({
        productId: prod.id,
        productName,
        productValueId: s.product_value_id ?? null,
        attributes: attrs,
        locationType,
        locationId,
        locationName,
        currentStock: qty,
        alertStock,
      });
    }

    if (prod.alert_expiry_date_by_days !== null && qty > 0) {
      const rowExp = await evaluateStockRowExpiry(db, {
        locationType,
        locationId,
        locationName,
        productId: prod.id,
        productName,
        productValueId: s.product_value_id ?? null,
        attributes: attrs,
        currentStock: qty,
        alertExpiryDays: Number(prod.alert_expiry_date_by_days),
        todayMs,
      });
      expiryAlerts.push(...rowExp);
    }
  }

  return {
    lowStockCount: lowStock.length,
    expiryAlertsCount: expiryAlerts.length,
    lowStock,
    expiryAlerts,
  };
}

let cronStarted = false;

/**
 * Starts the 6-hour background cron job (`0 *\/6 * * *`) scanning all tenants for expiry alerts.
 */
export function initInventoryAlertCron(): void {
  if (cronStarted) return;
  cronStarted = true;

  cron.schedule("0 */6 * * *", async () => {
    try {
      const tenantUsers = await centralDb
        .select({ subdomain: users.subdomain })
        .from(users)
        .where(isNotNull(users.subdomain));

      for (const u of tenantUsers) {
        const sub = u.subdomain?.trim().toLowerCase();
        if (!sub) continue;
        try {
          const db = getTenantDb(sub);
          await scanTenantExpiryAlerts(db, sub);
        } catch (err) {
          console.error(`[InventoryAlertCron] Failed for tenant "${sub}":`, err);
        }
      }
    } catch (err) {
      console.error("[InventoryAlertCron] Failed to list tenants:", err);
    }
  });

  console.log("⏰ [InventoryAlertCron] Scheduled expiry alerts scan every 6 hours (0 */6 * * *)");
}
