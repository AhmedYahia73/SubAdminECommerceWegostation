"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateShiftSchema = exports.createShiftSchema = void 0;
const zod_1 = __importDefault(require("zod"));
const hhmm = zod_1.default.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:mm");
exports.createShiftSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255),
        startTime: hhmm,
        maxStartTime: hhmm,
        endTime: hhmm,
        status: zod_1.default.enum(["active", "inactive"]),
    })
        .strict(),
});
exports.updateShiftSchema = zod_1.default.object({
    params: zod_1.default.object({ id: zod_1.default.string().trim().min(1) }),
    body: zod_1.default
        .object({
        name: zod_1.default.string().trim().min(1).max(255).optional(),
        startTime: hhmm.optional(),
        maxStartTime: hhmm.optional(),
        endTime: hhmm.optional(),
        status: zod_1.default.enum(["active", "inactive"]).optional(),
    })
        .strict(),
});
