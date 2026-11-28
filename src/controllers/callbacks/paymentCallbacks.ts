import { Request, Response } from "express";
import crypto from "crypto";
import { gedia, paymob, kashier, fawry } from "../../models/schema";
import { SuccessResponse } from "../../utils/response";

function timingSafeHexEqual(expectedHex: string, receivedHex: string): boolean {
  if (!expectedHex || !receivedHex) return false;
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), "utf8");
  const receivedBuf = Buffer.from(receivedHex.toLowerCase(), "utf8");
  return (
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf)
  );
}

function formatFawryAmount(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : "";
}

function buildPaymobCallbackContext(req: Request): {
  concatenated: string;
  transactionId: unknown;
  orderId: unknown;
  success: unknown;
  data: Record<string, any>;
} {
  // POST webhook sends nested `req.body.obj`
  if (req.body?.obj && typeof req.body.obj === "object") {
    const obj = req.body.obj as Record<string, any>;
    const concatenated = [
      obj.amount_cents,
      obj.created_at,
      obj.currency,
      obj.error_occured,
      obj.has_parent_transaction,
      obj.id,
      obj.integration_id,
      obj.is_3d_secure,
      obj.is_auth,
      obj.is_capture,
      obj.is_refunded,
      obj.is_standalone_payment,
      obj.is_voided,
      obj.order?.id,
      obj.owner,
      obj.pending,
      obj.source_data?.pan,
      obj.source_data?.sub_type,
      obj.source_data?.type,
      obj.success,
    ]
      .map((val) => String(val ?? ""))
      .join("");

    return {
      concatenated,
      transactionId: obj.id ?? null,
      orderId: obj.order?.id ?? null,
      success: obj.success ?? null,
      data: obj,
    };
  }

  // GET redirect callback sends flat query params (`source_data.pan`, `order`, etc.)
  const query = (Object.keys(req.query || {}).length > 0
    ? req.query
    : req.body || {}) as Record<string, any>;
  const rawOrderId = query["order"] ?? query["order.id"] ?? query["order_id"] ?? null;
  const concatenated = [
    query["amount_cents"],
    query["created_at"],
    query["currency"],
    query["error_occured"],
    query["has_parent_transaction"],
    query["id"],
    query["integration_id"],
    query["is_3d_secure"],
    query["is_auth"],
    query["is_capture"],
    query["is_refunded"],
    query["is_standalone_payment"],
    query["is_voided"],
    rawOrderId,
    query["owner"],
    query["pending"],
    query["source_data.pan"],
    query["source_data.sub_type"],
    query["source_data.type"],
    query["success"],
  ]
    .map((val) => String(val ?? ""))
    .join("");

  return {
    concatenated,
    transactionId: query["id"] ?? null,
    orderId: rawOrderId,
    success: query["success"] ?? null,
    data: query,
  };
}

// 1. Geidea Callback Handler (POST & GET)
export async function gediaCallback(req: Request, res: Response) {
  const db = req.db;
  const payload = { ...req.query, ...req.body };

  // Fetch tenant Geidea settings
  const config = db ? await db.select().from(gedia).limit(1) : [];
  const gediaSettings = config[0] || null;

  console.log(`[Geidea Callback - Subdomain: ${req.subdomain}] Received:`, payload);

  return SuccessResponse(
    res,
    {
      gateway: "gedia",
      subdomain: req.subdomain,
      received: true,
      order_id: payload.orderId || payload.merchantReferenceId || null,
      status: payload.status || payload.orderStatus || "SUCCESS",
      configured: Boolean(gediaSettings),
      data: payload,
    },
    200
  );
}

// 2. Paymob Callback Handler (POST & GET)
export async function paymobCallback(req: Request, res: Response) {
  const db = req.db;
  const queryHmac = (req.query.hmac as string) || "";
  const bodyHmac = req.body?.hmac || req.body?.obj?.hmac || "";
  const receivedHmac = String(queryHmac || bodyHmac).trim();

  // Fetch tenant Paymob settings
  const config = db ? await db.select().from(paymob).limit(1) : [];
  const paymobSettings = config[0] || null;

  const {
    concatenated,
    transactionId,
    orderId,
    success,
    data: transactionData,
  } = buildPaymobCallbackContext(req);

  let isValidHmac = false;

  if (paymobSettings?.hmac && receivedHmac && concatenated) {
    const calculatedHmac = crypto
      .createHmac("sha512", paymobSettings.hmac)
      .update(concatenated)
      .digest("hex");

    isValidHmac = timingSafeHexEqual(calculatedHmac, receivedHmac);
  }

  console.log(`[Paymob Callback - Subdomain: ${req.subdomain}] Verified: ${isValidHmac}`);

  return SuccessResponse(
    res,
    {
      gateway: "paymob",
      subdomain: req.subdomain,
      received: true,
      verified: isValidHmac,
      transaction_id: transactionId,
      success,
      order_id: orderId,
      data: transactionData,
    },
    200
  );
}

// 3. Kashier Callback Handler (POST & GET)
export async function kashierCallback(req: Request, res: Response) {
  const db = req.db;
  const payload = { ...req.query, ...req.body };
  const headerSignature =
    typeof req.headers["x-kashier-signature"] === "string"
      ? req.headers["x-kashier-signature"]
      : "";
  const receivedSignature = String(payload.signature || headerSignature || "").trim();

  // Fetch tenant Kashier settings
  const config = db ? await db.select().from(kashier).limit(1) : [];
  const kashierSettings = config[0] || null;

  let isValidSignature = false;

  if (kashierSettings?.secret_key && receivedSignature) {
    // Generate signature from parameters (excluding signature and mode)
    const keys = Object.keys(payload)
      .filter((k) => k !== "signature" && k !== "mode")
      .sort();

    const queryString = keys.map((k) => `${k}=${payload[k]}`).join("&");
    const calculatedSignature = crypto
      .createHmac("sha256", kashierSettings.secret_key)
      .update(queryString)
      .digest("hex");

    isValidSignature = timingSafeHexEqual(calculatedSignature, receivedSignature);
  }

  console.log(`[Kashier Callback - Subdomain: ${req.subdomain}] Verified: ${isValidSignature}`);

  return SuccessResponse(
    res,
    {
      gateway: "kashier",
      subdomain: req.subdomain,
      received: true,
      verified: isValidSignature,
      order_id: payload.orderId || payload.merchantOrderId || null,
      payment_status: payload.paymentStatus || payload.status || null,
      data: payload,
    },
    200
  );
}

// 4. Fawry Callback Handler (POST & GET)
export async function fawryCallback(req: Request, res: Response) {
  const db = req.db;
  const payload = { ...req.query, ...req.body };

  // Fetch tenant Fawry settings
  const config = db ? await db.select().from(fawry).limit(1) : [];
  const fawrySettings = config[0] || null;

  let isValidSignature = false;

  const fawryRefNumber = String(payload.fawryRefNumber ?? "");
  const merchantRefNumber = String(payload.merchantRefNumber ?? payload.merchantRefNum ?? "");
  const paymentAmount = formatFawryAmount(payload.paymentAmount);
  const orderAmount = formatFawryAmount(payload.orderAmount);
  const orderStatus = String(payload.orderStatus ?? "");
  const paymentMethod = String(payload.paymentMethod ?? "");
  const additionalAmount = formatFawryAmount(payload.additionalAmount);
  const messageSignature = String(payload.messageSignature ?? "").trim();

  if (fawrySettings?.merchant_secret_key && messageSignature) {
    const rawString =
      fawryRefNumber +
      merchantRefNumber +
      paymentAmount +
      orderAmount +
      orderStatus +
      paymentMethod +
      additionalAmount +
      fawrySettings.merchant_secret_key;

    const calculatedSignature = crypto
      .createHash("sha256")
      .update(rawString)
      .digest("hex");

    isValidSignature = timingSafeHexEqual(calculatedSignature, messageSignature);
  }

  console.log(`[Fawry Callback - Subdomain: ${req.subdomain}] Verified: ${isValidSignature}, Status: ${orderStatus}`);

  return SuccessResponse(
    res,
    {
      gateway: "fawry",
      subdomain: req.subdomain,
      received: true,
      verified: isValidSignature,
      order_status: orderStatus || "RECEIVED",
      fawry_ref_number: fawryRefNumber || null,
      merchant_ref_number: merchantRefNumber || null,
      data: payload,
    },
    200
  );
}
