"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteNotificationsSchema = exports.notificationIdParamSchema = exports.getNotificationsQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.getNotificationsQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        page: zod_1.default.string().regex(/^\d+$/).optional(),
        limit: zod_1.default.string().regex(/^\d+$/).optional(),
    }),
});
exports.notificationIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Notification ID is required" }).uuid("Invalid notification ID"),
    }),
});
exports.deleteNotificationsSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        ids: zod_1.default.array(zod_1.default.string().uuid("Invalid notification ID")).optional(),
    })
        .optional(),
});
