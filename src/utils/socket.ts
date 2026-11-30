import { Server, Socket } from "socket.io";

let ioInstance: Server | null = null;

function normalizeSubdomain(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

export function getTenantAdminRoom(subdomain: string): string {
  const normalized = normalizeSubdomain(subdomain);
  return `tenant:${normalized}:admin`;
}

export function initSocket(io: Server): void {
  ioInstance = io;

  io.on("connection", (socket: Socket) => {
    const handshakeSubdomain =
      normalizeSubdomain(socket.handshake.query?.subdomain) ||
      normalizeSubdomain(socket.handshake.auth?.subdomain) ||
      normalizeSubdomain(socket.handshake.headers["x-subdomain"]);

    if (handshakeSubdomain) {
      socket.join(getTenantAdminRoom(handshakeSubdomain));
    }

    socket.on("join_admin", (rawSubdomain: string) => {
      const normalized = normalizeSubdomain(rawSubdomain);
      if (normalized) {
        socket.join(getTenantAdminRoom(normalized));
      }
    });
  });
}

export function emitNewOrder(subdomain: string, order: Record<string, unknown>): void {
  if (!ioInstance || !subdomain) return;
  ioInstance.to(getTenantAdminRoom(subdomain)).emit("new_order", order);
}

export function emitNewNotification(
  subdomain: string,
  notification: Record<string, unknown>
): void {
  if (!ioInstance || !subdomain) return;
  ioInstance.to(getTenantAdminRoom(subdomain)).emit("new_notification", notification);
}
