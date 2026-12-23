"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSettings = getSettings;
exports.createOrUpdateSettings = createOrUpdateSettings;
const drizzle_orm_1 = require("drizzle-orm");
const crypto_1 = require("crypto");
const schema_1 = require("../../models/schema");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const imageService_1 = require("../../services/imageService");
const localization_1 = require("../../utils/localization");
function normalizeNullableString(value) {
    if (value === null || value === undefined)
        return null;
    const trimmed = String(value).trim();
    return trimmed.length > 0 ? trimmed : null;
}
function normalizeNullableJson(value) {
    if (value === null || value === undefined || value === "")
        return null;
    const parsed = (0, localization_1.parseJsonIfNeeded)(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return Object.keys(parsed).length > 0 ? parsed : null;
    }
    return null;
}
function generateSettingsApiKey() {
    return `ws_${(0, crypto_1.randomUUID)()}_${(0, crypto_1.randomBytes)(16).toString("hex")}`;
}
function normalizeCurrency(value) {
    if (value === null || value === undefined)
        return "EGP";
    const trimmed = String(value).trim();
    return trimmed.length > 0 ? trimmed : "EGP";
}
function formatSettings(row, lang, includeApiKey = false, posEnabled = false) {
    const brandNameObj = row.brand_name ? (0, localization_1.parseJsonIfNeeded)(row.brand_name) : null;
    const { api_key, stock_purchase, online_with_pos, installment_interest_rate, installment_min_down_payment_percent, installment_max_months, ...rest } = row;
    return {
        ...rest,
        stockPurchase: Boolean(stock_purchase),
        onlineWithPos: Boolean(online_with_pos),
        installmentInterestRate: Number(installment_interest_rate ?? 0),
        installmentMinDownPaymentPercent: Number(installment_min_down_payment_percent ?? 0),
        installmentMaxMonths: Number(installment_max_months ?? 12),
        posEnabled: Boolean(posEnabled),
        currency: normalizeCurrency(row.currency),
        ...(includeApiKey ? { api_key: api_key || null } : {}),
        brand_name: brandNameObj,
        localized_brand_name: brandNameObj ? (0, localization_1.getLocalizedText)(brandNameObj, lang) : null,
        map_url: (0, localization_1.getGoogleMapsUrl)(row.lat, row.lng),
    };
}
async function getPosEnabled(db) {
    const [row] = await db.select({ enabled: schema_1.posSettings.enabled }).from(schema_1.posSettings).limit(1);
    return Boolean(row?.enabled);
}
// 1. Fetch Tenant Settings
async function getSettings(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const rows = await db.select().from(schema_1.settings).limit(1);
    let current = rows[0] ?? null;
    if (current && !current.api_key) {
        const generatedKey = generateSettingsApiKey();
        await db
            .update(schema_1.settings)
            .set({ api_key: generatedKey })
            .where((0, drizzle_orm_1.eq)(schema_1.settings.id, current.id));
        current = { ...current, api_key: generatedKey };
    }
    const posEnabled = await getPosEnabled(db);
    return (0, response_1.SuccessResponse)(res, { settings: current ? formatSettings(current, lang, true, posEnabled) : null }, 200);
}
// 2. Create (if empty) or Update (if exists) Tenant Settings
async function createOrUpdateSettings(req, res) {
    const db = req.db;
    const lang = (0, localization_1.extractLang)(req);
    const { whatsapp, instagram, tiktok, facebook, brand_name, logo, lat, lng, address, review_active, stockPurchase, onlineWithPos, installmentInterestRate, installmentMinDownPaymentPercent, installmentMaxMonths, currency, primaryColor, secondaryColor, } = req.body;
    const [existing, posEnabled] = await Promise.all([
        db.select().from(schema_1.settings).limit(1),
        getPosEnabled(db),
    ]);
    if (existing[0]) {
        if (!posEnabled &&
            ((stockPurchase !== undefined && Boolean(stockPurchase) !== Boolean(existing[0].stock_purchase)) ||
                (onlineWithPos !== undefined && Boolean(onlineWithPos) !== Boolean(existing[0].online_with_pos)) ||
                (installmentInterestRate !== undefined &&
                    Number(installmentInterestRate) !== Number(existing[0].installment_interest_rate ?? 0)) ||
                (installmentMinDownPaymentPercent !== undefined &&
                    Number(installmentMinDownPaymentPercent) !==
                        Number(existing[0].installment_min_down_payment_percent ?? 0)) ||
                (installmentMaxMonths !== undefined &&
                    Number(installmentMaxMonths) !== Number(existing[0].installment_max_months ?? 12)))) {
            throw new Errors_1.ForbiddenError("POS is not enabled");
        }
        const updateData = {};
        if (whatsapp !== undefined)
            updateData.whatsapp = normalizeNullableString(whatsapp);
        if (instagram !== undefined)
            updateData.instagram = normalizeNullableString(instagram);
        if (tiktok !== undefined)
            updateData.tiktok = normalizeNullableString(tiktok);
        if (facebook !== undefined)
            updateData.facebook = normalizeNullableString(facebook);
        if (brand_name !== undefined)
            updateData.brand_name = normalizeNullableJson(brand_name);
        if (lat !== undefined)
            updateData.lat = normalizeNullableString(lat);
        if (lng !== undefined)
            updateData.lng = normalizeNullableString(lng);
        if (address !== undefined)
            updateData.address = normalizeNullableString(address);
        if (review_active !== undefined)
            updateData.review_active = Boolean(review_active);
        if (stockPurchase !== undefined)
            updateData.stock_purchase = Boolean(stockPurchase);
        if (onlineWithPos !== undefined)
            updateData.online_with_pos = Boolean(onlineWithPos);
        if (installmentInterestRate !== undefined) {
            updateData.installment_interest_rate = Number(installmentInterestRate).toFixed(2);
        }
        if (installmentMinDownPaymentPercent !== undefined) {
            updateData.installment_min_down_payment_percent =
                Number(installmentMinDownPaymentPercent).toFixed(2);
        }
        if (installmentMaxMonths !== undefined) {
            updateData.installment_max_months = Math.trunc(Number(installmentMaxMonths));
        }
        if (currency !== undefined)
            updateData.currency = normalizeCurrency(currency);
        if (primaryColor !== undefined)
            updateData.primaryColor = String(primaryColor).trim();
        if (secondaryColor !== undefined) {
            updateData.secondaryColor = normalizeNullableString(secondaryColor);
        }
        if (req.file) {
            const uploadedUrl = await (0, imageService_1.updateImage)(req, req.file, "uploads", existing[0].logo);
            updateData.logo = uploadedUrl || null;
        }
        else if (logo !== undefined && logo !== existing[0].logo) {
            if (logo === null || String(logo).trim() === "") {
                await (0, imageService_1.deleteImage)(existing[0].logo);
                updateData.logo = null;
            }
            else {
                const uploadedUrl = await (0, imageService_1.updateImage)(req, logo, "uploads", existing[0].logo);
                updateData.logo = uploadedUrl || null;
            }
        }
        if (Object.keys(updateData).length > 0) {
            await db.update(schema_1.settings).set(updateData).where((0, drizzle_orm_1.eq)(schema_1.settings.id, existing[0].id));
        }
        const [updated] = await db
            .select()
            .from(schema_1.settings)
            .where((0, drizzle_orm_1.eq)(schema_1.settings.id, existing[0].id))
            .limit(1);
        return (0, response_1.SuccessResponse)(res, {
            message: "Settings updated successfully",
            settings: formatSettings(updated, lang, false, posEnabled),
        }, 200);
    }
    if (!posEnabled &&
        (stockPurchase === true ||
            onlineWithPos === true ||
            (installmentInterestRate !== undefined && Number(installmentInterestRate) > 0) ||
            (installmentMinDownPaymentPercent !== undefined && Number(installmentMinDownPaymentPercent) > 0) ||
            (installmentMaxMonths !== undefined && Number(installmentMaxMonths) !== 12))) {
        throw new Errors_1.ForbiddenError("POS is not enabled");
    }
    let logoUrl = null;
    if (req.file || (logo !== undefined && logo !== null && String(logo).trim() !== "")) {
        const uploadedUrl = await (0, imageService_1.uploadImage)(req, req.file || logo, "uploads");
        logoUrl = uploadedUrl || null;
    }
    await db.insert(schema_1.settings).values({
        whatsapp: normalizeNullableString(whatsapp),
        instagram: normalizeNullableString(instagram),
        tiktok: normalizeNullableString(tiktok),
        facebook: normalizeNullableString(facebook),
        brand_name: normalizeNullableJson(brand_name),
        logo: logoUrl,
        lat: normalizeNullableString(lat),
        lng: normalizeNullableString(lng),
        address: normalizeNullableString(address),
        review_active: review_active !== undefined ? Boolean(review_active) : false,
        stock_purchase: stockPurchase !== undefined ? Boolean(stockPurchase) : false,
        online_with_pos: onlineWithPos !== undefined ? Boolean(onlineWithPos) : false,
        installment_interest_rate: installmentInterestRate !== undefined ? Number(installmentInterestRate).toFixed(2) : "0.00",
        installment_min_down_payment_percent: installmentMinDownPaymentPercent !== undefined
            ? Number(installmentMinDownPaymentPercent).toFixed(2)
            : "0.00",
        installment_max_months: installmentMaxMonths !== undefined ? Math.trunc(Number(installmentMaxMonths)) : 12,
        api_key: generateSettingsApiKey(),
        currency: normalizeCurrency(currency),
        primaryColor: String(primaryColor).trim(),
        secondaryColor: normalizeNullableString(secondaryColor),
    });
    const [created] = await db.select().from(schema_1.settings).limit(1);
    return (0, response_1.SuccessResponse)(res, {
        message: "Settings created successfully",
        settings: formatSettings(created, lang, false, posEnabled),
    }, 201);
}
