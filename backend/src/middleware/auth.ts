import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { UserModel, toSafeUser, type SafeUser } from "../models/User.js";
import { AUTH_COOKIE_NAME, verifySessionToken } from "../utils/auth.js";
import { AppError } from "./errorHandler.js";

export interface AuthenticatedRequest extends Request {
  user?: SafeUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (typeof token !== "string" || !token) {
    next(new AppError(401, "UNAUTHENTICATED", "Authentication required."));
    return;
  }

  let payload;
  try {
    payload = verifySessionToken(token);
  } catch {
    next(new AppError(401, "INVALID_SESSION", "Your session is invalid or expired."));
    return;
  }

  const user = await UserModel.findById(payload.sub).exec();
  if (!user || user.tokenVersion !== payload.tv) {
    next(new AppError(401, "INVALID_SESSION", "Your session is invalid or expired."));
    return;
  }

  req.user = toSafeUser(user);
  next();
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated state-changing requests.
 * Rejects browser requests whose Origin header does not match the configured CLIENT_ORIGIN.
 */
export function csrfOriginCheck(req: Request, _res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    next();
    return;
  }

  const origin = req.headers.origin;
  if (origin && origin !== env.CLIENT_ORIGIN) {
    next(new AppError(403, "CSRF_ORIGIN_MISMATCH", "Request origin is not permitted."));
    return;
  }

  next();
}

