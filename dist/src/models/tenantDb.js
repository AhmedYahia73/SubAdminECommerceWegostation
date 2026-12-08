"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.centralDb = void 0;
exports.getTenantDb = getTenantDb;
exports.extractSubdomain = extractSubdomain;
exports.findTenantByCustomDomain = findTenantByCustomDomain;
exports.findTenantBySubdomain = findTenantBySubdomain;
exports.isSubscriptionActive = isSubscriptionActive;
exports.tenantMiddleware = tenantMiddleware;
const mysql2_1 = require("drizzle-orm/mysql2");
const promise_1 = __importDefault(require("mysql2/promise"));
const tenantSchema = __importStar(require("./schema"));
const centralDb_1 = require("./centralDb");
Object.defineProperty(exports, "centralDb", { enumerable: true, get: function () { return centralDb_1.centralDb; } });
const users_1 = require("./central/users");
const packages_1 = require("./central/packages");
const drizzle_orm_1 = require("drizzle-orm");
const Errors_1 = require("../Errors");
const http_status_codes_1 = require("http-status-codes");
const localization_1 = require("../utils/localization");
const orderLimitService_1 = require("../services/orderLimitService");
const pleskService_1 = require("../services/pleskService");
require("dotenv/config");
// 2. Cache of Tenant Database Pools
const tenantPools = new Map();
function getTenantDb(subdomain) {
    const cached = tenantPools.get(subdomain);
    if (cached)
        return cached;
    const pool = promise_1.default.createPool({
        host: process.env.DB_HOST || "localhost",
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        database: subdomain, // In MySQL wildcard multi-tenancy, each tenant schema is its subdomain database
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
    });
    const tenantDb = (0, mysql2_1.drizzle)(pool, { schema: tenantSchema, mode: "default" });
    tenantPools.set(subdomain, tenantDb);
    return tenantDb;
}
function extractSubdomainFromHost(rawHost) {
    const cleanHost = rawHost.split(":")[0].trim().toLowerCase();
    if (!cleanHost)
        return "";
    const parts = cleanHost.split(".");
    if (parts.length > 1) {
        if (parts[0] === "www" && parts.length > 2) {
            return parts[1];
        }
        if (parts[0] !== "localhost" && parts[0] !== "127") {
            return parts[0];
        }
    }
    return "";
}
function extractHostFromUrl(rawUrl) {
    if (!rawUrl)
        return "";
    try {
        return new URL(rawUrl).hostname.toLowerCase().trim();
    }
    catch {
        return "";
    }
}
/**
 * Extracts subdomain from request:
 * 1. Header 'x-subdomain'
 * 2. Query param 'subdomain'
 * 3. Host / Hostname: part before the first dot '.' (e.g. api-zara.wego.com -> api-zara)
 */
function extractSubdomain(req) {
    const subdomain = req.headers["x-subdomain"] || "";
    if (subdomain) {
        return subdomain.trim().toLowerCase();
    }
    if (req.query?.subdomain && typeof req.query.subdomain === "string") {
        return req.query.subdomain.trim().toLowerCase();
    }
    const rawHost = req.headers["x-forwarded-host"] || req.headers.host || req.hostname || "";
    return extractSubdomainFromHost(rawHost);
}
/**
 * Resolves a tenant record from central `users` table by custom_domain.
 * Matches both `example.com` and `www.example.com`, skipping platform/localhost hosts.
 */
async function findTenantByCustomDomain(rawDomain) {
    const cleanDomain = (0, pleskService_1.normalizeDomainName)(rawDomain);
    if (!cleanDomain)
        return null;
    const parentDomain = (0, pleskService_1.getParentDomain)();
    if (cleanDomain === "localhost" ||
        /^(\d{1,3}\.){3}\d{1,3}$/.test(cleanDomain) ||
        cleanDomain === parentDomain ||
        cleanDomain.endsWith(`.${parentDomain}`)) {
        return null;
    }
    const withoutWww = cleanDomain.startsWith("www.") ? cleanDomain.slice(4) : cleanDomain;
    const candidates = Array.from(new Set([cleanDomain, withoutWww, `www.${withoutWww}`].filter(Boolean)));
    const matchedUsers = await centralDb_1.centralDb
        .select()
        .from(users_1.users)
        .where((0, drizzle_orm_1.inArray)(users_1.users.custom_domain, candidates));
    const activeMatch = matchedUsers.find((u) => u.code === null && u.custom_domain_status !== "disabled");
    return activeMatch || null;
}
/**
 * Resolves a tenant record from central `users` table by subdomain.
 * Supports both backend (`api-zara`) and frontend (`zara`) subdomain inputs,
 * preferring the `api-<name>` backend subdomain when a bare name is provided.
 */
async function findTenantBySubdomain(rawSubdomain) {
    const normalized = rawSubdomain.trim().toLowerCase();
    if (!normalized) {
        return null;
    }
    const candidates = normalized.startsWith("api-")
        ? [normalized, normalized.slice(4)]
        : [`api-${normalized}`, normalized];
    const uniqueCandidates = Array.from(new Set(candidates.filter(Boolean)));
    const matchedUsers = await centralDb_1.centralDb
        .select()
        .from(users_1.users)
        .where((0, drizzle_orm_1.inArray)(users_1.users.subdomain, uniqueCandidates));
    const verifiedUsers = matchedUsers.filter((u) => u.code === null);
    if (verifiedUsers.length === 0) {
        return null;
    }
    for (const candidate of uniqueCandidates) {
        const found = verifiedUsers.find((u) => u.subdomain.toLowerCase() === candidate);
        if (found)
            return found;
    }
    return verifiedUsers[0];
}
/**
 * Checks whether the tenant's central subscription is currently active:
 * users.start_date <= now() AND users.end_date >= now()
 */
function isSubscriptionActive(startDateVal, endDateVal) {
    if (!startDateVal || !endDateVal) {
        return false;
    }
    const now = new Date();
    const toDateString = (val) => {
        if (typeof val === "string") {
            return val.slice(0, 10);
        }
        return val.toISOString().slice(0, 10);
    };
    const startStr = toDateString(startDateVal);
    const endStr = toDateString(endDateVal);
    const todayUtcStr = now.toISOString().slice(0, 10);
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const todayLocalStr = `${year}-${month}-${day}`;
    const isStartValid = startStr <= todayUtcStr || startStr <= todayLocalStr;
    const isEndValid = endStr >= todayUtcStr || endStr >= todayLocalStr;
    return isStartValid && isEndValid;
}
async function fetchFormattedCentralPackages(lang) {
    const centralPackages = await centralDb_1.centralDb
        .select({
        id: packages_1.packages.id,
        name: packages_1.packages.name,
        price: packages_1.packages.price,
        orders_from: packages_1.packages.orders_from,
        orders_to: packages_1.packages.orders_to,
        sort: packages_1.packages.sort,
    })
        .from(packages_1.packages)
        .orderBy((0, drizzle_orm_1.asc)(packages_1.packages.sort));
    return centralPackages.map((pkg) => ({
        id: pkg.id,
        name: (0, localization_1.getLocalizedText)(pkg.name, lang, "en"),
        price: pkg.price,
        orders_from: pkg.orders_from,
        orders_to: pkg.orders_to,
        sort: pkg.sort,
    }));
}
async function resolveTenantFromRequest(req) {
    // 1. Explicit header or query param
    const explicitIdentifier = (req.headers["x-subdomain"] || "").trim() ||
        (req.headers["x-custom-domain"] || "").trim() ||
        (typeof req.query?.subdomain === "string" ? req.query.subdomain.trim() : "");
    if (explicitIdentifier) {
        const bySub = await findTenantBySubdomain(explicitIdentifier);
        if (bySub)
            return bySub;
        if (explicitIdentifier.includes(".")) {
            const byDomain = await findTenantByCustomDomain(explicitIdentifier);
            if (byDomain)
                return byDomain;
        }
    }
    // 2. Host / X-Forwarded-Host header (supports both custom domains and subdomains)
    const rawHost = req.headers["x-forwarded-host"] ||
        req.headers.host ||
        req.hostname ||
        "";
    if (rawHost) {
        const byDomain = await findTenantByCustomDomain(rawHost);
        if (byDomain)
            return byDomain;
        const hostSub = extractSubdomainFromHost(rawHost);
        if (hostSub) {
            const bySub = await findTenantBySubdomain(hostSub);
            if (bySub)
                return bySub;
        }
    }
    // 3. Origin / Referer header (for CORS requests from custom-domain storefronts to shared API host)
    const originHost = extractHostFromUrl(req.headers.origin || req.headers.referer);
    if (originHost) {
        const byDomain = await findTenantByCustomDomain(originHost);
        if (byDomain)
            return byDomain;
        const originSub = extractSubdomainFromHost(originHost);
        if (originSub) {
            const bySub = await findTenantBySubdomain(originSub);
            if (bySub)
                return bySub;
        }
    }
    return null;
}
// 3. Subdomain & Custom Domain Multi-Tenancy Middleware
async function tenantMiddleware(req, res, next) {
    try {
        // Verify tenant exists in central database users table (by subdomain or custom_domain)
        const currentTenant = await resolveTenantFromRequest(req);
        if (!currentTenant) {
            throw new Errors_1.NotFound("Subdomain not found");
        }
        // Check subscription active: start_date <= now() AND end_date >= now()
        const normalizedPath = req.path.replace(/\/+$/, "") || "/";
        const fullPath = `${req.baseUrl || ""}${req.path || ""}`.replace(/\/+$/, "") || "/";
        const isCallbackEndpoint = req.path.includes("_callback") || req.originalUrl.includes("_callback");
        const isAdminLoginEndpoint = req.method === "POST" &&
            (fullPath.endsWith("/sub_admin/admins/login") ||
                (req.baseUrl.endsWith("/sub_admin") && normalizedPath === "/admins/login"));
        const isPackageUpgradeEndpoint = (req.method === "GET" &&
            (fullPath.endsWith("/sub_admin/packages") ||
                (req.baseUrl.endsWith("/sub_admin") && normalizedPath === "/packages"))) ||
            (req.method === "POST" &&
                (fullPath.endsWith("/sub_admin/packages/order") ||
                    (req.baseUrl.endsWith("/sub_admin") && normalizedPath === "/packages/order")));
        const active = isSubscriptionActive(currentTenant.start_date, currentTenant.end_date);
        if (!active && !isCallbackEndpoint) {
            const lang = req.query.lang || req.headers["lang"] || "en";
            const formattedPackages = await fetchFormattedCentralPackages(lang);
            return res.status(http_status_codes_1.StatusCodes.FORBIDDEN).json({
                status: false,
                success: false,
                message: "Tenant subscription has expired or is inactive",
                packages: formattedPackages,
            });
        }
        if (!isCallbackEndpoint && !isAdminLoginEndpoint && !isPackageUpgradeEndpoint) {
            const { upgrade, blocked_to_upgrade } = await (0, orderLimitService_1.getTenantUpgradeStatus)(currentTenant);
            if (blocked_to_upgrade) {
                const lang = req.query.lang || req.headers["lang"] || "en";
                const formattedPackages = await fetchFormattedCentralPackages(lang);
                return res.status(http_status_codes_1.StatusCodes.PAYMENT_REQUIRED).json({
                    status: false,
                    success: false,
                    message: "Your package order limit has been reached and the grace period has expired. Please renew or upgrade your package to continue.",
                    upgrade,
                    blocked_to_upgrade: true,
                    packages: formattedPackages,
                });
            }
        }
        // Attach tenant db instance and info to request using the resolved schema/subdomain
        req.subdomain = currentTenant.subdomain;
        req.tenant = currentTenant;
        req.db = getTenantDb(currentTenant.subdomain);
        next();
    }
    catch (error) {
        next(error);
    }
}
