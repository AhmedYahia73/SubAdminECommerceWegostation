"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getServerDnsInfoHandler = getServerDnsInfoHandler;
exports.listCustomDomainsHandler = listCustomDomainsHandler;
exports.assignCustomDomainHandler = assignCustomDomainHandler;
exports.removeCustomDomainHandler = removeCustomDomainHandler;
exports.verifyCustomDomainDnsHandler = verifyCustomDomainDnsHandler;
exports.installCustomDomainSslHandler = installCustomDomainSslHandler;
const drizzle_orm_1 = require("drizzle-orm");
const centralDb_1 = require("../../models/centralDb");
const users_1 = require("../../models/central/users");
const Errors_1 = require("../../Errors");
const response_1 = require("../../utils/response");
const pleskService_1 = require("../../services/pleskService");
const customDomainBackgroundService_1 = require("../../services/customDomainBackgroundService");
async function getTenantUser(req, checkParamId = false) {
    const tenant = req.tenant;
    if (!tenant) {
        throw new Errors_1.UnauthorizedError("No tenant context found for this request");
    }
    if (checkParamId && req.params.id && req.params.id !== tenant.id) {
        throw new Errors_1.ForbiddenError("Forbidden: You can only manage custom domains for your own tenant");
    }
    const [user] = await centralDb_1.centralDb
        .select()
        .from(users_1.users)
        .where((0, drizzle_orm_1.eq)(users_1.users.id, tenant.id))
        .limit(1);
    if (!user) {
        throw new Errors_1.NotFound("Tenant account not found");
    }
    return user;
}
/**
 * GET /api/sub_admin/custom_domains/server-info
 * Returns server IP and DNS instructions required to point a custom domain.
 */
async function getServerDnsInfoHandler(_req, res) {
    const dnsInfo = await (0, pleskService_1.getServerDnsInfo)();
    return (0, response_1.SuccessResponse)(res, dnsInfo, 200);
}
/**
 * GET /api/sub_admin/custom_domains
 * Returns the custom domain configuration for the current tenant.
 */
async function listCustomDomainsHandler(req, res) {
    const user = await getTenantUser(req);
    const domains = user.custom_domain
        ? [
            {
                id: user.id,
                name: user.name,
                subdomain: user.subdomain,
                custom_domain: user.custom_domain,
                custom_domain_status: user.custom_domain_status,
                custom_domain_ssl: user.custom_domain_ssl,
                custom_domain_created_at: user.custom_domain_created_at,
                custom_domain_verified_at: user.custom_domain_verified_at,
            },
        ]
        : [];
    return (0, response_1.SuccessResponse)(res, {
        total: domains.length,
        domains,
    }, 200);
}
/**
 * POST /api/sub_admin/custom_domains
 * Assigns a custom domain to the current tenant, creates the Plesk website
 * pointing to httpdocs/public, verifies DNS, and triggers SSL setup.
 */
async function assignCustomDomainHandler(req, res) {
    const { custom_domain } = req.body;
    const cleanDomain = (0, pleskService_1.normalizeDomainName)(custom_domain);
    const validationError = (0, pleskService_1.validateCustomDomain)(cleanDomain);
    if (validationError) {
        throw new Errors_1.BadRequest(validationError);
    }
    const user = await getTenantUser(req);
    // Prevent assigning a domain (or its www/non-www counterpart) owned by another tenant
    const withoutWww = cleanDomain.startsWith("www.") ? cleanDomain.slice(4) : cleanDomain;
    const domainVariants = Array.from(new Set([cleanDomain, withoutWww, `www.${withoutWww}`]));
    const [existingOther] = await centralDb_1.centralDb
        .select({ id: users_1.users.id, subdomain: users_1.users.subdomain })
        .from(users_1.users)
        .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.ne)(users_1.users.id, user.id), (0, drizzle_orm_1.inArray)(users_1.users.custom_domain, domainVariants)))
        .limit(1);
    if (existingOther) {
        throw new Errors_1.ConflictError(`Custom domain "${cleanDomain}" is already assigned to another tenant (${existingOther.subdomain})`);
    }
    const parentDomain = (0, pleskService_1.getParentDomain)();
    // Remove old Plesk website if the tenant is switching to a different domain
    const previousDomain = user.custom_domain;
    if (previousDomain && previousDomain !== cleanDomain) {
        (0, pleskService_1.deleteCustomDomainWebsite)(previousDomain).catch((err) => console.warn(`[CustomDomain] Delete previous website notice: ${err.message}`));
    }
    // 1. Create or update Plesk website pointing to /var/www/vhosts/wegostores.com/httpdocs/public
    let pleskResult = null;
    try {
        pleskResult = await (0, pleskService_1.createCustomDomainWebsite)(cleanDomain);
    }
    catch (pleskErr) {
        throw new Errors_1.AppError(`Plesk website creation failed: ${pleskErr.message}`, 500, pleskErr.message);
    }
    // 2. Check DNS propagation immediately
    const dnsStatus = await (0, pleskService_1.verifyDomainDns)(cleanDomain);
    const domainStatus = dnsStatus.pointed ? "active" : "pending_dns";
    const now = new Date();
    // 3. Persist custom domain in central `users` table
    await centralDb_1.centralDb
        .update(users_1.users)
        .set({
        custom_domain: cleanDomain,
        custom_domain_status: domainStatus,
        custom_domain_ssl: false,
        custom_domain_created_at: now,
        custom_domain_verified_at: dnsStatus.pointed ? now : null,
    })
        .where((0, drizzle_orm_1.eq)(users_1.users.id, user.id));
    // 4. Issue SSL immediately if DNS already points, otherwise start background polling
    let sslResult = null;
    if (dnsStatus.pointed) {
        try {
            sslResult = await (0, pleskService_1.installDomainSsl)(cleanDomain);
            await centralDb_1.centralDb
                .update(users_1.users)
                .set({ custom_domain_ssl: true })
                .where((0, drizzle_orm_1.eq)(users_1.users.id, user.id));
        }
        catch (sslErr) {
            console.warn(`[CustomDomain] SSL installation notice: ${sslErr.message}`);
            sslResult = { success: false, error: sslErr.message };
        }
    }
    else {
        (0, customDomainBackgroundService_1.startDomainBackgroundSetup)(user.id, cleanDomain, user.subdomain);
    }
    const dnsInfo = await (0, pleskService_1.getServerDnsInfo)();
    return (0, response_1.SuccessResponse)(res, {
        message: dnsStatus.pointed
            ? "Custom domain assigned, Plesk website created, and DNS verified successfully!"
            : "Custom domain assigned and Plesk website created. Please update your domain DNS records as indicated.",
        tenant_id: user.id,
        subdomain: user.subdomain,
        target_url: `https://${user.subdomain}.${parentDomain}`,
        custom_domain: cleanDomain,
        status: domainStatus,
        plesk_result: pleskResult,
        dns_status: dnsStatus,
        ssl_result: sslResult,
        dns_instructions: dnsInfo.dnsRecords,
    }, 201);
}
/**
 * DELETE /api/sub_admin/custom_domains/:id
 * Removes the tenant's custom domain and deletes the website from Plesk.
 */
async function removeCustomDomainHandler(req, res) {
    const user = await getTenantUser(req, true);
    const previousDomain = user.custom_domain;
    if (!previousDomain) {
        throw new Errors_1.BadRequest("Tenant does not have a custom domain assigned");
    }
    const pleskResult = await (0, pleskService_1.deleteCustomDomainWebsite)(previousDomain);
    await centralDb_1.centralDb
        .update(users_1.users)
        .set({
        custom_domain: null,
        custom_domain_status: "disabled",
        custom_domain_ssl: false,
        custom_domain_verified_at: null,
    })
        .where((0, drizzle_orm_1.eq)(users_1.users.id, user.id));
    return (0, response_1.SuccessResponse)(res, {
        message: `Custom domain "${previousDomain}" removed successfully`,
        domain: previousDomain,
        plesk_result: pleskResult,
    }, 200);
}
/**
 * POST /api/sub_admin/custom_domains/:id/verify-dns
 * Verifies DNS propagation for the tenant's custom domain and installs SSL when ready.
 */
async function verifyCustomDomainDnsHandler(req, res) {
    const user = await getTenantUser(req, true);
    if (!user.custom_domain) {
        throw new Errors_1.NotFound("Custom domain not found");
    }
    const dnsCheck = await (0, pleskService_1.verifyDomainDns)(user.custom_domain);
    let nextStatus = user.custom_domain_status;
    let nextSsl = user.custom_domain_ssl;
    let sslResult = null;
    if (dnsCheck.pointed) {
        const updatePayload = {};
        if (user.custom_domain_status !== "active") {
            nextStatus = "active";
            updatePayload.custom_domain_status = "active";
            updatePayload.custom_domain_verified_at = new Date();
        }
        if (!user.custom_domain_ssl) {
            try {
                sslResult = await (0, pleskService_1.installDomainSsl)(user.custom_domain);
                nextSsl = true;
                updatePayload.custom_domain_ssl = true;
            }
            catch (sslErr) {
                console.warn(`[CustomDomain] SSL installation error: ${sslErr.message}`);
                sslResult = { success: false, error: sslErr.message };
            }
        }
        if (Object.keys(updatePayload).length > 0) {
            await centralDb_1.centralDb.update(users_1.users).set(updatePayload).where((0, drizzle_orm_1.eq)(users_1.users.id, user.id));
        }
    }
    return (0, response_1.SuccessResponse)(res, {
        message: dnsCheck.pointed
            ? "DNS verified successfully! Domain is active."
            : `DNS is not pointing to this server (${dnsCheck.expectedIp}) yet.`,
        domain: user.custom_domain,
        pointed: dnsCheck.pointed,
        current_ips: dnsCheck.currentIps,
        expected_ip: dnsCheck.expectedIp,
        status: nextStatus,
        ssl_installed: nextSsl,
        ssl_result: sslResult,
    }, 200);
}
/**
 * POST /api/sub_admin/custom_domains/:id/ssl
 * Issues an SSL certificate for the tenant's custom domain via Plesk SSL It!.
 */
async function installCustomDomainSslHandler(req, res) {
    const user = await getTenantUser(req, true);
    if (!user.custom_domain) {
        throw new Errors_1.NotFound("Custom domain not found");
    }
    const dnsCheck = await (0, pleskService_1.verifyDomainDns)(user.custom_domain);
    if (!dnsCheck.pointed) {
        throw new Errors_1.BadRequest(`Cannot issue SSL for "${user.custom_domain}". The domain does not point to this server (${dnsCheck.expectedIp}) yet.`, {
            current_ips: dnsCheck.currentIps,
            expected_ip: dnsCheck.expectedIp,
        });
    }
    let sslResult;
    try {
        sslResult = await (0, pleskService_1.installDomainSsl)(user.custom_domain);
    }
    catch (err) {
        throw new Errors_1.AppError(`Plesk SSL installation failed: ${err.message}`, 500, err.message);
    }
    await centralDb_1.centralDb
        .update(users_1.users)
        .set({
        custom_domain_ssl: true,
        custom_domain_status: "active",
        custom_domain_verified_at: new Date(),
    })
        .where((0, drizzle_orm_1.eq)(users_1.users.id, user.id));
    return (0, response_1.SuccessResponse)(res, {
        message: `SSL certificate installed successfully for ${user.custom_domain}`,
        domain: user.custom_domain,
        ssl_result: sslResult,
    }, 200);
}
