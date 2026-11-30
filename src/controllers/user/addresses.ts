import { Request, Response } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
import { addresses, cities, orders, zones } from "../../models/schema";
import { BadRequest, NotFound } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import { extractLang, getGoogleMapsUrl, getLocalizedText } from "../../utils/localization";
import { buildPaginationMeta, getPaginationParams } from "../../utils/pagination";

type AddressJoinedRow = {
  id: string;
  city_id: string | null;
  city_name: unknown;
  zone_id: string | null;
  zone_name: unknown;
  building_num: string | null;
  floor: string | null;
  address: string;
  street: string | null;
  additional_data: string | null;
  lat: string | null;
  lng: string | null;
};

function formatCustomerAddress(row: AddressJoinedRow, lang?: string) {
  return {
    id: row.id,
    city: row.city_id
      ? { id: row.city_id, name: getLocalizedText(row.city_name, lang) }
      : null,
    zone: row.zone_id
      ? { id: row.zone_id, name: getLocalizedText(row.zone_name, lang) }
      : null,
    building_num: row.building_num,
    floor: row.floor,
    address: row.address,
    street: row.street,
    additional_data: row.additional_data,
    lat: row.lat,
    lng: row.lng,
    map_url: getGoogleMapsUrl(row.lat, row.lng),
  };
}

async function fetchFormattedAddressById(
  db: MySql2Database<typeof tenantSchema>,
  addressId: string,
  customerId: string,
  lang?: string
) {
  const [row] = await db
    .select({
      id: addresses.id,
      city_id: cities.id,
      city_name: cities.name,
      zone_id: zones.id,
      zone_name: zones.name,
      building_num: addresses.building_num,
      floor: addresses.floor,
      address: addresses.address,
      street: addresses.street,
      additional_data: addresses.additional_data,
      lat: addresses.lat,
      lng: addresses.lng,
    })
    .from(addresses)
    .leftJoin(cities, eq(addresses.city_id, cities.id))
    .leftJoin(zones, eq(addresses.zone_id, zones.id))
    .where(and(eq(addresses.id, addressId), eq(addresses.customer_id, customerId)))
    .limit(1);

  if (!row) throw new NotFound("Address not found");
  return formatCustomerAddress(row, lang);
}

// 1. Fetch Customer Addresses (Paginated, exact fields)
export async function getCustomerAddresses(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const lang = extractLang(req);
  const { page, limit, offset } = getPaginationParams(req);

  const [countResult] = await db
    .select({ total: sql<number>`count(*)` })
    .from(addresses)
    .where(eq(addresses.customer_id, customerId));
  const total = Number(countResult?.total || 0);

  const rows = await db
    .select({
      id: addresses.id,
      city_id: cities.id,
      city_name: cities.name,
      zone_id: zones.id,
      zone_name: zones.name,
      building_num: addresses.building_num,
      floor: addresses.floor,
      address: addresses.address,
      street: addresses.street,
      additional_data: addresses.additional_data,
      lat: addresses.lat,
      lng: addresses.lng,
    })
    .from(addresses)
    .leftJoin(cities, eq(addresses.city_id, cities.id))
    .leftJoin(zones, eq(addresses.zone_id, zones.id))
    .where(eq(addresses.customer_id, customerId))
    .orderBy(desc(addresses.createdAt))
    .limit(limit)
    .offset(offset);

  return SuccessResponse(
    res,
    {
      addresses: rows.map((row) => formatCustomerAddress(row, lang)),
      pagination: buildPaginationMeta(total, page, limit),
    },
    200
  );
}

// 2. Fetch Single Customer Address by ID
export async function getCustomerAddressById(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const { id } = req.params;
  const lang = extractLang(req);

  const address = await fetchFormattedAddressById(db, id, customerId, lang);
  return SuccessResponse(res, { address }, 200);
}

// 3. Create Address for Authenticated Customer
export async function createCustomerAddress(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const lang = extractLang(req);
  const {
    city_id,
    zone_id,
    building_num,
    floor,
    address,
    street,
    additional_data,
    lat,
    lng,
  } = req.body;

  const [cityExists] = await db
    .select({ id: cities.id })
    .from(cities)
    .where(eq(cities.id, city_id))
    .limit(1);
  if (!cityExists) throw new NotFound("City not found");

  const [zoneExists] = await db
    .select({ id: zones.id })
    .from(zones)
    .where(eq(zones.id, zone_id))
    .limit(1);
  if (!zoneExists) throw new NotFound("Zone not found");

  const addressId = randomUUID();
  await db.insert(addresses).values({
    id: addressId,
    customer_id: customerId,
    city_id,
    zone_id,
    building_num: building_num ?? null,
    floor: floor ?? null,
    address,
    street: street ?? null,
    additional_data: additional_data ?? null,
    lat: lat !== undefined && lat !== null && lat !== "" ? String(lat) : null,
    lng: lng !== undefined && lng !== null && lng !== "" ? String(lng) : null,
  });

  const created = await fetchFormattedAddressById(db, addressId, customerId, lang);
  return SuccessResponse(
    res,
    {
      message: "Address created successfully",
      address: created,
    },
    201
  );
}

// 4. Update Authenticated Customer Address
export async function updateCustomerAddress(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const { id } = req.params;
  const lang = extractLang(req);
  const {
    city_id,
    zone_id,
    building_num,
    floor,
    address,
    street,
    additional_data,
    lat,
    lng,
  } = req.body;

  const [existing] = await db
    .select({ id: addresses.id })
    .from(addresses)
    .where(and(eq(addresses.id, id), eq(addresses.customer_id, customerId)))
    .limit(1);

  if (!existing) throw new NotFound("Address not found");

  if (city_id) {
    const [cityExists] = await db
      .select({ id: cities.id })
      .from(cities)
      .where(eq(cities.id, city_id))
      .limit(1);
    if (!cityExists) throw new NotFound("City not found");
  }

  if (zone_id) {
    const [zoneExists] = await db
      .select({ id: zones.id })
      .from(zones)
      .where(eq(zones.id, zone_id))
      .limit(1);
    if (!zoneExists) throw new NotFound("Zone not found");
  }

  const updateData: Partial<typeof addresses.$inferInsert> = {};
  if (city_id !== undefined) updateData.city_id = city_id;
  if (zone_id !== undefined) updateData.zone_id = zone_id;
  if (building_num !== undefined) updateData.building_num = building_num;
  if (floor !== undefined) updateData.floor = floor;
  if (address !== undefined) updateData.address = address;
  if (street !== undefined) updateData.street = street;
  if (additional_data !== undefined) updateData.additional_data = additional_data;
  if (lat !== undefined) {
    updateData.lat = lat !== null && lat !== "" ? String(lat) : null;
  }
  if (lng !== undefined) {
    updateData.lng = lng !== null && lng !== "" ? String(lng) : null;
  }

  if (Object.keys(updateData).length > 0) {
    await db
      .update(addresses)
      .set(updateData)
      .where(and(eq(addresses.id, id), eq(addresses.customer_id, customerId)));
  }

  const updated = await fetchFormattedAddressById(db, id, customerId, lang);
  return SuccessResponse(
    res,
    {
      message: "Address updated successfully",
      address: updated,
    },
    200
  );
}

// 5. Delete Authenticated Customer Address
export async function deleteCustomerAddress(req: Request, res: Response) {
  const db = req.db;
  const customerId = req.user!.id;
  const { id } = req.params;

  const [existing] = await db
    .select({ id: addresses.id })
    .from(addresses)
    .where(and(eq(addresses.id, id), eq(addresses.customer_id, customerId)))
    .limit(1);

  if (!existing) throw new NotFound("Address not found");

  const [usedInOrder] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.address_id, id))
    .limit(1);

  if (usedInOrder) {
    throw new BadRequest("Cannot delete an address linked to an existing order");
  }

  await db
    .delete(addresses)
    .where(and(eq(addresses.id, id), eq(addresses.customer_id, customerId)));

  return SuccessResponse(res, { message: "Address deleted successfully" }, 200);
}
