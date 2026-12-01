"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteContactsSchema = exports.contactIdParamSchema = exports.getContactsQuerySchema = void 0;
const zod_1 = __importDefault(require("zod"));
exports.getContactsQuerySchema = zod_1.default.object({
    query: zod_1.default.object({
        page: zod_1.default.string().regex(/^\d+$/).optional(),
        limit: zod_1.default.string().regex(/^\d+$/).optional(),
    }),
});
exports.contactIdParamSchema = zod_1.default.object({
    params: zod_1.default.object({
        id: zod_1.default.string({ required_error: "Contact ID is required" }).uuid("Invalid contact ID"),
    }),
});
exports.deleteContactsSchema = zod_1.default.object({
    body: zod_1.default
        .object({
        ids: zod_1.default.array(zod_1.default.string().uuid("Invalid contact ID")).optional(),
    })
        .optional(),
});
