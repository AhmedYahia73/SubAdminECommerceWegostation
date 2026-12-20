"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.round2 = round2;
exports.round3 = round3;
exports.toNum = toNum;
exports.toDecimalStr = toDecimalStr;
exports.generateNumericReference = generateNumericReference;
exports.getListPagination = getListPagination;
exports.parseDateRange = parseDateRange;
exports.toIsoDate = toIsoDate;
exports.extractLocalizedName = extractLocalizedName;
exports.parseJsonArray = parseJsonArray;
exports.extractSingleLocation = extractSingleLocation;
const crypto_1 = require("crypto");
function round2(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
function round3(value) {
    return Math.round((value + Number.EPSILON) * 1000) / 1000;
}
function toNum(value, fallback = 0) {
    if (value === null || value === undefined || value === "")
        return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}
function toDecimalStr(value, places = 2) {
    const factor = Math.pow(10, places);
    const rounded = Math.round((value + Number.EPSILON) * factor) / factor;
    return rounded.toFixed(places);
}
function generateNumericReference() {
    const ts = Date.now().toString().slice(-8);
    const rand = (0, crypto_1.randomInt)(1000, 9999).toString();
    return `${ts}${rand}`;
}
function getListPagination(req) {
    const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
    const rawLimit = parseInt(String(req.query.limit || "10"), 10) || 10;
    const limit = Math.min(100, Math.max(1, rawLimit));
    const offset = (page - 1) * limit;
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    return { page, limit, offset, search };
}
function parseDateRange(dateFromRaw, dateToRaw) {
    let start = null;
    let end = null;
    if (typeof dateFromRaw === "string" && dateFromRaw.trim()) {
        start = new Date(`${dateFromRaw.trim()}T00:00:00.000Z`);
        if (Number.isNaN(start.getTime()))
            start = null;
    }
    if (typeof dateToRaw === "string" && dateToRaw.trim()) {
        end = new Date(`${dateToRaw.trim()}T23:59:59.999Z`);
        if (Number.isNaN(end.getTime()))
            end = null;
    }
    return { start, end };
}
function toIsoDate(d) {
    const dt = typeof d === "string" ? new Date(d) : d;
    return dt.toISOString().slice(0, 10);
}
function extractLocalizedName(raw) {
    if (!raw)
        return { name: "", nameAr: "" };
    let obj = raw;
    if (typeof raw === "string") {
        try {
            obj = JSON.parse(raw);
        }
        catch {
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
function parseJsonArray(raw) {
    if (Array.isArray(raw))
        return raw.map(String).filter(Boolean);
    if (typeof raw === "string") {
        try {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
        }
        catch {
            return [];
        }
    }
    return [];
}
function extractSingleLocation(branchId, warehouseId) {
    const b = branchId && branchId.trim() ? branchId.trim() : null;
    const w = warehouseId && warehouseId.trim() ? warehouseId.trim() : null;
    if ((b && w) || (!b && !w))
        return null;
    if (b)
        return { branchId: b, warehouseId: null, type: "branch", id: b };
    return { branchId: null, warehouseId: w, type: "warehouse", id: w };
}
