import { drizzle, MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as tenantSchema from "./schema";
import { centralDb } from "./centralDb";
import { users } from "./central/users";
import { packages } from "./central/packages";
import { asc, inArray } from "drizzle-orm";
import { Request, Response, NextFunction } from "express";
import { NotFound } from "../Errors";
import { StatusCodes } from "http-status-codes";
import { getLocalizedText } from "../utils/localization";
import { getTenantUpgradeStatus } from "../services/orderLimitService";
import { getParentDomain, normalizeDomainName } from "../services/pleskService";
import "dotenv/config";

export { centralDb };

// 2. Cache of Tenant Database Pools
const tenantPools = new Map<string, MySql2Database<typeof tenantSchema>>();

export function getTenantDb(subdomain: string): MySql2Database<typeof tenantSchema> {
  const cached = tenantPools.get(subdomain);
  if (cached) return cached;

  const pool = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: subdomain, // In MySQL wildcard multi-tenancy, each tenant schema is its subdomain database
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  const tenantDb = drizzle(pool, { schema: tenantSchema, mode: "default" });
  tenantPools.set(subdomain, tenantDb);
  return tenantDb;
}

function extractSubdomainFromHost(rawHost: string): string {
  const cleanHost = rawHost.split(":")[0].trim().toLowerCase();
  if (!cleanHost) return "";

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

function extractHostFromUrl(rawUrl?: string): string {
  if (!rawUrl) return "";
  try {
    return new URL(rawUrl).hostname.toLowerCase().trim();
  } catch {
    return "";
  }
}

/**
 * Extracts subdomain from request:
 * 1. Header 'x-subdomain'
 * 2. Query param 'subdomain'
 * 3. Host / Hostname: part before the first dot '.' (e.g. api-zara.wego.com -> api-zara)
 */
export function extractSubdomain(req: Request): string {
  const subdomain = (req.headers["x-subdomain"] as string) || "";
  if (subdomain) {
    return subdomain.trim().toLowerCase();
  }

  if (req.query?.subdomain && typeof req.query.subdomain === "string") {
    return req.query.subdomain.trim().toLowerCase();
  }

  const rawHost = (req.headers["x-forwarded-host"] as string) || req.headers.host || req.hostname || "";
  return extractSubdomainFromHost(rawHost);
}

/**
 * Resolves a tenant record from central `users` table by custom_domain.
 * Matches both `example.com` and `www.example.com`, skipping platform/localhost hosts.
 */
export async function findTenantByCustomDomain(rawDomain: string) {
  const cleanDomain = normalizeDomainName(rawDomain);
  if (!cleanDomain) return null;

  const parentDomain = getParentDomain();
  if (
    cleanDomain === "localhost" ||
    /^(\d{1,3}\.){3}\d{1,3}$/.test(cleanDomain) ||
    cleanDomain === parentDomain ||
    cleanDomain.endsWith(`.${parentDomain}`)
  ) {
    return null;
  }

  const withoutWww = cleanDomain.startsWith("www.") ? cleanDomain.slice(4) : cleanDomain;
  const candidates = Array.from(
    new Set([cleanDomain, withoutWww, `www.${withoutWww}`].filter(Boolean))
  );

  const matchedUsers = await centralDb
    .select()
    .from(users)
    .where(inArray(users.custom_domain, candidates));

  const activeMatch = matchedUsers.find(
    (u) => u.code === null && u.custom_domain_status !== "disabled"
  );
  return activeMatch || null;
}

/**
 * Resolves a tenant record from central `users` table by subdomain.
 * Supports both backend (`api-zara`) and frontend (`zara`) subdomain inputs,
 * preferring the `api-<name>` backend subdomain when a bare name is provided.
 */
export async function findTenantBySubdomain(rawSubdomain: string) {
  const normalized = rawSubdomain.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  const candidates = normalized.startsWith("api-")
    ? [normalized, normalized.slice(4)]
    : [`api-${normalized}`, normalized];

  const uniqueCandidates = Array.from(new Set(candidates.filter(Boolean)));

  const matchedUsers = await centralDb
    .select()
    .from(users)
    .where(inArray(users.subdomain, uniqueCandidates));

  const verifiedUsers = matchedUsers.filter((u) => u.code === null);
  if (verifiedUsers.length === 0) {
    return null;
  }

  for (const candidate of uniqueCandidates) {
    const found = verifiedUsers.find((u) => u.subdomain.toLowerCase() === candidate);
    if (found) return found;
  }

  return verifiedUsers[0];
}

/**
 * Checks whether the tenant's central subscription is currently active:
 * users.start_date <= now() AND users.end_date >= now()
 */
export function isSubscriptionActive(
  startDateVal: string | Date | null | undefined,
  endDateVal: string | Date | null | undefined
): boolean {
  if (!startDateVal || !endDateVal) {
    return false;
  }

  const now = new Date();

  const toDateString = (val: string | Date): string => {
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

async function fetchFormattedCentralPackages(lang: string) {
  const centralPackages = await centralDb
    .select({
      id: packages.id,
      name: packages.name,
      price: packages.price,
      orders_from: packages.orders_from,
      orders_to: packages.orders_to,
      sort: packages.sort,
    })
    .from(packages)
    .orderBy(asc(packages.sort));

  return centralPackages.map((pkg) => ({
    id: pkg.id,
    name: getLocalizedText(pkg.name, lang, "en"),
    price: pkg.price,
    orders_from: pkg.orders_from,
    orders_to: pkg.orders_to,
    sort: pkg.sort,
  }));
}

async function resolveTenantFromRequest(req: Request) {
  // 1. Explicit header or query param
  const explicitIdentifier =
    ((req.headers["x-subdomain"] as string) || "").trim() ||
    ((req.headers["x-custom-domain"] as string) || "").trim() ||
    (typeof req.query?.subdomain === "string" ? req.query.subdomain.trim() : "");

  if (explicitIdentifier) {
    const bySub = await findTenantBySubdomain(explicitIdentifier);
    if (bySub) return bySub;

    if (explicitIdentifier.includes(".")) {
      const byDomain = await findTenantByCustomDomain(explicitIdentifier);
      if (byDomain) return byDomain;
    }
  }

  // 2. Host / X-Forwarded-Host header (supports both custom domains and subdomains)
  const rawHost =
    (req.headers["x-forwarded-host"] as string) ||
    req.headers.host ||
    req.hostname ||
    "";
  if (rawHost) {
    const byDomain = await findTenantByCustomDomain(rawHost);
    if (byDomain) return byDomain;

    const hostSub = extractSubdomainFromHost(rawHost);
    if (hostSub) {
      const bySub = await findTenantBySubdomain(hostSub);
      if (bySub) return bySub;
    }
  }

  // 3. Origin / Referer header (for CORS requests from custom-domain storefronts to shared API host)
  const originHost = extractHostFromUrl(
    (req.headers.origin as string) || (req.headers.referer as string)
  );
  if (originHost) {
    const byDomain = await findTenantByCustomDomain(originHost);
    if (byDomain) return byDomain;

    const originSub = extractSubdomainFromHost(originHost);
    if (originSub) {
      const bySub = await findTenantBySubdomain(originSub);
      if (bySub) return bySub;
    }
  }

  return null;
}

// 3. Subdomain & Custom Domain Multi-Tenancy Middleware
export async function tenantMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void | Response> {
  try {
    // Verify tenant exists in central database users table (by subdomain or custom_domain)
    const currentTenant = await resolveTenantFromRequest(req);

    if (!currentTenant) {
      throw new NotFound("Subdomain not found");
    }

    // Check subscription active: start_date <= now() AND end_date >= now()
    const normalizedPath = req.path.replace(/\/+$/, "") || "/";
    const fullPath =
      `${req.baseUrl || ""}${req.path || ""}`.replace(/\/+$/, "") || "/";
    const isCallbackEndpoint =
      req.path.includes("_callback") || req.originalUrl.includes("_callback");
    const isAdminLoginEndpoint =
      req.method === "POST" &&
      (fullPath.endsWith("/sub_admin/admins/login") ||
        (req.baseUrl.endsWith("/sub_admin") && normalizedPath === "/admins/login"));
    const isPackageUpgradeEndpoint =
      (req.method === "GET" &&
        (fullPath.endsWith("/sub_admin/packages") ||
          (req.baseUrl.endsWith("/sub_admin") && normalizedPath === "/packages"))) ||
      (req.method === "POST" &&
        (fullPath.endsWith("/sub_admin/packages/order") ||
          (req.baseUrl.endsWith("/sub_admin") && normalizedPath === "/packages/order")));
    const active = isSubscriptionActive(currentTenant.start_date, currentTenant.end_date);

    if (!active && !isCallbackEndpoint) {
      const lang = (req.query.lang as string) || (req.headers["lang"] as string) || "en";
      const formattedPackages = await fetchFormattedCentralPackages(lang);

      return res.status(StatusCodes.FORBIDDEN).json({
        status: false,
        success: false,
        message: "Tenant subscription has expired or is inactive",
        packages: formattedPackages,
      });
    }

    if (!isCallbackEndpoint && !isAdminLoginEndpoint && !isPackageUpgradeEndpoint) {
      const { upgrade, blocked_to_upgrade } = await getTenantUpgradeStatus(currentTenant);

      if (blocked_to_upgrade) {
        const lang = (req.query.lang as string) || (req.headers["lang"] as string) || "en";
        const formattedPackages = await fetchFormattedCentralPackages(lang);

        return res.status(StatusCodes.PAYMENT_REQUIRED).json({
          status: false,
          success: false,
          message:
            "Your package order limit has been reached and the grace period has expired. Please renew or upgrade your package to continue.",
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
  } catch (error) {
    next(error);
  }
}

