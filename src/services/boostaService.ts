import axios from "axios";
import { eq } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import { boosta, cities, zones } from "../models/schema";
import { BadRequest, NotFound } from "../Errors";
import { getSelectionName } from "../utils/localization";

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
