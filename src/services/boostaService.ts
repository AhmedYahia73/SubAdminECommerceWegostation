import axios from "axios";
import { eq } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import { boosta, cities, settings, zones } from "../models/schema";
import { BadRequest, NotFound } from "../Errors";
import { getSelectionName } from "../utils/localization";
import { round2 } from "../utils/pricing";

export interface CreateBostaDeliveryInput {
  db: MySql2Database<typeof tenantSchema>;
  orderId: string;
  codAmount: number;
  itemsCount: number;
  receiver: {
    name: string;
    phone: string;
    email?: string | null;
  };
  address: {
    city_id: string;
    zone_id: string;
    building_num?: string | null;
    floor?: string | null;
    street?: string | null;
    address?: string | null;
    additional_data?: string | null;
  };
}

export interface BostaDeliveryResult {
  delivery_id: string | null;
  tracking_number: string;
}

export function isBoostaShipping(shiping: string | null | undefined): boolean {
  if (!shiping) return false;
  const normalized = shiping.trim().toLowerCase();
  return normalized === "boosta" || normalized === "bosta";
}

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Customer", lastName: "User" };
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function extractBostaError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data;
    if (typeof data === "string" && data.trim()) return data.trim();
    if (data && typeof data === "object") {
      const msg = (data as any).message || (data as any).error;
      if (typeof msg === "string" && msg.trim()) return msg.trim();
    }
    if (err.message) return err.message;
  }
  return "Failed to create Bosta delivery";
}

/**
 * Creates a Bosta delivery shipment using the tenant's configured Bosta API key.
 */
export async function createBostaDelivery(
  input: CreateBostaDeliveryInput
): Promise<BostaDeliveryResult> {
  const [config] = await input.db.select().from(boosta).limit(1);
  if (!config) throw new NotFound("Boosta shipping is not configured");
  if (!config.status) throw new BadRequest("Boosta shipping is currently disabled");
  if (!config.api_key) throw new BadRequest("Boosta API key is missing");

  const [cityRow] = await input.db
    .select({ name: cities.name })
    .from(cities)
    .where(eq(cities.id, input.address.city_id))
    .limit(1);

  const [zoneRow] = await input.db
    .select({ name: zones.name })
    .from(zones)
    .where(eq(zones.id, input.address.zone_id))
    .limit(1);

  const cityName = cityRow ? getSelectionName(cityRow.name) : "Cairo";
  const zoneName = zoneRow ? getSelectionName(zoneRow.name) : "";

  const baseUrl =
    config.environment === "Staging" ? "https://stg-app.bosta.co" : "https://app.bosta.co";
  const { firstName, lastName } = splitName(input.receiver.name);

  const payload: Record<string, unknown> = {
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
      firstLine:
        input.address.street?.trim() || input.address.address?.trim() || "Delivery Address",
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
    const resp = await axios.post(`${baseUrl}/api/v2/deliveries?apiVersion=1`, payload, {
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
  } catch (err) {
    if (err instanceof BadRequest || err instanceof NotFound) throw err;
    throw new BadRequest(extractBostaError(err));
  }
}

export interface CalculateBostaShippingInput {
  db: MySql2Database<typeof tenantSchema>;
  cityId: string;
  codAmount: number;
}

function normalizeCityName(raw: string): string {
  return raw
    .replace(/\s+Governorate$/i, "")
    .replace(/^Governorate of\s+/i, "")
    .trim();
}

async function resolvePickupCityFromCoords(lat: string, lng: string): Promise<string | null> {
  try {
    const resp = await axios.get("https://nominatim.openstreetmap.org/reverse", {
      params: {
        format: "json",
        lat,
        lon: lng,
        "accept-language": "en",
      },
      headers: {
        "User-Agent": "WegoStation-ECommerce/1.0",
      },
      timeout: 5000,
    });
    const addr = resp.data?.address;
    if (!addr || typeof addr !== "object") return null;
    const candidate = addr.city || addr.state || addr.town || addr.county;
    return typeof candidate === "string" && candidate.trim() ? normalizeCityName(candidate) : null;
  } catch {
    return null;
  }
}

/**
 * Calculates Bosta shipping price using store settings (lat, lng) as pickup origin
 * and the customer's address city as drop-off destination.
 */
export async function calculateBostaShippingPrice(
  input: CalculateBostaShippingInput
): Promise<number> {
  const [config] = await input.db.select().from(boosta).limit(1);
  if (!config) throw new NotFound("Boosta shipping is not configured");
  if (!config.status) throw new BadRequest("Boosta shipping is currently disabled");
  if (!config.api_key) throw new BadRequest("Boosta API key is missing");

  const [storeSettings] = await input.db
    .select({ lat: settings.lat, lng: settings.lng })
    .from(settings)
    .limit(1);

  if (!storeSettings?.lat || !storeSettings?.lng) {
    throw new BadRequest("Store location (lat, lng) in settings is required for Boosta shipping");
  }

  const [cityRow] = await input.db
    .select({ name: cities.name })
    .from(cities)
    .where(eq(cities.id, input.cityId))
    .limit(1);

  if (!cityRow) {
    throw new NotFound("City not found");
  }

  const dropOffCity = normalizeCityName(getSelectionName(cityRow.name) || "Cairo");
  const baseUrl =
    config.environment === "Staging" ? "https://stg-app.bosta.co" : "https://app.bosta.co";

  let pickupCity = await resolvePickupCityFromCoords(
    String(storeSettings.lat),
    String(storeSettings.lng)
  );

  if (!pickupCity && config.business_location_id) {
    try {
      const locResp = await axios.get(`${baseUrl}/api/v2/business-locations`, {
        headers: { Authorization: config.api_key },
        timeout: 5000,
      });
      const locations = locResp.data?.data ?? locResp.data ?? [];
      if (Array.isArray(locations)) {
        const matched = locations.find(
          (loc: any) => String(loc?._id) === String(config.business_location_id)
        );
        const cityName = matched?.address?.city?.name || matched?.city?.name || matched?.city;
        if (typeof cityName === "string" && cityName.trim()) {
          pickupCity = normalizeCityName(cityName);
        }
      }
    } catch {
      // Ignore fallback lookup errors; handled below if pickupCity is still missing
    }
  }

  if (!pickupCity) {
    throw new BadRequest(
      "Could not resolve pickup city from store settings (lat, lng) for Boosta shipping"
    );
  }

  try {
    const resp = await axios.get(`${baseUrl}/api/v2/pricing/shipment/calculator`, {
      params: {
        cod: input.codAmount > 0 ? Number(input.codAmount.toFixed(2)) : 0,
        dropOffCity,
        pickupCity,
        size: "Normal",
        type: "SEND",
      },
      headers: {
        Authorization: config.api_key,
        "Content-Type": "application/json",
      },
      timeout: 8000,
    });

    const data = resp.data?.data ?? resp.data;
    const rawPrice =
      data?.priceAfterVat ?? data?.priceBeforeVat ?? data?.price ?? data?.totalPrice;
    const numericPrice = Number(rawPrice);

    if (rawPrice === undefined || rawPrice === null || Number.isNaN(numericPrice) || numericPrice < 0) {
      throw new BadRequest("Failed to calculate Boosta shipping price");
    }

    return round2(numericPrice);
  } catch (err) {
    if (err instanceof BadRequest || err instanceof NotFound) throw err;
    throw new BadRequest(extractBostaError(err));
  }
}
