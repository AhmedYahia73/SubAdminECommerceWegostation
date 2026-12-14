import { Server, Socket } from "socket.io";
import { findTenantByCustomDomain, findTenantBySubdomain } from "../models/tenantDb";

let ioInstance: Server | null = null;

function normalizeSubdomain(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function extractSubdomainFromHost(rawHost: unknown): string {
  if (typeof rawHost !== "string") return "";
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

async function resolveCanonicalTenantSubdomain(rawInput: string): Promise<string> {
  const normalized = normalizeSubdomain(rawInput);
  if (!normalized) return "";
  try {
    if (normalized.includes(".")) {
      const byDomain = await findTenantByCustomDomain(normalized);
      if (byDomain?.subdomain) {
        return normalizeSubdomain(byDomain.subdomain);
      }
      const extracted = extractSubdomainFromHost(normalized);
      if (extracted) {
        const tenant = await findTenantBySubdomain(extracted);
        if (tenant?.subdomain) {
          return normalizeSubdomain(tenant.subdomain);
        }
        return extracted;
      }
    }
    const tenant = await findTenantBySubdomain(normalized);
    if (tenant?.subdomain) {
      return normalizeSubdomain(tenant.subdomain);
    }
  } catch {
    // Fallback to normalized subdomain if central DB lookup is unavailable
  }
  return normalized;
}

export function getTenantAdminRoom(subdomain: string): string {
  const normalized = normalizeSubdomain(subdomain);
  return `tenant:${normalized}:admin`;
}

export function initSocket(io: Server): void {
  ioInstance = io;

  io.on("connection", async (socket: Socket) => {
    const rawHost =
      typeof socket.handshake.headers.host === "string"
        ? socket.handshake.headers.host.split(":")[0].trim().toLowerCase()
        : "";
    const rawSubdomain =
      normalizeSubdomain(socket.handshake.query?.subdomain) ||
      normalizeSubdomain(socket.handshake.auth?.subdomain) ||
      normalizeSubdomain(socket.handshake.headers["x-subdomain"]) ||
      rawHost ||
      extractSubdomainFromHost(socket.handshake.headers.host);

    if (rawSubdomain) {
      const canonical = await resolveCanonicalTenantSubdomain(rawSubdomain);
      if (canonical) {
        socket.join(getTenantAdminRoom(canonical));
      }
    }

    socket.on("join_admin", async (rawInput: string) => {
      const canonical = await resolveCanonicalTenantSubdomain(rawInput);
      if (canonical) {
        socket.join(getTenantAdminRoom(canonical));
      }
    });
  });
}

export function emitNewOrder(subdomain: string, order: Record<string, unknown>): void {
  if (!ioInstance || !subdomain) return;
  ioInstance.to(getTenantAdminRoom(subdomain)).emit("new_order", order);
}

export function emitOrderUpdated(subdomain: string, order: Record<string, unknown>): void {
  if (!ioInstance || !subdomain) return;
  ioInstance.to(getTenantAdminRoom(subdomain)).emit("order_updated", order);
}

export function emitNewNotification(
  subdomain: string,
  notification: Record<string, unknown>
): void {
  if (!ioInstance || !subdomain) return;
  ioInstance.to(getTenantAdminRoom(subdomain)).emit("new_notification", notification);
}
