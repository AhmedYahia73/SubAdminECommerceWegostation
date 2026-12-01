import { Request, Response } from "express";
import { and, eq, inArray, ne } from "drizzle-orm";
import { centralDb } from "../../models/centralDb";
import { users } from "../../models/central/users";
import {
  AppError,
  BadRequest,
  ConflictError,
  ForbiddenError,
  NotFound,
  UnauthorizedError,
} from "../../Errors";
import { SuccessResponse } from "../../utils/response";
import {
  createCustomDomainWebsite,
  deleteCustomDomainWebsite,
  getParentDomain,
  getServerDnsInfo,
  installDomainSsl,
  normalizeDomainName,
  validateCustomDomain,
  verifyDomainDns,
} from "../../services/pleskService";
import { startDomainBackgroundSetup } from "../../services/customDomainBackgroundService";

async function getTenantUser(req: Request, checkParamId = false) {
  const tenant = req.tenant;
  if (!tenant) {
    throw new UnauthorizedError("No tenant context found for this request");
  }

  if (checkParamId && req.params.id && req.params.id !== tenant.id) {
    throw new ForbiddenError("Forbidden: You can only manage custom domains for your own tenant");
  }

  const [user] = await centralDb
    .select()
    .from(users)
    .where(eq(users.id, tenant.id))
    .limit(1);

  if (!user) {
    throw new NotFound("Tenant account not found");
  }

  return user;
}

/**
 * GET /api/sub_admin/custom_domains/server-info
 * Returns server IP and DNS instructions required to point a custom domain.
 */
export async function getServerDnsInfoHandler(_req: Request, res: Response) {
  const dnsInfo = await getServerDnsInfo();
  return SuccessResponse(res, dnsInfo, 200);
}

/**
 * GET /api/sub_admin/custom_domains
 * Returns the custom domain configuration for the current tenant.
 */
export async function listCustomDomainsHandler(req: Request, res: Response) {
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

  return SuccessResponse(
    res,
    {
      total: domains.length,
      domains,
    },
    200
  );
}

/**
 * POST /api/sub_admin/custom_domains
 * Assigns a custom domain to the current tenant, creates the Plesk website
 * pointing to httpdocs/public, verifies DNS, and triggers SSL setup.
 */
export async function assignCustomDomainHandler(req: Request, res: Response) {
  const { custom_domain } = req.body as { custom_domain: string };
  const cleanDomain = normalizeDomainName(custom_domain);

  const validationError = validateCustomDomain(cleanDomain);
  if (validationError) {
    throw new BadRequest(validationError);
  }

  const user = await getTenantUser(req);

  // Prevent assigning a domain (or its www/non-www counterpart) owned by another tenant
  const withoutWww = cleanDomain.startsWith("www.") ? cleanDomain.slice(4) : cleanDomain;
  const domainVariants = Array.from(new Set([cleanDomain, withoutWww, `www.${withoutWww}`]));

  const [existingOther] = await centralDb
    .select({ id: users.id, subdomain: users.subdomain })
    .from(users)
    .where(and(ne(users.id, user.id), inArray(users.custom_domain, domainVariants)))
    .limit(1);

  if (existingOther) {
    throw new ConflictError(
      `Custom domain "${cleanDomain}" is already assigned to another tenant (${existingOther.subdomain})`
    );
  }

  const parentDomain = getParentDomain();

  // Remove old Plesk website if the tenant is switching to a different domain
  const previousDomain = user.custom_domain;
  if (previousDomain && previousDomain !== cleanDomain) {
    deleteCustomDomainWebsite(previousDomain).catch((err) =>
      console.warn(`[CustomDomain] Delete previous website notice: ${err.message}`)
    );
  }

  // 1. Create or update Plesk website pointing to /var/www/vhosts/wegostores.com/httpdocs/public
  let pleskResult: any = null;
  try {
    pleskResult = await createCustomDomainWebsite(cleanDomain);
  } catch (pleskErr: any) {
    throw new AppError(
      `Plesk website creation failed: ${pleskErr.message}`,
      500,
      pleskErr.message
    );
  }

  // 2. Check DNS propagation immediately
  const dnsStatus = await verifyDomainDns(cleanDomain);
  const domainStatus: "active" | "pending_dns" = dnsStatus.pointed ? "active" : "pending_dns";
  const now = new Date();

  // 3. Persist custom domain in central `users` table
  await centralDb
    .update(users)
    .set({
      custom_domain: cleanDomain,
      custom_domain_status: domainStatus,
      custom_domain_ssl: false,
      custom_domain_created_at: now,
      custom_domain_verified_at: dnsStatus.pointed ? now : null,
    })
    .where(eq(users.id, user.id));

  // 4. Issue SSL immediately if DNS already points, otherwise start background polling
  let sslResult: any = null;
  if (dnsStatus.pointed) {
    try {
      sslResult = await installDomainSsl(cleanDomain);
      await centralDb
        .update(users)
        .set({ custom_domain_ssl: true })
        .where(eq(users.id, user.id));
    } catch (sslErr: any) {
      console.warn(`[CustomDomain] SSL installation notice: ${sslErr.message}`);
      sslResult = { success: false, error: sslErr.message };
    }
  } else {
    startDomainBackgroundSetup(user.id, cleanDomain, user.subdomain);
  }

  const dnsInfo = await getServerDnsInfo();

  return SuccessResponse(
    res,
    {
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
    },
    201
  );
}

/**
 * DELETE /api/sub_admin/custom_domains/:id
 * Removes the tenant's custom domain and deletes the website from Plesk.
 */
export async function removeCustomDomainHandler(req: Request, res: Response) {
  const user = await getTenantUser(req, true);

  const previousDomain = user.custom_domain;
  if (!previousDomain) {
    throw new BadRequest("Tenant does not have a custom domain assigned");
  }

  const pleskResult = await deleteCustomDomainWebsite(previousDomain);

  await centralDb
    .update(users)
    .set({
      custom_domain: null,
      custom_domain_status: "disabled",
      custom_domain_ssl: false,
      custom_domain_verified_at: null,
    })
    .where(eq(users.id, user.id));

  return SuccessResponse(
    res,
    {
      message: `Custom domain "${previousDomain}" removed successfully`,
      domain: previousDomain,
      plesk_result: pleskResult,
    },
    200
  );
}

/**
 * POST /api/sub_admin/custom_domains/:id/verify-dns
 * Verifies DNS propagation for the tenant's custom domain and installs SSL when ready.
 */
export async function verifyCustomDomainDnsHandler(req: Request, res: Response) {
  const user = await getTenantUser(req, true);

  if (!user.custom_domain) {
    throw new NotFound("Custom domain not found");
  }

  const dnsCheck = await verifyDomainDns(user.custom_domain);
  let nextStatus = user.custom_domain_status;
  let nextSsl = user.custom_domain_ssl;
  let sslResult: any = null;

  if (dnsCheck.pointed) {
    const updatePayload: Partial<typeof users.$inferInsert> = {};

    if (user.custom_domain_status !== "active") {
      nextStatus = "active";
      updatePayload.custom_domain_status = "active";
      updatePayload.custom_domain_verified_at = new Date();
    }

    if (!user.custom_domain_ssl) {
      try {
        sslResult = await installDomainSsl(user.custom_domain);
        nextSsl = true;
        updatePayload.custom_domain_ssl = true;
      } catch (sslErr: any) {
        console.warn(`[CustomDomain] SSL installation error: ${sslErr.message}`);
        sslResult = { success: false, error: sslErr.message };
      }
    }

    if (Object.keys(updatePayload).length > 0) {
      await centralDb.update(users).set(updatePayload).where(eq(users.id, user.id));
    }
  }

  return SuccessResponse(
    res,
    {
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
    },
    200
  );
}

/**
 * POST /api/sub_admin/custom_domains/:id/ssl
 * Issues an SSL certificate for the tenant's custom domain via Plesk SSL It!.
 */
export async function installCustomDomainSslHandler(req: Request, res: Response) {
  const user = await getTenantUser(req, true);

  if (!user.custom_domain) {
    throw new NotFound("Custom domain not found");
  }

  const dnsCheck = await verifyDomainDns(user.custom_domain);
  if (!dnsCheck.pointed) {
    throw new BadRequest(
      `Cannot issue SSL for "${user.custom_domain}". The domain does not point to this server (${dnsCheck.expectedIp}) yet.`,
      {
        current_ips: dnsCheck.currentIps,
        expected_ip: dnsCheck.expectedIp,
      }
    );
  }

  let sslResult: any;
  try {
    sslResult = await installDomainSsl(user.custom_domain);
  } catch (err: any) {
    throw new AppError(
      `Plesk SSL installation failed: ${err.message}`,
      500,
      err.message
    );
  }

  await centralDb
    .update(users)
    .set({
      custom_domain_ssl: true,
      custom_domain_status: "active",
      custom_domain_verified_at: new Date(),
    })
    .where(eq(users.id, user.id));

  return SuccessResponse(
    res,
    {
      message: `SSL certificate installed successfully for ${user.custom_domain}`,
      domain: user.custom_domain,
      ssl_result: sslResult,
    },
    200
  );
}
