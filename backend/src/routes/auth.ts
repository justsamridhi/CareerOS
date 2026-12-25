import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { csrfOriginCheck, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { UserModel, toSafeUser } from "../models/User.js";
import {
  AUTH_COOKIE_NAME,
  getClearCookieOptions,
  getSessionCookieOptions,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../utils/auth.js";
import { loginSchema, signupSchema } from "../validators/auth.js";

export const authRouter = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many authentication attempts. Please try again later.",
    },
  },
});

authRouter.use(csrfOriginCheck);

authRouter.post("/signup", authRateLimiter, async (req, res) => {
  const input = signupSchema.parse(req.body);

  const existing = await UserModel.findOne({ email: input.email }).exec();
  if (existing) {
    throw new AppError(409, "EMAIL_EXISTS", "An account with this email already exists.");
  }

  const passwordHash = await hashPassword(input.password);

  const created = await UserModel.create({
    fullName: input.fullName,
    email: input.email,
    passwordHash,
    role: "student",
    profileCompleted: false,
    tokenVersion: 0,
  });

  const token = signSessionToken({
    sub: created._id.toString(),
    role: created.role,
    tv: created.tokenVersion,
  });

  res.cookie(AUTH_COOKIE_NAME, token, getSessionCookieOptions());

  res.status(201).json({
    success: true,
    data: { user: toSafeUser(created) },
  });
});

authRouter.post("/login", authRateLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body);

  const user = await UserModel.findOne({ email: input.email })
    .select("+passwordHash")
    .exec();

  if (!user) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  const isMatch = await verifyPassword(input.password, user.passwordHash);
  if (!isMatch) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }

  const token = signSessionToken({
    sub: user._id.toString(),
    role: user.role,
    tv: user.tokenVersion,
  });

  res.cookie(AUTH_COOKIE_NAME, token, getSessionCookieOptions());

  res.status(200).json({
    success: true,
    data: { user: toSafeUser(user) },
  });
});

authRouter.post("/logout", async (req, res) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];

  if (typeof token === "string" && token) {
    try {
      const payload = verifySessionToken(token);
      await UserModel.updateOne(
        { _id: payload.sub },
        { $inc: { tokenVersion: 1 } },
      ).exec();
    } catch {
      // Token already invalid/expired; proceed to clear cookie cleanly.
    }
  }

  res.clearCookie(AUTH_COOKIE_NAME, getClearCookieOptions());

  res.status(200).json({
    success: true,
    data: { loggedOut: true },
  });
});

authRouter.get("/me", requireAuth, (req: AuthenticatedRequest, res) => {
  res.status(200).json({
    success: true,
    data: { user: req.user },
  });
});

