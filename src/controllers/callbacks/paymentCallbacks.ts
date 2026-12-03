import { Request, Response } from "express";
import crypto from "crypto";
import { eq, inArray } from "drizzle-orm";
import { MySql2Database } from "drizzle-orm/mysql2";
import * as tenantSchema from "../../models/schema";
import { fawry, gedia, kashier, orders, paymob } from "../../models/schema";
import { BadRequest, NotFound, UnauthorizedError } from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  finalizeConfirmedGatewayOrder,
  incrementProductSellerCountForOrder,
} from "../../services/orderConfirmationService";

function timingSafeStringEqual(expected: string, received: string, caseInsensitive = false): boolean {
  if (!expected || !received) return false;
  const a = caseInsensitive ? expected.toLowerCase() : expected;
  const b = caseInsensitive ? received.toLowerCase() : received;
  const expectedBuf = Buffer.from(a, "utf8");
  const receivedBuf = Buffer.from(b, "utf8");
  return (
    expectedBuf.length === receivedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, receivedBuf)
  );
}

function parseBool(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.trim().toLowerCase() === "true";
  return false;
}

function formatAmount2(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : "";
}

function toStringList(values: unknown[]): string[] {
  return Array.from(
    new Set(
      values
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
        .map((v) => String(v).trim())
    )
  );
}

async function findOrderForCallback(
  db: MySql2Database<typeof tenantSchema>,
  candidateTransactionIds: unknown[],
  fallbackOrderIds: unknown[]
) {
  const txIds = toStringList(candidateTransactionIds);
  if (txIds.length > 0) {
    const [byTx] = await db
      .select()
      .from(orders)
      .where(inArray(orders.transaction_id, txIds))
      .limit(1);
    if (byTx) return byTx;
  }

  const orderIds = toStringList(fallbackOrderIds);
  if (orderIds.length > 0) {
    const [byId] = await db
      .select()
      .from(orders)
      .where(inArray(orders.id, orderIds))
      .limit(1);
    if (byId) return byId;
  }

  return null;
}

async function applyCallbackOrderOutcome(
  req: Request,
  order: typeof orders.$inferSelect,
  outcome: "approve" | "faild" | "pending"
): Promise<{ status: typeof orders.$inferSelect.status; alreadyProcessed: boolean }> {
  const db = req.db;

  if (outcome === "approve") {
    if (order.status === "approve") {
      return { status: "approve", alreadyProcessed: true };
    }
    const wasUnconfirmed = order.status === "faild";
    await db.update(orders).set({ status: "approve" }).where(eq(orders.id, order.id));
    await incrementProductSellerCountForOrder(db, order.id);

    if (wasUnconfirmed) {
      await finalizeConfirmedGatewayOrder({
        db,
        subdomain: req.subdomain,
        tenantId: req.tenant?.id,
        order: { ...order, status: "approve" },
      });
    }
    return { status: "approve", alreadyProcessed: false };
  }

  if (outcome === "faild") {
    if (order.status === "approve") {
      return { status: "approve", alreadyProcessed: true };
    }
    if (order.status !== "faild") {
      await db.update(orders).set({ status: "faild" }).where(eq(orders.id, order.id));
    }
    return { status: "faild", alreadyProcessed: order.status === "faild" };
  }

  return { status: order.status, alreadyProcessed: false };
}

function buildPaymobCallbackContext(req: Request): {
  concatenated: string;
  transactionId: string | null;
  paymobOrderId: string | null;
  merchantOrderId: string | null;
  data: Record<string, any>;
} {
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
      transactionId: obj.id !== undefined && obj.id !== null ? String(obj.id) : null,
      paymobOrderId:
        obj.order?.id !== undefined && obj.order?.id !== null ? String(obj.order.id) : null,
      merchantOrderId:
        obj.order?.merchant_order_id !== undefined && obj.order?.merchant_order_id !== null
          ? String(obj.order.merchant_order_id)
          : null,
      data: obj,
    };
  }

  const query = (Object.keys(req.query || {}).length > 0
    ? req.query
    : req.body || {}) as Record<string, any>;
  const rawOrderId = query["order"] ?? query["order.id"] ?? query["order_id"] ?? null;
  const rawMerchantOrderId = query["merchant_order_id"] ?? null;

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
    transactionId: query["id"] !== undefined && query["id"] !== null ? String(query["id"]) : null,
    paymobOrderId: rawOrderId !== null ? String(rawOrderId) : null,
    merchantOrderId: rawMerchantOrderId !== null ? String(rawMerchantOrderId) : null,
    data: query,
  };
}

// 1. Geidea Callback Handler (POST & GET)
export async function gediaCallback(req: Request, res: Response) {
  const db = req.db;
  const payload = { ...req.query, ...req.body } as Record<string, any>;

  const [gediaSettings] = await db.select().from(gedia).limit(1);
  if (!gediaSettings || !gediaSettings.public_key || !gediaSettings.api_password) {
    throw new BadRequest("Geidea configuration is not set up");
  }

  const orderPayload =
    payload.order && typeof payload.order === "object"
      ? (payload.order as Record<string, any>)
      : payload;

  const receivedSignature = String(payload.signature ?? orderPayload.signature ?? "").trim();
  if (!receivedSignature) {
    throw new UnauthorizedError("Missing Geidea signature");
  }

  const orderAmount = formatAmount2(orderPayload.amount ?? payload.amount);
  const orderCurrency = String(orderPayload.currency ?? payload.currency ?? "");
  const geideaOrderId = String(orderPayload.orderId ?? payload.orderId ?? "");
  const rawStatus = String(orderPayload.status ?? payload.status ?? "");
  const merchantReferenceId = String(
    orderPayload.merchantReferenceId ?? payload.merchantReferenceId ?? ""
  );
  const timeStamp = String(payload.timeStamp ?? orderPayload.timeStamp ?? payload.timestamp ?? "");
  const sessionId = String(orderPayload.sessionId ?? payload.sessionId ?? "");

  const stringToSign = `${gediaSettings.public_key}${orderAmount}${orderCurrency}${geideaOrderId}${rawStatus}${merchantReferenceId}${timeStamp}`;
  const calculatedSignature = crypto
    .createHmac("sha256", gediaSettings.api_password)
    .update(stringToSign)
    .digest("base64");

  if (!timingSafeStringEqual(calculatedSignature, receivedSignature)) {
    throw new UnauthorizedError("Invalid Geidea signature");
  }

  const order = await findOrderForCallback(
    db,
    [sessionId, geideaOrderId, merchantReferenceId],
    [merchantReferenceId]
  );
  if (!order) {
    throw new NotFound("Order not found for this Geidea transaction");
  }

  const normalizedStatus = rawStatus.trim().toLowerCase();
  const detailedStatus = String(
    orderPayload.detailedStatus ?? payload.detailedStatus ?? ""
  )
    .trim()
    .toLowerCase();
  const responseCode = String(orderPayload.responseCode ?? payload.responseCode ?? "").trim();

  let outcome: "approve" | "faild" | "pending" = "pending";
  if (normalizedStatus === "success" || detailedStatus === "paid" || responseCode === "000") {
    outcome = "approve";
  } else if (["failed", "expired", "cancelled", "canceled"].includes(normalizedStatus)) {
    outcome = "faild";
  }

  const result = await applyCallbackOrderOutcome(req, order, outcome);

  return SuccessResponse(
    res,
    {
      gateway: "gedia",
      subdomain: req.subdomain,
      received: true,
      verified: true,
      order_id: order.id,
      transaction_id: order.transaction_id,
      status: result.status,
      already_processed: result.alreadyProcessed,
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

  const [paymobSettings] = await db.select().from(paymob).limit(1);
  if (!paymobSettings || !paymobSettings.hmac) {
    throw new BadRequest("Paymob configuration is not set up");
  }

  if (!receivedHmac) {
    throw new UnauthorizedError("Missing Paymob HMAC signature");
  }

  const {
    concatenated,
    transactionId,
    paymobOrderId,
    merchantOrderId,
    data: transactionData,
  } = buildPaymobCallbackContext(req);

  const calculatedHmac = crypto
    .createHmac("sha512", paymobSettings.hmac)
    .update(concatenated)
    .digest("hex");

  if (!timingSafeStringEqual(calculatedHmac, receivedHmac, true)) {
    throw new UnauthorizedError("Invalid Paymob HMAC signature");
  }

  const order = await findOrderForCallback(
    db,
    [transactionId, paymobOrderId],
    [merchantOrderId]
  );
  if (!order) {
    throw new NotFound("Order not found for this Paymob transaction");
  }

  const isSuccess = parseBool(transactionData.success);
  const isPending = parseBool(transactionData.pending);
  const hasError = parseBool(transactionData.error_occured);
  const isRefunded = parseBool(transactionData.is_refunded);
  const isVoided = parseBool(transactionData.is_voided);

  let outcome: "approve" | "faild" | "pending" = "pending";
  if (isSuccess && !isPending && !hasError && !isRefunded && !isVoided) {
    outcome = "approve";
  } else if (!isPending && (!isSuccess || hasError)) {
    outcome = "faild";
  }

  const callbackIntegrationId = String(transactionData.integration_id ?? "").trim();
  const sourceType = String(
    transactionData.source_data?.type ?? transactionData["source_data.type"] ?? ""
  )
    .trim()
    .toLowerCase();
  const isWalletTransaction =
    sourceType === "wallet" ||
    (Boolean(paymobSettings.wallet_integration_id) &&
      callbackIntegrationId === String(paymobSettings.wallet_integration_id).trim());

  const result = await applyCallbackOrderOutcome(req, order, outcome);

  return SuccessResponse(
    res,
    {
      gateway: "paymob",
      payment_channel: isWalletTransaction ? "wallet" : "card",
      subdomain: req.subdomain,
      received: true,
      verified: true,
      order_id: order.id,
      transaction_id: order.transaction_id,
      status: result.status,
      already_processed: result.alreadyProcessed,
      data: transactionData,
    },
    200
  );
}

// 3. Kashier Callback Handler (POST & GET)
export async function kashierCallback(req: Request, res: Response) {
  const db = req.db;
  const payload = { ...req.query, ...req.body } as Record<string, any>;
  const headerSignature =
    typeof req.headers["x-kashier-signature"] === "string"
      ? req.headers["x-kashier-signature"]
      : "";
  const receivedSignature = String(payload.signature || headerSignature || "").trim();

  const [kashierSettings] = await db.select().from(kashier).limit(1);
  if (!kashierSettings || (!kashierSettings.secret_key && !kashierSettings.api_key)) {
    throw new BadRequest("Kashier configuration is not set up");
  }

  if (!receivedSignature) {
    throw new UnauthorizedError("Missing Kashier signature");
  }

  const excludedKeys = new Set(["signature", "mode", "subdomain"]);
  const keys = Object.keys(payload)
    .filter((k) => !excludedKeys.has(k))
    .sort();
  const queryString = keys.map((k) => `${k}=${payload[k]}`).join("&");

  const secretCandidates = [kashierSettings.secret_key, kashierSettings.api_key].filter(Boolean);
  const isValidSignature = secretCandidates.some((secret) => {
    const calculated = crypto.createHmac("sha256", secret).update(queryString).digest("hex");
    return timingSafeStringEqual(calculated, receivedSignature, true);
  });

  if (!isValidSignature) {
    throw new UnauthorizedError("Invalid Kashier signature");
  }

  const order = await findOrderForCallback(
    db,
    [payload.merchantOrderId, payload.orderId, payload.transactionId, payload.orderReference],
    [payload.merchantOrderId, payload.orderId]
  );
  if (!order) {
    throw new NotFound("Order not found for this Kashier transaction");
  }

  const statusUpper = String(payload.paymentStatus || payload.status || "")
    .trim()
    .toUpperCase();

  let outcome: "approve" | "faild" | "pending" = "pending";
  if (["SUCCESS", "PAID", "CAPTURED"].includes(statusUpper)) {
    outcome = "approve";
  } else if (["FAILED", "FAILURE", "DECLINED", "CANCELLED", "CANCELED", "EXPIRED"].includes(statusUpper)) {
    outcome = "faild";
  }

  const result = await applyCallbackOrderOutcome(req, order, outcome);

  return SuccessResponse(
    res,
    {
      gateway: "kashier",
      subdomain: req.subdomain,
      received: true,
      verified: true,
      order_id: order.id,
      transaction_id: order.transaction_id,
      payment_status: payload.paymentStatus || payload.status || null,
      status: result.status,
      already_processed: result.alreadyProcessed,
      data: payload,
    },
    200
  );
}

// 4. Fawry Callback Handler (POST & GET)
export async function fawryCallback(req: Request, res: Response) {
  const db = req.db;
  const payload = { ...req.query, ...req.body } as Record<string, any>;

  const [fawrySettings] = await db.select().from(fawry).limit(1);
  if (!fawrySettings || !fawrySettings.merchant_secret_key) {
    throw new BadRequest("Fawry configuration is not set up");
  }

  const fawryRefNumber = String(payload.fawryRefNumber ?? payload.referenceNumber ?? "");
  const merchantRefNumber = String(payload.merchantRefNumber ?? payload.merchantRefNum ?? "");
  const paymentAmount = formatAmount2(payload.paymentAmount);
  const orderAmount = formatAmount2(payload.orderAmount);
  const orderStatus = String(payload.orderStatus ?? "");
  const paymentMethod = String(payload.paymentMethod ?? "");
  const additionalAmount = formatAmount2(payload.additionalAmount);
  const receivedSignature = String(payload.messageSignature ?? payload.signature ?? "").trim();

  if (!receivedSignature) {
    throw new UnauthorizedError("Missing Fawry signature");
  }

  const rawWithAdditional =
    fawryRefNumber +
    merchantRefNumber +
    paymentAmount +
    orderAmount +
    orderStatus +
    paymentMethod +
    additionalAmount +
    fawrySettings.merchant_secret_key;

  const rawWithoutAdditional =
    fawryRefNumber +
    merchantRefNumber +
    paymentAmount +
    orderAmount +
    orderStatus +
    paymentMethod +
    fawrySettings.merchant_secret_key;

  const isValidSignature = [rawWithAdditional, rawWithoutAdditional].some((raw) => {
    const calculated = crypto.createHash("sha256").update(raw).digest("hex");
    return timingSafeStringEqual(calculated, receivedSignature, true);
  });

  if (!isValidSignature) {
    throw new UnauthorizedError("Invalid Fawry signature");
  }

  const order = await findOrderForCallback(
    db,
    [fawryRefNumber, merchantRefNumber],
    [merchantRefNumber]
  );
  if (!order) {
    throw new NotFound("Order not found for this Fawry transaction");
  }

  const statusUpper = orderStatus.trim().toUpperCase();
  let outcome: "approve" | "faild" | "pending" = "pending";
  if (statusUpper === "PAID") {
    outcome = "approve";
  } else if (["FAILED", "EXPIRED", "CANCELED", "CANCELLED", "REFUNDED"].includes(statusUpper)) {
    outcome = "faild";
  }

  const result = await applyCallbackOrderOutcome(req, order, outcome);

  return SuccessResponse(
    res,
    {
      gateway: "fawry",
      subdomain: req.subdomain,
      received: true,
      verified: true,
      order_id: order.id,
      transaction_id: order.transaction_id,
      order_status: orderStatus || "RECEIVED",
      status: result.status,
      already_processed: result.alreadyProcessed,
      fawry_ref_number: fawryRefNumber || null,
      merchant_ref_number: merchantRefNumber || null,
      data: payload,
    },
    200
  );
}
