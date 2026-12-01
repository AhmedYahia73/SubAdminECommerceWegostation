"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.optionalAuth = void 0;
const auth_1 = require("../utils/auth");
/**
 * Optional authentication middleware for storefront user endpoints.
 * - If a Bearer token (or token cookie) is provided, verifies it and sets req.user.
 * - If no token is provided, continues as unauthenticated (guest) request.
 */
const optionalAuth = (req, _res, next) => {
    try {
        const authHeader = req.headers.authorization;
        let token;
        if (authHeader && authHeader.startsWith("Bearer ")) {
            token = authHeader.split(" ")[1];
        }
        else if (req.cookies?.token) {
            token = req.cookies.token;
        }
        if (token) {
            req.user = (0, auth_1.verifyToken)(token);
        }
        next();
    }
    catch (error) {
        next(error);
    }
};
exports.optionalAuth = optionalAuth;
