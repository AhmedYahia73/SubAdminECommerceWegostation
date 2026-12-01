"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getParentDomain = getParentDomain;
exports.getCustomDomainWwwRoot = getCustomDomainWwwRoot;
exports.normalizeDomainName = normalizeDomainName;
exports.validateCustomDomain = validateCustomDomain;
exports.getServerDnsInfo = getServerDnsInfo;
exports.createCustomDomainWebsite = createCustomDomainWebsite;
exports.deleteCustomDomainWebsite = deleteCustomDomainWebsite;
exports.verifyDomainDns = verifyDomainDns;
exports.installDomainSsl = installDomainSsl;
const node_https_1 = __importDefault(require("node:https"));
const promises_1 = __importDefault(require("node:dns/promises"));
const httpsAgent = new node_https_1.default.Agent({ rejectUnauthorized: false });
function getParentDomain() {
    return (process.env.PLESK_PARENT_DOMAIN ||
        process.env.PARENT_DOMAIN ||
        "wegostores.com")
        .trim()
        .toLowerCase();
}
function getCustomDomainWwwRoot() {
    return (process.env.CUSTOM_DOMAIN_WWW_ROOT || "httpdocs/public").trim();
}
function getPleskConfig() {
    return {
        host: (process.env.PLESK_HOST || "").trim(),
        port: (process.env.PLESK_PORT || "8443").trim(),
        apiKey: (process.env.PLESK_API_KEY || "").trim(),
        parentDomain: getParentDomain(),
        wwwRoot: getCustomDomainWwwRoot(),
    };
}
function isPleskReady() {
    const { host, apiKey } = getPleskConfig();
    return !!apiKey && !!host && host !== "localhost";
}
/**
 * Execute a Plesk CLI command via REST API v2 using built-in node:https
 */
async function executePleskCli(utility, args) {
    const { host, port, apiKey } = getPleskConfig();
    if (!apiKey || !host) {
        throw new Error("PLESK_API_KEY or PLESK_HOST is not configured");
    }
    console.log(`[Plesk CLI] plesk bin ${utility} ${args.join(" ")}`);
    const body = JSON.stringify({ params: args });
    return new Promise((resolve, reject) => {
        const req = node_https_1.default.request({
            hostname: host,
            port: Number(port) || 8443,
            path: `/api/v2/cli/${utility}/call`,
            method: "POST",
            agent: httpsAgent,
            timeout: 120000,
            headers: {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(body),
                "X-API-Key": apiKey,
                Accept: "application/json",
            },
        }, (res) => {
            const chunks = [];
            res.on("data", (chunk) => chunks.push(chunk));
            res.on("end", () => {
                const raw = Buffer.concat(chunks).toString("utf8");
                let parsed = null;
                try {
                    parsed = raw ? JSON.parse(raw) : {};
                }
                catch {
                    parsed = { message: raw };
                }
                if ((res.statusCode ?? 500) >= 400) {
                    const msg = parsed?.message || `HTTP ${res.statusCode}`;
                    const stderr = parsed?.stderr || "";
                    return reject(new Error(`Plesk CLI execution failed (${utility}): ${msg} - ${stderr}`));
                }
                if (parsed && typeof parsed.code === "number" && parsed.code !== 0) {
                    return reject(new Error(`Plesk CLI execution failed (${utility}): Command failed [${parsed.code}]: ${parsed.stderr || parsed.stdout}`));
                }
                resolve(parsed);
            });
        });
        req.on("timeout", () => {
            req.destroy(new Error(`Plesk CLI timeout (${utility})`));
        });
        req.on("error", (err) => {
            reject(new Error(`Plesk CLI execution failed (${utility}): ${err.message}`));
        });
        req.write(body);
        req.end();
    });
}
// ============================================================================
// Domain name utilities
// ============================================================================
/**
 * Normalize a custom domain by stripping protocol, path, port, and surrounding dots.
 * Example: "https://www.shop.com/page" -> "www.shop.com"
 */
function normalizeDomainName(domain) {
    if (!domain)
        return "";
    let clean = domain.trim().toLowerCase();
    clean = clean.replace(/^https?:\/\//i, "");
    clean = clean.split("/")[0].split(":")[0];
    clean = clean.replace(/^\.+|\.+$/g, "");
    return clean;
}
/**
 * Validate domain format and prevent assigning reserved/platform domains.
 */
function validateCustomDomain(domain) {
    const normalized = normalizeDomainName(domain);
    if (!normalized)
        return "Domain name is required";
    const domainRegex = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
    if (!domainRegex.test(normalized)) {
        return `Invalid domain format: "${domain}". Must be a valid domain like "example.com" or "sub.example.com"`;
    }
    const parentDomain = getParentDomain();
    const reserved = new Set([
        "localhost",
        "wegostores.com",
        "www.wegostores.com",
        "api.wegostores.com",
        "admin.wegostores.com",
        "super.wegostores.com",
        "superback.wegostores.com",
        parentDomain,
        `www.${parentDomain}`,
        `api.${parentDomain}`,
        `admin.${parentDomain}`,
        `super.${parentDomain}`,
        `superback.${parentDomain}`,
    ]);
    if (reserved.has(normalized) || normalized.endsWith(`.${parentDomain}`)) {
        return `Domain "${normalized}" is reserved and cannot be assigned as a tenant custom domain`;
    }
    return null;
}
// ============================================================================
// Server DNS info
// ============================================================================
/**
 * Retrieve server IP and DNS instructions so the tenant can point their custom domain.
 */
async function getServerDnsInfo() {
    const { host, parentDomain, wwwRoot } = getPleskConfig();
    let serverIp = process.env.SERVER_PUBLIC_IP || "127.0.0.1";
    try {
        const hostToResolve = host && host !== "localhost" ? host : parentDomain;
        const resolved = await promises_1.default.lookup(hostToResolve);
        if (resolved?.address) {
            serverIp = resolved.address;
        }
    }
    catch (err) {
        console.warn("[Plesk] Could not resolve server IP via DNS:", err.message);
    }
    const dnsRecords = [
        {
            type: "A",
            host: "@",
            value: serverIp,
            description: "Points the root domain (e.g. yourdomain.com) to the server IP",
        },
        {
            type: "CNAME",
            host: "www",
            value: parentDomain,
            description: `Points the www subdomain (e.g. www.yourdomain.com) to ${parentDomain}`,
        },
    ];
    return {
        serverIp,
        cnameTarget: parentDomain,
        wwwRoot,
        dnsRecords,
        instructions: {
            ar: `قم بالدخول إلى لوحة تحكم النطاق الخاص بك (مثل GoDaddy, Namecheap, Cloudflare) وأضف سجلات الـ DNS الموضحة أعلاه. يستغرق انتشار الـ DNS من بضع دقائق وحتى 24 ساعة.`,
            en: `Go to your domain registrar DNS settings (e.g. GoDaddy, Namecheap, Cloudflare) and add the A and CNAME records shown above. DNS propagation typically takes a few minutes up to 24 hours.`,
        },
    };
}
// ============================================================================
// Custom Domain Website Management (Plesk site --create)
// ============================================================================
/**
 * Create/update a full website in Plesk under the parent webspace (wegostores.com),
 * pointing its document root to httpdocs/public (/var/www/vhosts/wegostores.com/httpdocs/public).
 */
async function createCustomDomainWebsite(customDomain, options = {}) {
    const { parentDomain, wwwRoot: defaultWwwRoot } = getPleskConfig();
    const cleanDomain = normalizeDomainName(customDomain);
    const wwwRoot = options.wwwRoot || defaultWwwRoot;
    if (!isPleskReady()) {
        const { host, apiKey } = getPleskConfig();
        const reason = !apiKey
            ? "PLESK_API_KEY is not set or empty in .env"
            : !host
                ? "PLESK_HOST is not set or empty in .env"
                : `PLESK_HOST is "${host}" (must not be localhost)`;
        console.error(`❌ [Plesk] Cannot connect to Plesk: ${reason}`);
        throw new Error(`Plesk configuration error: ${reason}`);
    }
    console.log(`[Plesk] Creating website: ${cleanDomain} | webspace: ${parentDomain} | www-root: ${wwwRoot}`);
    let siteResult = null;
    try {
        siteResult = await executePleskCli("site", [
            "--create",
            cleanDomain,
            "-webspace-name",
            parentDomain,
            "-hosting",
            "true",
            "-www-root",
            wwwRoot,
        ]);
    }
    catch (err) {
        if (/already\s+exists?/i.test(err.message)) {
            console.warn(`[Plesk] Website ${cleanDomain} already exists — updating www-root to ${wwwRoot}`);
            await executePleskCli("site", [
                "--update",
                cleanDomain,
                "-www-root",
                wwwRoot,
            ]).catch((uErr) => console.warn(`[Plesk] site update www-root notice: ${uErr.message}`));
            siteResult = { success: true, reused: true, domain: cleanDomain };
        }
        else {
            throw err;
        }
    }
    // Disable Node.js (Passenger) on this domain so the static/SPA frontend in httpdocs/public is served directly
    try {
        await executePleskCli("extension", [
            "--call",
            "nodejs",
            "--disable",
            "-domain",
            cleanDomain,
        ]);
    }
    catch {
        // Ignore if Node.js extension is already disabled on this domain
    }
    return siteResult;
}
/**
 * Remove a custom domain website from Plesk.
 */
async function deleteCustomDomainWebsite(customDomain) {
    const cleanDomain = normalizeDomainName(customDomain);
    if (!isPleskReady()) {
        console.log(`🧪 [DEV] Simulated website deletion: ${cleanDomain}`);
        return { success: true, simulated: true, domain: cleanDomain };
    }
    console.log(`[Plesk] Deleting website: ${cleanDomain}`);
    try {
        return await executePleskCli("site", ["--remove", cleanDomain]);
    }
    catch (err) {
        if (/does not exist|not found|unable to find/i.test(err.message)) {
            console.warn(`[Plesk] Website ${cleanDomain} does not exist — already removed`);
            return { success: true, alreadyRemoved: true, domain: cleanDomain };
        }
        console.warn(`[Plesk] Website deletion notice: ${err.message}`);
        return { success: false, error: err.message, domain: cleanDomain };
    }
}
// ============================================================================
// DNS Verification & SSL
// ============================================================================
/**
 * Verify DNS propagation for the domain and check if it resolves to the server IP.
 */
async function verifyDomainDns(domain, expectedIp) {
    const cleanDomain = normalizeDomainName(domain);
    let targetIp = expectedIp;
    if (!targetIp) {
        const dnsInfo = await getServerDnsInfo();
        targetIp = dnsInfo.serverIp;
    }
    try {
        const resolvedIps = await promises_1.default.resolve4(cleanDomain);
        const pointed = resolvedIps.includes(targetIp);
        return {
            pointed,
            currentIps: resolvedIps,
            expectedIp: targetIp,
        };
    }
    catch {
        return {
            pointed: false,
            currentIps: [],
            expectedIp: targetIp,
        };
    }
}
/**
 * Issue and install a free Let's Encrypt SSL certificate via Plesk SSL It! extension.
 */
async function installDomainSsl(domain) {
    const cleanDomain = normalizeDomainName(domain);
    if (!isPleskReady()) {
        const { host, apiKey } = getPleskConfig();
        const reason = !apiKey
            ? "PLESK_API_KEY is not set or empty in .env"
            : !host
                ? "PLESK_HOST is not set or empty in .env"
                : `PLESK_HOST is "${host}" (must not be localhost)`;
        console.error(`❌ [Plesk] Cannot connect to Plesk: ${reason}`);
        throw new Error(`Plesk configuration error: ${reason}`);
    }
    console.log(`[Plesk] Issuing SSL for: ${cleanDomain}`);
    return executePleskCli("extension", [
        "--call",
        "sslit",
        "--certificate",
        "-issue",
        "-domain",
        cleanDomain,
        "-secure-domain",
    ]);
}
