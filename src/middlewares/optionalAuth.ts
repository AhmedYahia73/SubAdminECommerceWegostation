import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../utils/auth";

/**
 * Optional authentication middleware for storefront user endpoints.
 * - If a Bearer token (or token cookie) is provided, verifies it and sets req.user.
 * - If no token is provided, continues as unauthenticated (guest) request.
 */
export const optionalAuth = (req: Request, _res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    let token: string | undefined;

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if ((req as any).cookies?.token) {
      token = (req as any).cookies.token;
    }

    if (token) {
      req.user = verifyToken(token);
    }

    next();
  } catch (error) {
    next(error);
  }
};
