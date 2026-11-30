import crypto from "crypto";
import axios from "axios";
import { Request } from "express";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../models/schema";
import { fawry, gedia, kashier, paymob } from "../models/schema";
import { BadRequest, NotFound } from "../Errors";

export type SupportedGateway = "paymob" | "fawry" | "gedia" | "kashier";

export interface InitiateGatewayPaymentInput {
  req: Request;
  db: MySql2Database<typeof tenantSchema>;
  gateway: SupportedGateway;
  orderId: string;
  amount: number;
  customer: {
    name: string;
    phone: string;
    email?: string | null;
  };
  address: {
    building_num?: string | null;
    floor?: string | null;
    street?: string | null;
    address?: string | null;
  };
}

export interface GatewayInitiationResult {
  gateway: SupportedGateway;
  transaction_id: string;
  payment_url: string;
}

const GEIDEA_ENV_CONFIG: Record<
  "egypt" | "saudi_arabia" | "uae",
  { apiBase: string; hppBase: string; currency: string }
> = {
  egypt: {
    apiBase: "https://api.merchant.geidea.net",
    hppBase: "https://www.merchant.geidea.net",
    currency: "EGP",
  },
  saudi_arabia: {
    apiBase: "https://api.ksamerchant.geidea.net",
    hppBase: "https://www.ksamerchant.geidea.net",
    currency: "SAR",
  },
  uae: {
    apiBase: "https://api.geidea.ae",
    hppBase: "https://www.geidea.ae",
    currency: "AED",
  },
};

/**
 * Normalizes a payment_method string to a supported online gateway key, or null if offline/manual.
 */
export function resolveGatewayName(paymentMethod: string): SupportedGateway | null {
  const normalized = paymentMethod.trim().toLowerCase();
  if (normalized === "paymob") return "paymob";
  if (normalized === "fawry") return "fawry";
  if (normalized === "gedia" || normalized === "geidea") return "gedia";
  if (normalized === "kashier") return "kashier";
  return null;
}

function buildCallbackUrl(
  req: Request,
  storedTemplate: string | null | undefined,
  defaultApiPath: string
): string {
  const host = req.get("host") || `${req.subdomain}.wegostores.com`;
  const origin = `${req.protocol}://${host}`;
  const template = (storedTemplate || "").trim();

  let url: string;
  if (template.startsWith("http://") || template.startsWith("https://")) {
    url = template.replace("{subdomain}", req.subdomain);
  } else {
    url = `${origin}${defaultApiPath}`;
  }

  const parsed = new URL(url);
  if (!parsed.searchParams.has("subdomain") && req.subdomain) {
    parsed.searchParams.set("subdomain", req.subdomain);
  }
  return parsed.toString();
}

function splitCustomerName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Customer", lastName: "User" };
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function formatGeideaTimestamp(date: Date = new Date()): string {
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const year = date.getUTCFullYear();
  let hours = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const seconds = String(date.getUTCSeconds()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${month}/${day}/${year} ${hours}:${minutes}:${seconds} ${ampm}`;
}

function extractAxiosErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data;
    if (typeof data === "string" && data.trim()) return data.trim();
    if (data && typeof data === "object") {
      const msg =
        (data as any).message ||
        (data as any).detail ||
        (data as any).statusDescription ||
        (data as any).detailedResponseMessage ||
        (data as any).responseMessage;
      if (typeof msg === "string" && msg.trim()) return msg.trim();
    }
    if (err.message) return err.message;
  }
  return fallback;
}

async function initiatePaymobPayment(
  input: InitiateGatewayPaymentInput
): Promise<GatewayInitiationResult> {
  const [config] = await input.db.select().from(paymob).limit(1);
  if (!config) throw new NotFound("Paymob payment gateway is not configured");
  if (!config.status) throw new BadRequest("Paymob payment gateway is currently disabled");
  if (!config.api_key || !config.integration_id || !config.iframe_id) {
    throw new BadRequest("Paymob configuration is incomplete");
  }

  const amountCents = Math.round(input.amount * 100);
  const { firstName, lastName } = splitCustomerName(input.customer.name);

  try {
    // 1. Auth token
    const authResp = await axios.post("https://accept.paymob.com/api/auth/tokens", {
      api_key: config.api_key,
    });
    const authToken = authResp.data?.token as string | undefined;
    if (!authToken) {
      throw new BadRequest("Failed to obtain Paymob authentication token");
    }

    // 2. Register order
    const orderResp = await axios.post("https://accept.paymob.com/api/ecommerce/orders", {
      auth_token: authToken,
      delivery_needed: "false",
      amount_cents: amountCents,
      currency: "EGP",
      merchant_order_id: input.orderId,
      items: [],
    });
    const paymobOrderId = orderResp.data?.id;
    if (!paymobOrderId) {
      throw new BadRequest("Failed to register order with Paymob");
    }

    // 3. Payment key
    const keyResp = await axios.post("https://accept.paymob.com/api/acceptance/payment_keys", {
      auth_token: authToken,
      amount_cents: amountCents,
      expiration: 3600,
      order_id: paymobOrderId,
      billing_data: {
        apartment: "NA",
        email: input.customer.email?.trim() || "customer@wegostores.com",
        floor: input.address.floor?.trim() || "NA",
        first_name: firstName,
        street: input.address.street?.trim() || input.address.address?.trim() || "NA",
        building: input.address.building_num?.trim() || "NA",
        phone_number: input.customer.phone.trim() || "01000000000",
        shipping_method: "NA",
        postal_code: "NA",
        city: "Cairo",
        country: "EG",
        last_name: lastName,
        state: "NA",
      },
      currency: "EGP",
      integration_id: Number(config.integration_id),
    });

    const paymentToken = keyResp.data?.token as string | undefined;
    if (!paymentToken) {
      throw new BadRequest("Failed to generate Paymob payment key");
    }

    return {
      gateway: "paymob",
      transaction_id: String(paymobOrderId),
      payment_url: `https://accept.paymob.com/api/acceptance/iframes/${config.iframe_id}?payment_token=${paymentToken}`,
    };
  } catch (err) {
    if (err instanceof BadRequest || err instanceof NotFound) throw err;
    throw new BadRequest(extractAxiosErrorMessage(err, "Paymob payment initialization failed"));
  }
}

async function initiateFawryPayment(
  input: InitiateGatewayPaymentInput
): Promise<GatewayInitiationResult> {
  const [config] = await input.db.select().from(fawry).limit(1);
  if (!config) throw new NotFound("Fawry payment gateway is not configured");
  if (!config.status) throw new BadRequest("Fawry payment gateway is currently disabled");
  if (!config.merchant_code || !config.merchant_secret_key) {
    throw new BadRequest("Fawry configuration is incomplete");
  }

  const baseUrl =
    config.fawry_base_url === "Live"
      ? "https://www.atfawry.com"
      : "https://atfawry.fawrystaging.com";
  const returnUrl = buildCallbackUrl(input.req, config.callback_url, "/api/fawry_callback");
  const formattedAmount = input.amount.toFixed(2);
  const merchantRefNum = input.orderId;
  const customerProfileId = "";
  const itemId = input.orderId;
  const quantity = 1;

  const signatureSource = `${config.merchant_code}${merchantRefNum}${customerProfileId}${returnUrl}${itemId}${quantity}${formattedAmount}${config.merchant_secret_key}`;
  const signature = crypto.createHash("sha256").update(signatureSource).digest("hex");

  try {
    const resp = await axios.post(`${baseUrl}/fawrypay-api/api/payments/init`, {
      merchantCode: config.merchant_code,
      merchantRefNum,
      customerProfileId,
      customerName: input.customer.name,
      customerMobile: input.customer.phone,
      customerEmail: input.customer.email?.trim() || "customer@wegostores.com",
      language: "en-gb",
      chargeItems: [
        {
          itemId,
          description: `Order #${input.orderId}`,
          price: Number(formattedAmount),
          quantity,
        },
      ],
      returnUrl,
      authCaptureModePayment: false,
      signature,
    });

    const data = resp.data;
    if (typeof data === "string" && data.trim().startsWith("http")) {
      return {
        gateway: "fawry",
        transaction_id: merchantRefNum,
        payment_url: data.trim(),
      };
    }

    if (data && typeof data === "object") {
      if (data.statusCode && Number(data.statusCode) >= 400) {
        throw new BadRequest(data.statusDescription || "Fawry payment initialization failed");
      }
      const paymentUrl = data.redirectUrl || data.paymentUrl || data.url;
      if (typeof paymentUrl === "string" && paymentUrl.trim()) {
        return {
          gateway: "fawry",
          transaction_id: String(data.referenceNumber || data.fawryRefNumber || merchantRefNum),
          payment_url: paymentUrl.trim(),
        };
      }
    }

    throw new BadRequest("Invalid response from Fawry payment gateway");
  } catch (err) {
    if (err instanceof BadRequest || err instanceof NotFound) throw err;
    throw new BadRequest(extractAxiosErrorMessage(err, "Fawry payment initialization failed"));
  }
}

async function initiateGeideaPayment(
  input: InitiateGatewayPaymentInput
): Promise<GatewayInitiationResult> {
  const [config] = await input.db.select().from(gedia).limit(1);
  if (!config) throw new NotFound("Geidea payment gateway is not configured");
  if (!config.status) throw new BadRequest("Geidea payment gateway is currently disabled");
  if (!config.public_key || !config.api_password) {
    throw new BadRequest("Geidea configuration is incomplete");
  }

  const envConfig = GEIDEA_ENV_CONFIG[config.environment] || GEIDEA_ENV_CONFIG.egypt;
  const formattedAmount = input.amount.toFixed(2);
  const timestamp = formatGeideaTimestamp();
  const callbackUrl = buildCallbackUrl(input.req, config.callback_url, "/api/gedia_callback");

  const signatureData = `${config.public_key}${formattedAmount}${envConfig.currency}${input.orderId}${timestamp}`;
  const signature = crypto
    .createHmac("sha256", config.api_password)
    .update(signatureData)
    .digest("base64");

  const authHeader = `Basic ${Buffer.from(`${config.public_key}:${config.api_password}`).toString("base64")}`;

  try {
    const resp = await axios.post(
      `${envConfig.apiBase}/payment-intent/api/v2/direct/session`,
      {
        amount: Number(formattedAmount),
        currency: envConfig.currency,
        timestamp,
        merchantReferenceId: input.orderId,
        signature,
        callbackUrl,
        returnUrl: callbackUrl,
        language: "en",
      },
      {
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
      }
    );

    const sessionId = resp.data?.session?.id as string | undefined;
    if (!sessionId) {
      throw new BadRequest(
        resp.data?.detailedResponseMessage ||
          resp.data?.responseMessage ||
          "Failed to create Geidea payment session"
      );
    }

    return {
      gateway: "gedia",
      transaction_id: String(sessionId),
      payment_url: `${envConfig.hppBase}/hpp/checkout/?${encodeURIComponent(sessionId)}`,
    };
  } catch (err) {
    if (err instanceof BadRequest || err instanceof NotFound) throw err;
    throw new BadRequest(extractAxiosErrorMessage(err, "Geidea payment initialization failed"));
  }
}

async function initiateKashierPayment(
  input: InitiateGatewayPaymentInput
): Promise<GatewayInitiationResult> {
  const [config] = await input.db.select().from(kashier).limit(1);
  if (!config) throw new NotFound("Kashier payment gateway is not configured");
  if (!config.status) throw new BadRequest("Kashier payment gateway is currently disabled");
  if (!config.merchant_id || !config.api_key || !config.secret_key) {
    throw new BadRequest("Kashier configuration is incomplete");
  }

  const formattedAmount = input.amount.toFixed(2);
  const currency = "EGP";
  const callbackUrl = buildCallbackUrl(input.req, config.callback_url, "/api/kashier_callback");
  const path = `/?payment=${config.merchant_id}.${input.orderId}.${formattedAmount}.${currency}`;
  const hash = crypto.createHmac("sha256", config.api_key).update(path).digest("hex");

  const paymentUrl = new URL("https://payments.kashier.io/");
  paymentUrl.searchParams.set("merchantId", config.merchant_id);
  paymentUrl.searchParams.set("orderId", input.orderId);
  paymentUrl.searchParams.set("amount", formattedAmount);
  paymentUrl.searchParams.set("currency", currency);
  paymentUrl.searchParams.set("hash", hash);
  paymentUrl.searchParams.set("merchantRedirect", callbackUrl);
  paymentUrl.searchParams.set("serverWebhook", callbackUrl);
  paymentUrl.searchParams.set("allowedMethods", "card,wallet,bank_installments");
  paymentUrl.searchParams.set("display", "en");

  return {
    gateway: "kashier",
    transaction_id: input.orderId,
    payment_url: paymentUrl.toString(),
  };
}

/**
 * Initiates an online payment session/URL for the specified gateway and returns transaction_id + payment_url.
 */
export async function initiateGatewayPayment(
  input: InitiateGatewayPaymentInput
): Promise<GatewayInitiationResult> {
  if (!(input.amount > 0)) {
    throw new BadRequest("Order total must be greater than 0 for online payment");
  }

  switch (input.gateway) {
    case "paymob":
      return initiatePaymobPayment(input);
    case "fawry":
      return initiateFawryPayment(input);
    case "gedia":
      return initiateGeideaPayment(input);
    case "kashier":
      return initiateKashierPayment(input);
  }
}
