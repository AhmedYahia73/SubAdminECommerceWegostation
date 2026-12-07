"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveGatewayName = resolveGatewayName;
exports.initiateGatewayPayment = initiateGatewayPayment;
const crypto_1 = __importDefault(require("crypto"));
const axios_1 = __importDefault(require("axios"));
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
const GEIDEA_ENV_CONFIG = {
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
function resolveGatewayName(paymentMethod) {
    const normalized = paymentMethod.trim().toLowerCase();
    if (normalized === "paymob")
        return "paymob";
    if (normalized === "paymob_wallet" || normalized === "vodafone_cash")
        return "paymob_wallet";
    if (normalized === "fawry")
        return "fawry";
    if (normalized === "gedia" || normalized === "geidea")
        return "gedia";
    if (normalized === "kashier")
        return "kashier";
    return null;
}
function buildCallbackUrl(req, storedTemplate, defaultApiPath) {
    const host = req.get("host") || `${req.subdomain}.wegostores.com`;
    const origin = `${req.protocol}://${host}`;
    const template = (storedTemplate || "").trim();
    let url;
    if (template.startsWith("http://") || template.startsWith("https://")) {
        url = template.replace("{subdomain}", req.subdomain);
    }
    else {
        url = `${origin}${defaultApiPath}`;
    }
    const parsed = new URL(url);
    if (!parsed.searchParams.has("subdomain") && req.subdomain) {
        parsed.searchParams.set("subdomain", req.subdomain);
    }
    return parsed.toString();
}
function splitCustomerName(fullName) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0)
        return { firstName: "Customer", lastName: "User" };
    if (parts.length === 1)
        return { firstName: parts[0], lastName: parts[0] };
    return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}
function formatGeideaTimestamp(date = new Date()) {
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
function extractAxiosErrorMessage(err, fallback) {
    if (axios_1.default.isAxiosError(err)) {
        const data = err.response?.data;
        if (typeof data === "string" && data.trim())
            return data.trim();
        if (data && typeof data === "object") {
            const msg = data.message ||
                data.detail ||
                data.statusDescription ||
                data.detailedResponseMessage ||
                data.responseMessage;
            if (typeof msg === "string" && msg.trim())
                return msg.trim();
        }
        if (err.message)
            return err.message;
    }
    return fallback;
}
function normalizeEgyptWalletPhone(rawPhone) {
    const cleaned = rawPhone.replace(/[\s\-()]/g, "").trim();
    let normalized = cleaned;
    if (normalized.startsWith("+20") && normalized.length === 13) {
        normalized = `0${normalized.slice(3)}`;
    }
    else if (normalized.startsWith("0020") && normalized.length === 14) {
        normalized = `0${normalized.slice(4)}`;
    }
    else if (normalized.startsWith("20") && normalized.length === 12) {
        normalized = `0${normalized.slice(2)}`;
    }
    if (!/^\d{10,15}$/.test(normalized)) {
        throw new Errors_1.BadRequest("A valid mobile wallet phone number is required for Vodafone Cash payment");
    }
    return normalized;
}
async function getPaymobConfig(db) {
    const [config] = await db.select().from(schema_1.paymob).limit(1);
    if (!config)
        throw new Errors_1.NotFound("Paymob payment gateway is not configured");
    if (!config.api_key) {
        throw new Errors_1.BadRequest("Paymob configuration is incomplete");
    }
    return config;
}
async function createPaymobOrderAndKey(params) {
    const amountCents = Math.round(params.amount * 100);
    const { firstName, lastName } = splitCustomerName(params.customer.name);
    // 1. Auth token
    const authResp = await axios_1.default.post("https://accept.paymob.com/api/auth/tokens", {
        api_key: params.apiKey,
    });
    const authToken = authResp.data?.token;
    if (!authToken) {
        throw new Errors_1.BadRequest("Failed to obtain Paymob authentication token");
    }
    // 2. Register order
    const orderResp = await axios_1.default.post("https://accept.paymob.com/api/ecommerce/orders", {
        auth_token: authToken,
        delivery_needed: "false",
        amount_cents: amountCents,
        currency: "EGP",
        merchant_order_id: params.orderId,
        items: [],
    });
    const paymobOrderId = orderResp.data?.id;
    if (!paymobOrderId) {
        throw new Errors_1.BadRequest("Failed to register order with Paymob");
    }
    // 3. Payment key
    const keyResp = await axios_1.default.post("https://accept.paymob.com/api/acceptance/payment_keys", {
        auth_token: authToken,
        amount_cents: amountCents,
        expiration: 3600,
        order_id: paymobOrderId,
        billing_data: {
            apartment: "NA",
            email: params.customer.email?.trim() || "customer@wegostores.com",
            floor: params.address.floor?.trim() || "NA",
            first_name: firstName,
            street: params.address.street?.trim() || params.address.address?.trim() || "NA",
            building: params.address.building_num?.trim() || "NA",
            phone_number: params.customer.phone.trim() || "01000000000",
            shipping_method: "NA",
            postal_code: "NA",
            city: "Cairo",
            country: "EG",
            last_name: lastName,
            state: "NA",
        },
        currency: "EGP",
        integration_id: Number(params.integrationId),
    });
    const paymentToken = keyResp.data?.token;
    if (!paymentToken) {
        throw new Errors_1.BadRequest("Failed to generate Paymob payment key");
    }
    return {
        paymobOrderId: String(paymobOrderId),
        paymentToken,
    };
}
async function initiatePaymobPayment(input) {
    const config = await getPaymobConfig(input.db);
    if (!config.status)
        throw new Errors_1.BadRequest("Paymob payment gateway is currently disabled");
    if (!config.integration_id || !config.iframe_id) {
        throw new Errors_1.BadRequest("Paymob card configuration (integration_id / iframe_id) is incomplete");
    }
    try {
        const { paymobOrderId, paymentToken } = await createPaymobOrderAndKey({
            apiKey: config.api_key,
            integrationId: config.integration_id,
            orderId: input.orderId,
            amount: input.amount,
            customer: input.customer,
            address: input.address,
        });
        return {
            gateway: "paymob",
            transaction_id: paymobOrderId,
            payment_url: `https://accept.paymob.com/api/acceptance/iframes/${config.iframe_id}?payment_token=${paymentToken}`,
        };
    }
    catch (err) {
        if (err instanceof Errors_1.BadRequest || err instanceof Errors_1.NotFound)
            throw err;
        throw new Errors_1.BadRequest(extractAxiosErrorMessage(err, "Paymob payment initialization failed"));
    }
}
async function initiatePaymobWalletPayment(input) {
    const config = await getPaymobConfig(input.db);
    if (!config.wallet_status) {
        throw new Errors_1.BadRequest("Paymob Mobile Wallet (Vodafone Cash) is currently disabled");
    }
    if (!config.wallet_integration_id) {
        throw new Errors_1.BadRequest("Paymob Mobile Wallet (Vodafone Cash) integration_id is not configured");
    }
    const rawWalletPhone = (input.walletPhone || input.customer.phone || "").trim();
    const walletPhone = normalizeEgyptWalletPhone(rawWalletPhone);
    try {
        const { paymobOrderId, paymentToken } = await createPaymobOrderAndKey({
            apiKey: config.api_key,
            integrationId: config.wallet_integration_id,
            orderId: input.orderId,
            amount: input.amount,
            customer: input.customer,
            address: input.address,
        });
        // 4. Pay with Mobile Wallet (Classic Accept API)
        const payResp = await axios_1.default.post("https://accept.paymob.com/api/acceptance/payments/pay", {
            source: {
                identifier: walletPhone,
                subtype: "WALLET",
            },
            payment_token: paymentToken,
        });
        const payData = payResp.data || {};
        const redirectUrl = (typeof payData.redirect_url === "string" && payData.redirect_url.trim()) ||
            (typeof payData.iframe_redirection_url === "string" && payData.iframe_redirection_url.trim()) ||
            "";
        if (!redirectUrl) {
            const errorDetail = payData.data?.message ||
                payData.detail ||
                payData.message ||
                "Paymob Mobile Wallet did not return a redirect URL";
            throw new Errors_1.BadRequest(errorDetail);
        }
        return {
            gateway: "paymob_wallet",
            transaction_id: paymobOrderId,
            payment_url: redirectUrl,
        };
    }
    catch (err) {
        if (err instanceof Errors_1.BadRequest || err instanceof Errors_1.NotFound)
            throw err;
        throw new Errors_1.BadRequest(extractAxiosErrorMessage(err, "Paymob Mobile Wallet (Vodafone Cash) initialization failed"));
    }
}
async function initiateFawryPayment(input) {
    const [config] = await input.db.select().from(schema_1.fawry).limit(1);
    if (!config)
        throw new Errors_1.NotFound("Fawry payment gateway is not configured");
    if (!config.status)
        throw new Errors_1.BadRequest("Fawry payment gateway is currently disabled");
    if (!config.merchant_code || !config.merchant_secret_key) {
        throw new Errors_1.BadRequest("Fawry configuration is incomplete");
    }
    const baseUrl = config.fawry_base_url === "Live"
        ? "https://www.atfawry.com"
        : "https://atfawry.fawrystaging.com";
    const returnUrl = buildCallbackUrl(input.req, config.callback_url, "/api/fawry_callback");
    const formattedAmount = input.amount.toFixed(2);
    const merchantRefNum = input.orderId;
    const customerProfileId = "";
    const itemId = input.orderId;
    const quantity = 1;
    const signatureSource = `${config.merchant_code}${merchantRefNum}${customerProfileId}${returnUrl}${itemId}${quantity}${formattedAmount}${config.merchant_secret_key}`;
    const signature = crypto_1.default.createHash("sha256").update(signatureSource).digest("hex");
    try {
        const resp = await axios_1.default.post(`${baseUrl}/fawrypay-api/api/payments/init`, {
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
                throw new Errors_1.BadRequest(data.statusDescription || "Fawry payment initialization failed");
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
        throw new Errors_1.BadRequest("Invalid response from Fawry payment gateway");
    }
    catch (err) {
        if (err instanceof Errors_1.BadRequest || err instanceof Errors_1.NotFound)
            throw err;
        throw new Errors_1.BadRequest(extractAxiosErrorMessage(err, "Fawry payment initialization failed"));
    }
}
async function initiateGeideaPayment(input) {
    const [config] = await input.db.select().from(schema_1.gedia).limit(1);
    if (!config)
        throw new Errors_1.NotFound("Geidea payment gateway is not configured");
    if (!config.status)
        throw new Errors_1.BadRequest("Geidea payment gateway is currently disabled");
    if (!config.public_key || !config.api_password) {
        throw new Errors_1.BadRequest("Geidea configuration is incomplete");
    }
    const envConfig = GEIDEA_ENV_CONFIG[config.environment] || GEIDEA_ENV_CONFIG.egypt;
    const formattedAmount = input.amount.toFixed(2);
    const timestamp = formatGeideaTimestamp();
    const callbackUrl = buildCallbackUrl(input.req, config.callback_url, "/api/gedia_callback");
    const signatureData = `${config.public_key}${formattedAmount}${envConfig.currency}${input.orderId}${timestamp}`;
    const signature = crypto_1.default
        .createHmac("sha256", config.api_password)
        .update(signatureData)
        .digest("base64");
    const authHeader = `Basic ${Buffer.from(`${config.public_key}:${config.api_password}`).toString("base64")}`;
    try {
        const resp = await axios_1.default.post(`${envConfig.apiBase}/payment-intent/api/v2/direct/session`, {
            amount: Number(formattedAmount),
            currency: envConfig.currency,
            timestamp,
            merchantReferenceId: input.orderId,
            signature,
            callbackUrl,
            returnUrl: callbackUrl,
            language: "en",
        }, {
            headers: {
                Authorization: authHeader,
                "Content-Type": "application/json",
            },
        });
        const sessionId = resp.data?.session?.id;
        if (!sessionId) {
            throw new Errors_1.BadRequest(resp.data?.detailedResponseMessage ||
                resp.data?.responseMessage ||
                "Failed to create Geidea payment session");
        }
        return {
            gateway: "gedia",
            transaction_id: String(sessionId),
            payment_url: `${envConfig.hppBase}/hpp/checkout/?${encodeURIComponent(sessionId)}`,
        };
    }
    catch (err) {
        if (err instanceof Errors_1.BadRequest || err instanceof Errors_1.NotFound)
            throw err;
        throw new Errors_1.BadRequest(extractAxiosErrorMessage(err, "Geidea payment initialization failed"));
    }
}
async function initiateKashierPayment(input) {
    const [config] = await input.db.select().from(schema_1.kashier).limit(1);
    if (!config)
        throw new Errors_1.NotFound("Kashier payment gateway is not configured");
    if (!config.status)
        throw new Errors_1.BadRequest("Kashier payment gateway is currently disabled");
    if (!config.merchant_id || !config.api_key || !config.secret_key) {
        throw new Errors_1.BadRequest("Kashier configuration is incomplete");
    }
    const formattedAmount = input.amount.toFixed(2);
    const currency = "EGP";
    const callbackUrl = buildCallbackUrl(input.req, config.callback_url, "/api/kashier_callback");
    const path = `/?payment=${config.merchant_id}.${input.orderId}.${formattedAmount}.${currency}`;
    const hash = crypto_1.default.createHmac("sha256", config.api_key).update(path).digest("hex");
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
async function initiateGatewayPayment(input) {
    if (!(input.amount > 0)) {
        throw new Errors_1.BadRequest("Order total must be greater than 0 for online payment");
    }
    switch (input.gateway) {
        case "paymob":
            return initiatePaymobPayment(input);
        case "paymob_wallet":
            return initiatePaymobWalletPayment(input);
        case "fawry":
            return initiateFawryPayment(input);
        case "gedia":
            return initiateGeideaPayment(input);
        case "kashier":
            return initiateKashierPayment(input);
    }
}
