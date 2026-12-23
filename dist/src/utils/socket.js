"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTenantAdminRoom = getTenantAdminRoom;
exports.getTenantBranchRoom = getTenantBranchRoom;
exports.getTenantPosRoom = getTenantPosRoom;
exports.initSocket = initSocket;
exports.emitNewOrder = emitNewOrder;
exports.emitOrderUpdated = emitOrderUpdated;
exports.emitNewNotification = emitNewNotification;
exports.emitBranchOnlineOrderCreated = emitBranchOnlineOrderCreated;
exports.emitBranchOnlineOrderClaimed = emitBranchOnlineOrderClaimed;
exports.emitBranchOnlineOrderUpdated = emitBranchOnlineOrderUpdated;
exports.emitPosShiftHandoverPrompt = emitPosShiftHandoverPrompt;
const tenantDb_1 = require("../models/tenantDb");
let ioInstance = null;
function normalizeSubdomain(raw) {
    return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}
function extractSubdomainFromHost(rawHost) {
    if (typeof rawHost !== "string")
        return "";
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
async function resolveCanonicalTenantSubdomain(rawInput) {
    const normalized = normalizeSubdomain(rawInput);
    if (!normalized)
        return "";
    try {
        if (normalized.includes(".")) {
            const byDomain = await (0, tenantDb_1.findTenantByCustomDomain)(normalized);
            if (byDomain?.subdomain) {
                return normalizeSubdomain(byDomain.subdomain);
            }
            const extracted = extractSubdomainFromHost(normalized);
            if (extracted) {
                const tenant = await (0, tenantDb_1.findTenantBySubdomain)(extracted);
                if (tenant?.subdomain) {
                    return normalizeSubdomain(tenant.subdomain);
                }
                return extracted;
            }
        }
        const tenant = await (0, tenantDb_1.findTenantBySubdomain)(normalized);
        if (tenant?.subdomain) {
            return normalizeSubdomain(tenant.subdomain);
        }
    }
    catch {
        // Fallback to normalized subdomain if central DB lookup is unavailable
    }
    return normalized;
}
function getTenantAdminRoom(subdomain) {
    const normalized = normalizeSubdomain(subdomain);
    return `tenant:${normalized}:admin`;
}
function getTenantBranchRoom(subdomain, branchId) {
    const normalized = normalizeSubdomain(subdomain);
    return `tenant:${normalized}:branch:${branchId}`;
}
function getTenantPosRoom(subdomain, pointOfSaleId) {
    const normalized = normalizeSubdomain(subdomain);
    return `tenant:${normalized}:pos:${pointOfSaleId}`;
}
function initSocket(io) {
    ioInstance = io;
    io.on("connection", async (socket) => {
        const rawHost = typeof socket.handshake.headers.host === "string"
            ? socket.handshake.headers.host.split(":")[0].trim().toLowerCase()
            : "";
        const rawSubdomain = normalizeSubdomain(socket.handshake.query?.subdomain) ||
            normalizeSubdomain(socket.handshake.auth?.subdomain) ||
            normalizeSubdomain(socket.handshake.headers["x-subdomain"]) ||
            rawHost ||
            extractSubdomainFromHost(socket.handshake.headers.host);
        if (rawSubdomain) {
            const canonical = await resolveCanonicalTenantSubdomain(rawSubdomain);
            if (canonical) {
                socket.join(getTenantAdminRoom(canonical));
                const rawBranchId = typeof socket.handshake.query?.branchId === "string"
                    ? socket.handshake.query.branchId.trim()
                    : typeof socket.handshake.auth?.branchId === "string"
                        ? socket.handshake.auth.branchId.trim()
                        : "";
                if (rawBranchId) {
                    socket.join(getTenantBranchRoom(canonical, rawBranchId));
                }
                const rawPosId = typeof socket.handshake.query?.pointOfSaleId === "string"
                    ? socket.handshake.query.pointOfSaleId.trim()
                    : typeof socket.handshake.auth?.pointOfSaleId === "string"
                        ? socket.handshake.auth.pointOfSaleId.trim()
                        : "";
                if (rawPosId) {
                    socket.join(getTenantPosRoom(canonical, rawPosId));
                }
            }
        }
        socket.on("join_admin", async (rawInput) => {
            const canonical = await resolveCanonicalTenantSubdomain(rawInput);
            if (canonical) {
                socket.join(getTenantAdminRoom(canonical));
            }
        });
        socket.on("join_pos_branch", async (payload) => {
            const canonical = await resolveCanonicalTenantSubdomain(payload?.subdomain || "");
            const branchId = typeof payload?.branchId === "string" ? payload.branchId.trim() : "";
            if (canonical && branchId) {
                socket.join(getTenantBranchRoom(canonical, branchId));
            }
        });
        socket.on("join_pos", async (payload) => {
            const canonical = await resolveCanonicalTenantSubdomain(payload?.subdomain || "");
            const posId = typeof payload?.pointOfSaleId === "string" ? payload.pointOfSaleId.trim() : "";
            if (canonical && posId) {
                socket.join(getTenantPosRoom(canonical, posId));
            }
        });
    });
}
function emitNewOrder(subdomain, order) {
    if (!ioInstance || !subdomain)
        return;
    ioInstance.to(getTenantAdminRoom(subdomain)).emit("new_order", order);
}
function emitOrderUpdated(subdomain, order) {
    if (!ioInstance || !subdomain)
        return;
    ioInstance.to(getTenantAdminRoom(subdomain)).emit("order_updated", order);
}
function emitNewNotification(subdomain, notification) {
    if (!ioInstance || !subdomain)
        return;
    ioInstance.to(getTenantAdminRoom(subdomain)).emit("new_notification", notification);
}
function emitBranchOnlineOrderCreated(subdomain, branchId, order) {
    if (!ioInstance || !subdomain || !branchId)
        return;
    ioInstance.to(getTenantBranchRoom(subdomain, branchId)).emit("online_order:created", order);
}
function emitBranchOnlineOrderClaimed(subdomain, branchId, payload) {
    if (!ioInstance || !subdomain || !branchId)
        return;
    ioInstance.to(getTenantBranchRoom(subdomain, branchId)).emit("online_order:claimed", payload);
}
function emitBranchOnlineOrderUpdated(subdomain, branchId, order) {
    if (!ioInstance || !subdomain || !branchId)
        return;
    ioInstance.to(getTenantBranchRoom(subdomain, branchId)).emit("online_order:updated", order);
}
function emitPosShiftHandoverPrompt(subdomain, pointOfSaleId, payload) {
    if (!ioInstance || !subdomain || !pointOfSaleId)
        return;
    ioInstance.to(getTenantPosRoom(subdomain, pointOfSaleId)).emit("shift:handover_prompt", payload);
}
