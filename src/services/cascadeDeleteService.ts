import { Request } from "express";
import { MySql2Database } from "drizzle-orm/mysql2";
import { inArray, or } from "drizzle-orm";
import * as tenantSchema from "../models/schema";
import {
  addresses,
  admins,
  categories,
  cities,
  orders,
  permissions,
  products,
  productValues,
  roles,
  staff,
  zones,
} from "../models/schema";
import { ConflictError } from "../Errors";
import { deleteImage } from "./imageService";
import { parseJsonIfNeeded } from "../utils/localization";

type TenantDb = MySql2Database<typeof tenantSchema>;

/**
 * Reads `delete_children` (or `delete_childreen` alias) from body or query.
 * Defaults to `false` when omitted.
 */
export function shouldDeleteChildren(req: Request): boolean {
  const raw =
    req.body?.delete_children ??
    req.body?.delete_childreen ??
    req.query?.delete_children ??
    req.query?.delete_childreen;

  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") {
    const normalized = raw.trim().toLowerCase();
    return normalized === "true" || normalized === "1";
  }
  return false;
}

async function deleteGalleryImages(gallery: unknown): Promise<void> {
  const parsed = parseJsonIfNeeded(gallery);
  if (!Array.isArray(parsed)) return;
  for (const url of parsed) {
    if (typeof url === "string" && url) {
      await deleteImage(url);
    }
  }
}

export async function deleteProductsWithDependencies(
  db: TenantDb,
  productIds: string[],
  _deleteChildren: boolean
): Promise<number> {
  if (productIds.length === 0) return 0;

  const existing = await db.select().from(products).where(inArray(products.id, productIds));
  if (existing.length === 0) return 0;

  const existingIds = existing.map((p) => p.id);

  const variants = await db
    .select()
    .from(productValues)
    .where(inArray(productValues.product_id, existingIds));

  // Delete all product, gallery, and variant files from server before DB deletion
  for (const item of existing) {
    if (item.image) await deleteImage(item.image);
    await deleteGalleryImages(item.gallery);
  }
  for (const variant of variants) {
    if (variant.image) await deleteImage(variant.image);
  }

  await db.delete(productValues).where(inArray(productValues.product_id, existingIds));
  await db.delete(products).where(inArray(products.id, existingIds));

  return existing.length;
}

export async function deleteCategoriesWithDependencies(
  db: TenantDb,
  categoryIds: string[],
  deleteChildren: boolean
): Promise<number> {
  if (categoryIds.length === 0) return 0;

  const existing = await db.select().from(categories).where(inArray(categories.id, categoryIds));
  if (existing.length === 0) return 0;

  const rootIds = existing.map((c) => c.id);

  if (!deleteChildren) {
    const [childCat, childProd] = await Promise.all([
      db
        .select({ id: categories.id })
        .from(categories)
        .where(inArray(categories.category_id, rootIds))
        .limit(1),
      db
        .select({ id: products.id })
        .from(products)
        .where(inArray(products.category_id, rootIds))
        .limit(1),
    ]);

    if (childCat.length > 0 || childProd.length > 0) {
      throw new ConflictError(
        "Cannot delete category(ies) because they have child categories or products. Pass delete_children=true to delete them."
      );
    }

    for (const item of existing) {
      if (item.banner) await deleteImage(item.banner);
      if (item.cover_image) await deleteImage(item.cover_image);
    }

    await db.delete(categories).where(inArray(categories.id, rootIds));
    return existing.length;
  }

  // Recursively gather all descendant categories
  const collectedIds = new Set<string>(rootIds);
  let frontier = [...rootIds];

  while (frontier.length > 0) {
    const children = await db
      .select({ id: categories.id })
      .from(categories)
      .where(inArray(categories.category_id, frontier));

    const nextFrontier: string[] = [];
    for (const child of children) {
      if (!collectedIds.has(child.id)) {
        collectedIds.add(child.id);
        nextFrontier.push(child.id);
      }
    }
    frontier = nextFrontier;
  }

  const allCategoryIds = Array.from(collectedIds);
  const allCategories = await db
    .select()
    .from(categories)
    .where(inArray(categories.id, allCategoryIds));

  const childProducts = await db
    .select({ id: products.id })
    .from(products)
    .where(inArray(products.category_id, allCategoryIds));

  if (childProducts.length > 0) {
    await deleteProductsWithDependencies(
      db,
      childProducts.map((p) => p.id),
      true
    );
  }

  for (const cat of allCategories) {
    if (cat.banner) await deleteImage(cat.banner);
    if (cat.cover_image) await deleteImage(cat.cover_image);
  }

  await db.delete(categories).where(inArray(categories.id, allCategoryIds));
  return existing.length;
}

export async function deleteAddressesWithDependencies(
  db: TenantDb,
  addressIds: string[],
  deleteChildren: boolean
): Promise<number> {
  if (addressIds.length === 0) return 0;

  const existing = await db.select().from(addresses).where(inArray(addresses.id, addressIds));
  if (existing.length === 0) return 0;

  const existingIds = existing.map((a) => a.id);

  const relatedOrders = await db
    .select({ id: orders.id, receipt: orders.receipt })
    .from(orders)
    .where(inArray(orders.address_id, existingIds));

  if (relatedOrders.length > 0 && !deleteChildren) {
    throw new ConflictError(
      "Cannot delete address(es) because they are referenced by orders. Pass delete_children=true to delete them."
    );
  }

  if (relatedOrders.length > 0) {
    for (const order of relatedOrders) {
      if (order.receipt) await deleteImage(order.receipt);
    }
    await db.delete(orders).where(inArray(orders.address_id, existingIds));
  }

  await db.delete(addresses).where(inArray(addresses.id, existingIds));
  return existing.length;
}

export async function deleteZonesWithDependencies(
  db: TenantDb,
  zoneIds: string[],
  deleteChildren: boolean
): Promise<number> {
  if (zoneIds.length === 0) return 0;

  const existing = await db.select().from(zones).where(inArray(zones.id, zoneIds));
  if (existing.length === 0) return 0;

  const existingIds = existing.map((z) => z.id);

  const relatedAddresses = await db
    .select({ id: addresses.id })
    .from(addresses)
    .where(inArray(addresses.zone_id, existingIds));

  if (relatedAddresses.length > 0 && !deleteChildren) {
    throw new ConflictError(
      "Cannot delete zone(s) because they are referenced by addresses. Pass delete_children=true to delete them."
    );
  }

  if (relatedAddresses.length > 0) {
    await deleteAddressesWithDependencies(
      db,
      relatedAddresses.map((a) => a.id),
      true
    );
  }

  await db.delete(zones).where(inArray(zones.id, existingIds));
  return existing.length;
}

export async function deleteCitiesWithDependencies(
  db: TenantDb,
  cityIds: string[],
  deleteChildren: boolean
): Promise<number> {
  if (cityIds.length === 0) return 0;

  const existing = await db.select().from(cities).where(inArray(cities.id, cityIds));
  if (existing.length === 0) return 0;

  const existingIds = existing.map((c) => c.id);

  const relatedZones = await db
    .select({ id: zones.id })
    .from(zones)
    .where(inArray(zones.city_id, existingIds));
  const zoneIds = relatedZones.map((z) => z.id);

  const addressCondition =
    zoneIds.length > 0
      ? or(inArray(addresses.city_id, existingIds), inArray(addresses.zone_id, zoneIds))
      : inArray(addresses.city_id, existingIds);

  const relatedAddresses = await db
    .select({ id: addresses.id })
    .from(addresses)
    .where(addressCondition);

  if (relatedAddresses.length > 0 && !deleteChildren) {
    throw new ConflictError(
      "Cannot delete city(ies) because they are referenced by addresses. Pass delete_children=true to delete them."
    );
  }

  if (relatedAddresses.length > 0) {
    await deleteAddressesWithDependencies(
      db,
      relatedAddresses.map((a) => a.id),
      true
    );
  }

  if (zoneIds.length > 0) {
    await db.delete(zones).where(inArray(zones.id, zoneIds));
  }

  await db.delete(cities).where(inArray(cities.id, existingIds));
  return existing.length;
}

export async function deleteRolesWithDependencies(
  db: TenantDb,
  roleIds: string[],
  deleteChildren: boolean
): Promise<number> {
  if (roleIds.length === 0) return 0;

  const existing = await db.select().from(roles).where(inArray(roles.id, roleIds));
  if (existing.length === 0) return 0;

  const existingIds = existing.map((r) => r.id);

  const [relatedAdmins, relatedStaff] = await Promise.all([
    db.select({ id: admins.id }).from(admins).where(inArray(admins.role_id, existingIds)).limit(1),
    db.select({ id: staff.id }).from(staff).where(inArray(staff.role_id, existingIds)).limit(1),
  ]);

  if ((relatedAdmins.length > 0 || relatedStaff.length > 0) && !deleteChildren) {
    throw new ConflictError(
      "Cannot delete role(s) because they are assigned to admins or staff. Pass delete_children=true to delete them."
    );
  }

  if (relatedAdmins.length > 0) {
    await db.delete(admins).where(inArray(admins.role_id, existingIds));
  }
  if (relatedStaff.length > 0) {
    await db.delete(staff).where(inArray(staff.role_id, existingIds));
  }

  await db.delete(permissions).where(inArray(permissions.role_id, existingIds));
  await db.delete(roles).where(inArray(roles.id, existingIds));

  return existing.length;
}
