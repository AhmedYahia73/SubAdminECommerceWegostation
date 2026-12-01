"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isBoostaShipping = isBoostaShipping;
exports.createBostaDelivery = createBostaDelivery;
const axios_1 = __importDefault(require("axios"));
const drizzle_orm_1 = require("drizzle-orm");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
const localization_1 = require("../utils/localization");
function isBoostaShipping(shiping) {
    if (!shiping)
        return false;
    const normalized = shiping.trim().toLowerCase();
    return normalized === "boosta" || normalized === "bosta";
}
function splitName(fullName) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0)
        return { firstName: "Customer", lastName: "User" };
    if (parts.length === 1)
        return { firstName: parts[0], lastName: parts[0] };
    return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}
function extractBostaError(err) {
    if (axios_1.default.isAxiosError(err)) {
        const data = err.response?.data;
        if (typeof data === "string" && data.trim())
            return data.trim();
        if (data && typeof data === "object") {
            const msg = data.message || data.error;
            if (typeof msg === "string" && msg.trim())
                return msg.trim();
        }
        if (err.message)
            return err.message;
    }
    return "Failed to create Bosta delivery";
}
/**
 * Creates a Bosta delivery shipment using the tenant's configured Bosta API key.
 */
async function createBostaDelivery(input) {
    const [config] = await input.db.select().from(schema_1.boosta).limit(1);
    if (!config)
        throw new Errors_1.NotFound("Boosta shipping is not configured");
    if (!config.status)
        throw new Errors_1.BadRequest("Boosta shipping is currently disabled");
    if (!config.api_key)
        throw new Errors_1.BadRequest("Boosta API key is missing");
    const [cityRow] = await input.db
        .select({ name: schema_1.cities.name })
        .from(schema_1.cities)
        .where((0, drizzle_orm_1.eq)(schema_1.cities.id, input.address.city_id))
        .limit(1);
    const [zoneRow] = await input.db
        .select({ name: schema_1.zones.name })
        .from(schema_1.zones)
        .where((0, drizzle_orm_1.eq)(schema_1.zones.id, input.address.zone_id))
        .limit(1);
    const cityName = cityRow ? (0, localization_1.getSelectionName)(cityRow.name) : "Cairo";
    const zoneName = zoneRow ? (0, localization_1.getSelectionName)(zoneRow.name) : "";
    const baseUrl = config.environment === "Staging" ? "https://stg-app.bosta.co" : "https://app.bosta.co";
    const { firstName, lastName } = splitName(input.receiver.name);
    const payload = {
        type: 10,
        cod: input.codAmount > 0 ? Number(input.codAmount.toFixed(2)) : 0,
        businessReference: input.orderId,
        notes: input.address.additional_data || undefined,
        receiver: {
            firstName,
            lastName,
            phone: input.receiver.phone.trim(),
            ...(input.receiver.email ? { email: input.receiver.email.trim() } : {}),
        },
        dropOffAddress: {
            city: cityName || "Cairo",
            ...(zoneName ? { zone: zoneName } : {}),
            firstLine: input.address.street?.trim() || input.address.address?.trim() || "Delivery Address",
            ...(input.address.building_num ? { buildingNumber: input.address.building_num.trim() } : {}),
            ...(input.address.floor ? { floor: input.address.floor.trim() } : {}),
        },
        specs: {
            packageType: "Small",
            packageDetails: {
                itemsCount: Math.max(1, input.itemsCount),
                description: `Order ${input.orderId}`,
            },
        },
    };
    if (config.business_location_id) {
        payload.pickupLocationId = config.business_location_id;
    }
    try {
        const resp = await axios_1.default.post(`${baseUrl}/api/v2/deliveries?apiVersion=1`, payload, {
            headers: {
                Authorization: config.api_key,
                "Content-Type": "application/json",
            },
        });
        const data = resp.data?.data ?? resp.data;
        const deliveryId = data?._id ? String(data._id) : null;
        const trackingNumber = data?.trackingNumber
            ? String(data.trackingNumber)
            : deliveryId || input.orderId;
        return {
            delivery_id: deliveryId,
            tracking_number: trackingNumber,
        };
    }
    catch (err) {
        if (err instanceof Errors_1.BadRequest || err instanceof Errors_1.NotFound)
            throw err;
        throw new Errors_1.BadRequest(extractBostaError(err));
    }
}
