"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomerAddresses = getCustomerAddresses;
exports.getCustomerAddressById = getCustomerAddressById;
exports.createCustomerAddress = createCustomerAddress;
exports.updateCustomerAddress = updateCustomerAddress;
exports.deleteCustomerAddress = deleteCustomerAddress;
const drizzle_orm_1 = require("drizzle-orm");
const crypto_1 = require("crypto");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const localization_1 = require("../../utils/localization");
const pagination_1 = require("../../utils/pagination");
function formatCustomerAddress(row, lang) {
    return {
        id: row.id,
        city: row.city_id
            ? { id: row.city_id, name: (0, localization_1.getLocalizedText)(row.city_name, lang) }
            : null,
        zone: row.zone_id
            ? { id: row.zone_id, name: (0, localization_1.getLocalizedText)(row.zone_name, lang) }
            : null,
        building_num: row.building_num,
        floor: row.floor,
        address: row.address,
        street: row.street,
        additional_data: row.additional_data,
        lat: row.lat,
        lng: row.lng,
        map_url: (0, localization_1.getGoogleMapsUrl)(row.lat, row.lng),
    };
}
async function fetchFormattedAddressById(db, addressId, customerId, lang) {
    const [row] = await db
        .select({
        id: schema_1.addresses.id,
        city_id: schema_1.cities.id,
        city_name: schema_1.cities.name,
        zone_id: schema_1.zones.id,
        zone_name: schema_1.zones.name,
        building_num: schema_1.addresses.building_num,
        floor: schema_1.addresses.floor,
        address: schema_1.addresses.address,
        street: schema_1.addresses.street,
        additional_data: schema_1.addresses.additional_data,
        lat: schema_1.addresses.lat,
        lng: schema_1.addresses.lng,
    })
        .from(schema_1.addresses)
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.addresses.city_id, schema_1.cities.id))
        .leftJoin(schema_1.zones, (0, drizzle_orm_1.eq)(schema_1.addresses.zone_id, schema_1.zones.id))
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.addresses.id, addressId), (0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, customerId)))
        .limit(1);
    if (!row)
        throw new Errors_1.NotFound("Address not found");
    return formatCustomerAddress(row, lang);
}
// 1. Fetch Customer Addresses (Paginated, exact fields)
async function getCustomerAddresses(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const lang = (0, localization_1.extractLang)(req);
    const { page, limit, offset } = (0, pagination_1.getPaginationParams)(req);
    const [countResult] = await db
        .select({ total: (0, drizzle_orm_1.sql) `count(*)` })
        .from(schema_1.addresses)
        .where((0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, customerId));
    const total = Number(countResult?.total || 0);
    const rows = await db
        .select({
        id: schema_1.addresses.id,
        city_id: schema_1.cities.id,
        city_name: schema_1.cities.name,
        zone_id: schema_1.zones.id,
        zone_name: schema_1.zones.name,
        building_num: schema_1.addresses.building_num,
        floor: schema_1.addresses.floor,
        address: schema_1.addresses.address,
        street: schema_1.addresses.street,
        additional_data: schema_1.addresses.additional_data,
        lat: schema_1.addresses.lat,
        lng: schema_1.addresses.lng,
    })
        .from(schema_1.addresses)
        .leftJoin(schema_1.cities, (0, drizzle_orm_1.eq)(schema_1.addresses.city_id, schema_1.cities.id))
        .leftJoin(schema_1.zones, (0, drizzle_orm_1.eq)(schema_1.addresses.zone_id, schema_1.zones.id))
        .where((0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, customerId))
        .orderBy((0, drizzle_orm_1.desc)(schema_1.addresses.createdAt))
        .limit(limit)
        .offset(offset);
    return (0, response_1.SuccessResponse)(res, {
        addresses: rows.map((row) => formatCustomerAddress(row, lang)),
        pagination: (0, pagination_1.buildPaginationMeta)(total, page, limit),
    }, 200);
}
// 2. Fetch Single Customer Address by ID
async function getCustomerAddressById(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const address = await fetchFormattedAddressById(db, id, customerId, lang);
    return (0, response_1.SuccessResponse)(res, { address }, 200);
}
// 3. Create Address for Authenticated Customer
async function createCustomerAddress(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const lang = (0, localization_1.extractLang)(req);
    const { city_id, zone_id, building_num, floor, address, street, additional_data, lat, lng, } = req.body;
    const [cityExists] = await db
        .select({ id: schema_1.cities.id })
        .from(schema_1.cities)
        .where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id))
        .limit(1);
    if (!cityExists)
        throw new Errors_1.NotFound("City not found");
    const [zoneExists] = await db
        .select({ id: schema_1.zones.id })
        .from(schema_1.zones)
        .where((0, drizzle_orm_1.eq)(schema_1.zones.id, zone_id))
        .limit(1);
    if (!zoneExists)
        throw new Errors_1.NotFound("Zone not found");
    const addressId = (0, crypto_1.randomUUID)();
    await db.insert(schema_1.addresses).values({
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
    return (0, response_1.SuccessResponse)(res, {
        message: "Address created successfully",
        address: created,
    }, 201);
}
// 4. Update Authenticated Customer Address
async function updateCustomerAddress(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const { id } = req.params;
    const lang = (0, localization_1.extractLang)(req);
    const { city_id, zone_id, building_num, floor, address, street, additional_data, lat, lng, } = req.body;
    const [existing] = await db
        .select({ id: schema_1.addresses.id })
        .from(schema_1.addresses)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.addresses.id, id), (0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, customerId)))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Address not found");
    if (city_id) {
        const [cityExists] = await db
            .select({ id: schema_1.cities.id })
            .from(schema_1.cities)
            .where((0, drizzle_orm_1.eq)(schema_1.cities.id, city_id))
            .limit(1);
        if (!cityExists)
            throw new Errors_1.NotFound("City not found");
    }
    if (zone_id) {
        const [zoneExists] = await db
            .select({ id: schema_1.zones.id })
            .from(schema_1.zones)
            .where((0, drizzle_orm_1.eq)(schema_1.zones.id, zone_id))
            .limit(1);
        if (!zoneExists)
            throw new Errors_1.NotFound("Zone not found");
    }
    const updateData = {};
    if (city_id !== undefined)
        updateData.city_id = city_id;
    if (zone_id !== undefined)
        updateData.zone_id = zone_id;
    if (building_num !== undefined)
        updateData.building_num = building_num;
    if (floor !== undefined)
        updateData.floor = floor;
    if (address !== undefined)
        updateData.address = address;
    if (street !== undefined)
        updateData.street = street;
    if (additional_data !== undefined)
        updateData.additional_data = additional_data;
    if (lat !== undefined) {
        updateData.lat = lat !== null && lat !== "" ? String(lat) : null;
    }
    if (lng !== undefined) {
        updateData.lng = lng !== null && lng !== "" ? String(lng) : null;
    }
    if (Object.keys(updateData).length > 0) {
        await db
            .update(schema_1.addresses)
            .set(updateData)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.addresses.id, id), (0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, customerId)));
    }
    const updated = await fetchFormattedAddressById(db, id, customerId, lang);
    return (0, response_1.SuccessResponse)(res, {
        message: "Address updated successfully",
        address: updated,
    }, 200);
}
// 5. Delete Authenticated Customer Address
async function deleteCustomerAddress(req, res) {
    const db = req.db;
    const customerId = req.user.id;
    const { id } = req.params;
    const [existing] = await db
        .select({ id: schema_1.addresses.id })
        .from(schema_1.addresses)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.addresses.id, id), (0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, customerId)))
        .limit(1);
    if (!existing)
        throw new Errors_1.NotFound("Address not found");
    const [usedInOrder] = await db
        .select({ id: schema_1.orders.id })
        .from(schema_1.orders)
        .where((0, drizzle_orm_1.eq)(schema_1.orders.address_id, id))
        .limit(1);
    if (usedInOrder) {
        throw new Errors_1.BadRequest("Cannot delete an address linked to an existing order");
    }
    await db
        .delete(schema_1.addresses)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.addresses.id, id), (0, drizzle_orm_1.eq)(schema_1.addresses.customer_id, customerId)));
    return (0, response_1.SuccessResponse)(res, { message: "Address deleted successfully" }, 200);
}
