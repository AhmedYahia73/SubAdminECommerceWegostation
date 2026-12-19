import { randomInt } from "crypto";
import { Request } from "express";

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

export function toNum(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function toDecimalStr(value: number, places: 2 | 3 | 4 = 2): string {
  const factor = Math.pow(10, places);
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
  return rounded.toFixed(places);
}

export function generateNumericReference(): string {
  const ts = Date.now().toString().slice(-8);
  const rand = randomInt(1000, 9999).toString();
  return `${ts}${rand}`;
}

export function getListPagination(req: Request) {
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const rawLimit = parseInt(String(req.query.limit || "10"), 10) || 10;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const offset = (page - 1) * limit;
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  return { page, limit, offset, search };
}

export function parseDateRange(dateFromRaw: unknown, dateToRaw: unknown) {
  let start: Date | null = null;
  let end: Date | null = null;
  if (typeof dateFromRaw === "string" && dateFromRaw.trim()) {
    start = new Date(`${dateFromRaw.trim()}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime())) start = null;
  }
  if (typeof dateToRaw === "string" && dateToRaw.trim()) {
    end = new Date(`${dateToRaw.trim()}T23:59:59.999Z`);
    if (Number.isNaN(end.getTime())) end = null;
  }
  return { start, end };
}

export function toIsoDate(d: Date | string): string {
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toISOString().slice(0, 10);
}

export function extractLocalizedName(raw: unknown): { name: string; nameAr: string } {
  if (!raw) return { name: "", nameAr: "" };
  let obj: any = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw);
    } catch {
      return { name: raw, nameAr: raw };
    }
  }
  if (typeof obj === "object" && obj !== null) {
    const en = String(obj.en ?? obj.ar ?? Object.values(obj)[0] ?? "");
    const ar = String(obj.ar ?? obj.en ?? Object.values(obj)[0] ?? "");
    return { name: en, nameAr: ar };
  }
  const str = String(obj);
  return { name: str, nameAr: str };
}

export function parseJsonArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function extractSingleLocation(
  branchId?: string | null,
  warehouseId?: string | null
): { branchId: string | null; warehouseId: string | null; type: "branch" | "warehouse"; id: string } | null {
  const b = branchId && branchId.trim() ? branchId.trim() : null;
  const w = warehouseId && warehouseId.trim() ? warehouseId.trim() : null;
  if ((b && w) || (!b && !w)) return null;
  if (b) return { branchId: b, warehouseId: null, type: "branch", id: b };
  return { branchId: null, warehouseId: w!, type: "warehouse", id: w! };
}
