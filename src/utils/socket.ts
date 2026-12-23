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

export function getTenantBranchRoom(subdomain: string, branchId: string): string {
  const normalized = normalizeSubdomain(subdomain);
  return `tenant:${normalized}:branch:${branchId}`;
}

export function getTenantPosRoom(subdomain: string, pointOfSaleId: string): string {
  const normalized = normalizeSubdomain(subdomain);
  return `tenant:${normalized}:pos:${pointOfSaleId}`;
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
        const rawBranchId =
          typeof socket.handshake.query?.branchId === "string"
            ? socket.handshake.query.branchId.trim()
            : typeof socket.handshake.auth?.branchId === "string"
              ? socket.handshake.auth.branchId.trim()
              : "";
        if (rawBranchId) {
          socket.join(getTenantBranchRoom(canonical, rawBranchId));
        }
        const rawPosId =
          typeof socket.handshake.query?.pointOfSaleId === "string"
            ? socket.handshake.query.pointOfSaleId.trim()
            : typeof socket.handshake.auth?.pointOfSaleId === "string"
              ? socket.handshake.auth.pointOfSaleId.trim()
              : "";
        if (rawPosId) {
          socket.join(getTenantPosRoom(canonical, rawPosId));
        }
      }
    }

    socket.on("join_admin", async (rawInput: string) => {
      const canonical = await resolveCanonicalTenantSubdomain(rawInput);
      if (canonical) {
        socket.join(getTenantAdminRoom(canonical));
      }
    });

    socket.on("join_pos_branch", async (payload: { subdomain?: string; branchId?: string }) => {
      const canonical = await resolveCanonicalTenantSubdomain(payload?.subdomain || "");
      const branchId = typeof payload?.branchId === "string" ? payload.branchId.trim() : "";
      if (canonical && branchId) {
        socket.join(getTenantBranchRoom(canonical, branchId));
      }
    });

    socket.on("join_pos", async (payload: { subdomain?: string; pointOfSaleId?: string }) => {
      const canonical = await resolveCanonicalTenantSubdomain(payload?.subdomain || "");
      const posId = typeof payload?.pointOfSaleId === "string" ? payload.pointOfSaleId.trim() : "";
      if (canonical && posId) {
        socket.join(getTenantPosRoom(canonical, posId));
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

export function emitBranchOnlineOrderCreated(
  subdomain: string,
  branchId: string,
  order: Record<string, unknown>
): void {
  if (!ioInstance || !subdomain || !branchId) return;
  ioInstance.to(getTenantBranchRoom(subdomain, branchId)).emit("online_order:created", order);
}

export function emitBranchOnlineOrderClaimed(
  subdomain: string,
  branchId: string,
  payload: { orderId: string; handledByCashierId: string; status: string }
): void {
  if (!ioInstance || !subdomain || !branchId) return;
  ioInstance.to(getTenantBranchRoom(subdomain, branchId)).emit("online_order:claimed", payload);
}

export function emitBranchOnlineOrderUpdated(
  subdomain: string,
  branchId: string,
  order: Record<string, unknown>
): void {
  if (!ioInstance || !subdomain || !branchId) return;
  ioInstance.to(getTenantBranchRoom(subdomain, branchId)).emit("online_order:updated", order);
}

export function emitPosShiftHandoverPrompt(
  subdomain: string,
  pointOfSaleId: string,
  payload: Record<string, unknown>
): void {
  if (!ioInstance || !subdomain || !pointOfSaleId) return;
  ioInstance.to(getTenantPosRoom(subdomain, pointOfSaleId)).emit("shift:handover_prompt", payload);
}
