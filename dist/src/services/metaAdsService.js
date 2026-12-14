"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.META_DATE_PRESETS = void 0;
exports.normalizeAdAccountId = normalizeAdAccountId;
exports.fetchMetaAdsInsights = fetchMetaAdsInsights;
const axios_1 = __importDefault(require("axios"));
const crypto_1 = require("crypto");
const schema_1 = require("../models/schema");
const Errors_1 = require("../Errors");
exports.META_DATE_PRESETS = [
    "today",
    "yesterday",
    "last_3d",
    "last_7d",
    "last_14d",
    "last_28d",
    "last_30d",
    "last_90d",
    "this_month",
    "last_month",
    "this_quarter",
    "last_quarter",
    "this_year",
    "last_year",
    "maximum",
];
const DEFAULT_API_VERSION = "v21.0";
const META_GRAPH_BASE_URL = "https://graph.facebook.com";
const PURCHASE_ACTION_CANDIDATES = [
    "purchase",
    "omni_purchase",
    "offsite_conversion.fb_pixel_purchase",
];
const LANDING_PAGE_VIEW_CANDIDATES = [
    "landing_page_view",
    "omni_landing_page_view",
];
const ADD_TO_CART_CANDIDATES = [
    "add_to_cart",
    "omni_add_to_cart",
    "offsite_conversion.fb_pixel_add_to_cart",
];
const INITIATE_CHECKOUT_CANDIDATES = [
    "initiate_checkout",
    "omni_initiated_checkout",
    "offsite_conversion.fb_pixel_initiate_checkout",
];
const LEAD_CANDIDATES = [
    "lead",
    "onsite_conversion.lead_grouped",
    "offsite_conversion.fb_pixel_lead",
];
function normalizeAdAccountId(adAccountId) {
    const cleaned = adAccountId.trim();
    return cleaned.startsWith("act_") ? cleaned : `act_${cleaned}`;
}
function normalizeApiVersion(apiVersion) {
    const cleaned = (apiVersion || DEFAULT_API_VERSION).trim();
    if (!cleaned)
        return DEFAULT_API_VERSION;
    return cleaned.startsWith("v") ? cleaned : `v${cleaned}`;
}
function buildAppSecretProof(accessToken, appSecret) {
    if (!appSecret || !appSecret.trim())
        return undefined;
    return (0, crypto_1.createHmac)("sha256", appSecret.trim()).update(accessToken).digest("hex");
}
function toNumber(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}
function round2(value) {
    if (!Number.isFinite(value))
        return 0;
    return Math.round(value * 100) / 100;
}
function safeDivide(numerator, denominator) {
    if (!denominator || denominator <= 0)
        return 0;
    return numerator / denominator;
}
function pickActionValue(actions, candidates) {
    if (!Array.isArray(actions) || actions.length === 0)
        return 0;
    for (const candidate of candidates) {
        const match = actions.find((a) => a.action_type === candidate);
        if (match) {
            return toNumber(match.value);
        }
    }
    return 0;
}
function getConversionCandidates(conversionAction) {
    const normalized = conversionAction.trim();
    if (!normalized || normalized === "purchase") {
        return PURCHASE_ACTION_CANDIDATES;
    }
    return [normalized, ...PURCHASE_ACTION_CANDIDATES.filter((c) => c !== normalized)];
}
function mapRawRowToMetrics(row, level, conversionAction) {
    const impressions = toNumber(row.impressions);
    const reach = toNumber(row.reach);
    const clicks = toNumber(row.clicks);
    const linkClicks = toNumber(row.inline_link_clicks);
    const spend = toNumber(row.spend);
    const conversionCandidates = getConversionCandidates(conversionAction);
    const conversions = pickActionValue(row.actions, conversionCandidates);
    const conversionValue = pickActionValue(row.action_values, conversionCandidates);
    const landingPageViews = pickActionValue(row.actions, LANDING_PAGE_VIEW_CANDIDATES);
    const addToCart = pickActionValue(row.actions, ADD_TO_CART_CANDIDATES);
    const initiateCheckout = pickActionValue(row.actions, INITIATE_CHECKOUT_CANDIDATES);
    const leads = pickActionValue(row.actions, LEAD_CANDIDATES);
    const clickDenominator = linkClicks > 0 ? linkClicks : clicks;
    const conversionRate = round2(safeDivide(conversions, clickDenominator) * 100);
    const landingPageConversionRate = round2(safeDivide(conversions, landingPageViews) * 100);
    const metaRoas = pickActionValue(row.purchase_roas, ["omni_purchase", "purchase"]);
    const calculatedRoas = safeDivide(conversionValue, spend);
    const roas = round2(calculatedRoas > 0 ? calculatedRoas : metaRoas);
    const metrics = {
        date_start: row.date_start ?? null,
        date_stop: row.date_stop ?? null,
        conversion_rate: conversionRate,
        landing_page_conversion_rate: landingPageConversionRate,
        conversions: round2(conversions),
        conversion_value: round2(conversionValue),
        cost_per_conversion: round2(safeDivide(spend, conversions)),
        roas,
        aov: round2(safeDivide(conversionValue, conversions)),
        spend: round2(spend),
        impressions: Math.round(impressions),
        reach: Math.round(reach),
        frequency: round2(row.frequency !== undefined ? toNumber(row.frequency) : safeDivide(impressions, reach)),
        clicks: Math.round(clicks),
        link_clicks: Math.round(linkClicks),
        ctr: round2(row.ctr !== undefined ? toNumber(row.ctr) : safeDivide(clicks, impressions) * 100),
        cpc: round2(row.cpc !== undefined ? toNumber(row.cpc) : safeDivide(spend, clicks)),
        cpm: round2(row.cpm !== undefined ? toNumber(row.cpm) : safeDivide(spend, impressions) * 1000),
        funnel: {
            landing_page_views: Math.round(landingPageViews),
            add_to_cart: Math.round(addToCart),
            initiate_checkout: Math.round(initiateCheckout),
            leads: Math.round(leads),
        },
    };
    if (level === "campaign" || level === "adset" || level === "ad") {
        if (row.campaign_id)
            metrics.campaign_id = row.campaign_id;
        if (row.campaign_name)
            metrics.campaign_name = row.campaign_name;
    }
    if (level === "adset" || level === "ad") {
        if (row.adset_id)
            metrics.adset_id = row.adset_id;
        if (row.adset_name)
            metrics.adset_name = row.adset_name;
    }
    if (level === "ad") {
        if (row.ad_id)
            metrics.ad_id = row.ad_id;
        if (row.ad_name)
            metrics.ad_name = row.ad_name;
    }
    return metrics;
}
function aggregateMetrics(items) {
    if (items.length === 0) {
        return {
            date_start: null,
            date_stop: null,
            conversion_rate: 0,
            landing_page_conversion_rate: 0,
            conversions: 0,
            conversion_value: 0,
            cost_per_conversion: 0,
            roas: 0,
            aov: 0,
            spend: 0,
            impressions: 0,
            reach: 0,
            frequency: 0,
            clicks: 0,
            link_clicks: 0,
            ctr: 0,
            cpc: 0,
            cpm: 0,
            funnel: {
                landing_page_views: 0,
                add_to_cart: 0,
                initiate_checkout: 0,
                leads: 0,
            },
        };
    }
    let spend = 0;
    let impressions = 0;
    let reach = 0;
    let clicks = 0;
    let linkClicks = 0;
    let conversions = 0;
    let conversionValue = 0;
    let landingPageViews = 0;
    let addToCart = 0;
    let initiateCheckout = 0;
    let leads = 0;
    let earliestStart = null;
    let latestStop = null;
    for (const item of items) {
        spend += item.spend;
        impressions += item.impressions;
        reach += item.reach;
        clicks += item.clicks;
        linkClicks += item.link_clicks;
        conversions += item.conversions;
        conversionValue += item.conversion_value;
        landingPageViews += item.funnel.landing_page_views;
        addToCart += item.funnel.add_to_cart;
        initiateCheckout += item.funnel.initiate_checkout;
        leads += item.funnel.leads;
        if (item.date_start && (!earliestStart || item.date_start < earliestStart)) {
            earliestStart = item.date_start;
        }
        if (item.date_stop && (!latestStop || item.date_stop > latestStop)) {
            latestStop = item.date_stop;
        }
    }
    const clickDenominator = linkClicks > 0 ? linkClicks : clicks;
    return {
        date_start: earliestStart,
        date_stop: latestStop,
        conversion_rate: round2(safeDivide(conversions, clickDenominator) * 100),
        landing_page_conversion_rate: round2(safeDivide(conversions, landingPageViews) * 100),
        conversions: round2(conversions),
        conversion_value: round2(conversionValue),
        cost_per_conversion: round2(safeDivide(spend, conversions)),
        roas: round2(safeDivide(conversionValue, spend)),
        aov: round2(safeDivide(conversionValue, conversions)),
        spend: round2(spend),
        impressions,
        reach,
        frequency: round2(safeDivide(impressions, reach)),
        clicks,
        link_clicks: linkClicks,
        ctr: round2(safeDivide(clicks, impressions) * 100),
        cpc: round2(safeDivide(spend, clicks)),
        cpm: round2(safeDivide(spend, impressions) * 1000),
        funnel: {
            landing_page_views: landingPageViews,
            add_to_cart: addToCart,
            initiate_checkout: initiateCheckout,
            leads,
        },
    };
}
function buildInsightsFields(level) {
    const baseFields = [
        "account_id",
        "account_name",
        "date_start",
        "date_stop",
        "impressions",
        "reach",
        "frequency",
        "clicks",
        "inline_link_clicks",
        "ctr",
        "cpc",
        "cpm",
        "spend",
        "actions",
        "action_values",
        "purchase_roas",
    ];
    if (level === "campaign") {
        baseFields.push("campaign_id", "campaign_name");
    }
    else if (level === "adset") {
        baseFields.push("campaign_id", "campaign_name", "adset_id", "adset_name");
    }
    else if (level === "ad") {
        baseFields.push("campaign_id", "campaign_name", "adset_id", "adset_name", "ad_id", "ad_name");
    }
    return baseFields.join(",");
}
function extractMetaError(err) {
    if (axios_1.default.isAxiosError(err)) {
        const metaError = err.response?.data?.error;
        if (metaError && typeof metaError === "object") {
            const msg = metaError.error_user_msg || metaError.message;
            const code = metaError.code ? ` (code ${metaError.code})` : "";
            if (msg)
                return `${msg}${code}`;
        }
        if (err.message)
            return err.message;
    }
    return "Failed to fetch insights from Meta Ads API";
}
async function fetchMetaAdsInsights(db, options = {}) {
    const [config] = await db.select().from(schema_1.metaAds).limit(1);
    if (!config) {
        throw new Errors_1.NotFound("Meta Ads integration is not configured yet");
    }
    if (!config.status) {
        throw new Errors_1.BadRequest("Meta Ads integration is currently disabled");
    }
    if (!config.ad_account_id?.trim() || !config.access_token?.trim()) {
        throw new Errors_1.BadRequest("Meta Ads credentials (ad_account_id and access_token) are required");
    }
    const adAccountId = normalizeAdAccountId(config.ad_account_id);
    const apiVersion = normalizeApiVersion(config.api_version);
    const accessToken = config.access_token.trim();
    const appsecretProof = buildAppSecretProof(accessToken, config.app_secret);
    const level = options.level || "account";
    const conversionAction = options.conversion_action?.trim() || "purchase";
    const hasCustomRange = Boolean(options.since && options.until);
    const datePreset = hasCustomRange
        ? null
        : options.date_preset || "last_30d";
    const authParams = {
        access_token: accessToken,
        ...(appsecretProof ? { appsecret_proof: appsecretProof } : {}),
    };
    const insightsParams = {
        ...authParams,
        level,
        fields: buildInsightsFields(level),
        limit: 500,
    };
    if (hasCustomRange) {
        insightsParams.time_range = JSON.stringify({
            since: options.since,
            until: options.until,
        });
    }
    else if (datePreset) {
        insightsParams.date_preset = datePreset;
    }
    if (options.time_increment) {
        insightsParams.time_increment = options.time_increment;
    }
    const baseAccountUrl = `${META_GRAPH_BASE_URL}/${apiVersion}/${adAccountId}`;
    const [accountResult, insightsResponse] = await Promise.all([
        axios_1.default
            .get(baseAccountUrl, {
            params: {
                ...authParams,
                fields: "id,name,currency,account_status,timezone_name",
            },
            timeout: 15000,
        })
            .then((r) => r.data)
            .catch(() => null),
        axios_1.default
            .get(`${baseAccountUrl}/insights`, {
            params: insightsParams,
            timeout: 20000,
        })
            .catch((err) => {
            throw new Errors_1.BadRequest(`Meta Ads API error: ${extractMetaError(err)}`);
        }),
    ]);
    const rawRows = Array.isArray(insightsResponse.data?.data)
        ? insightsResponse.data.data
        : [];
    const items = rawRows.map((row) => mapRawRowToMetrics(row, level, conversionAction));
    const summary = aggregateMetrics(items);
    return {
        account: {
            id: accountResult?.id || adAccountId,
            name: accountResult?.name ?? rawRows[0]?.account_name ?? null,
            currency: accountResult?.currency ?? null,
            timezone_name: accountResult?.timezone_name ?? null,
            account_status: accountResult?.account_status !== undefined
                ? Number(accountResult.account_status)
                : null,
        },
        query: {
            level,
            conversion_action: conversionAction,
            date_preset: datePreset,
            since: hasCustomRange ? options.since : null,
            until: hasCustomRange ? options.until : null,
            time_increment: options.time_increment ?? null,
        },
        summary,
        items,
    };
}
