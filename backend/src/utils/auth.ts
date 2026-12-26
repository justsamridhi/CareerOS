import bcrypt from "bcrypt";
import type { CookieOptions } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env, isProduction } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";

export const AUTH_COOKIE_NAME = "careeros_session";
const SALT_ROUNDS = 12;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export interface SessionTokenPayload {
  sub: string;
  role: "student" | "admin";
  tv: number;
}

function getJwtSecret(): string {
  if (!env.JWT_SECRET) {
    throw new AppError(
      500,
      "AUTH_CONFIG_ERROR",
      "Server authentication configuration is incomplete.",
    );
  }
  return env.JWT_SECRET;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function signSessionToken(payload: SessionTokenPayload): string {
  const options: SignOptions = {
    algorithm: "HS256",
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, getJwtSecret(), options);
}

export function verifySessionToken(token: string): SessionTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
  });

  if (
    !decoded ||
    typeof decoded !== "object" ||
    typeof decoded.sub !== "string" ||
    (decoded.role !== "student" && decoded.role !== "admin") ||
    typeof decoded.tv !== "number"
  ) {
    throw new Error("Invalid token payload");
  }

  return {
    sub: decoded.sub,
    role: decoded.role,
    tv: decoded.tv,
  };
}

export function getSessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    // SameSite=Lax works cleanly in both local Vite proxy and Vercel /api rewrite (same-origin)
    sameSite: "lax",
    path: "/",
    maxAge: ONE_DAY_MS,
  };
}

export function getClearCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
  };
}

