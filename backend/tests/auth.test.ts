import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../src/config/env.js";
import { createApp } from "../src/app.js";
import { UserModel, type UserDoc } from "../src/models/User.js";
import {
  AUTH_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../src/utils/auth.js";

interface StoredUser {
  _id: mongoose.Types.ObjectId;
  fullName: string;
  email: string;
  passwordHash: string;
  role: "student" | "admin";
  profileCompleted: boolean;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

describe("Backend Authentication API", () => {
  const app = createApp();
  let store: StoredUser[];

  beforeAll(() => {
    env.JWT_SECRET = "test-jwt-secret-with-at-least-32-characters-long";
    env.COOKIE_SECRET = "test-cookie-secret-with-at-least-32-characters";
  });

  beforeEach(() => {
    store = [];

    vi.spyOn(UserModel, "findOne").mockImplementation(((filter: { email?: string }) => {
      const found = store.find((u) => u.email === filter.email) ?? null;
      return {
        select: () => ({
          exec: async () => found,
        }),
        exec: async () => found,
      } as never;
    }) as never);

    vi.spyOn(UserModel, "findById").mockImplementation(((id: string) => {
      const found = store.find((u) => u._id.toString() === id) ?? null;
      return {
        exec: async () => found as unknown as UserDoc | null,
      } as never;
    }) as never);

    vi.spyOn(UserModel, "create").mockImplementation((async (data: Omit<StoredUser, "_id" | "createdAt" | "updatedAt">) => {
      const now = new Date();
      const record: StoredUser = {
        ...data,
        _id: new mongoose.Types.ObjectId(),
        createdAt: now,
        updatedAt: now,
      };
      store.push(record);
      return record;
    }) as never);

    vi.spyOn(UserModel, "updateOne").mockImplementation(((
      filter: { _id?: string },
      update: { $inc?: { tokenVersion?: number } },
    ) => ({
      exec: async () => {
        const found = store.find((u) => u._id.toString() === filter._id);
        if (found && update.$inc?.tokenVersion) {
          found.tokenVersion += update.$inc.tokenVersion;
        }
        return { modifiedCount: found ? 1 : 0 };
      },
    })) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("signs and verifies session tokens using an object payload with expiresIn", () => {
    const token = signSessionToken({
      sub: "507f1f77bcf86cd799439011",
      role: "student",
      tv: 2,
    });
    const decoded = verifySessionToken(token);
    expect(decoded).toEqual({
      sub: "507f1f77bcf86cd799439011",
      role: "student",
      tv: 2,
    });
    const parts = token.split(".");
    const payload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as {
      exp?: number;
      iat?: number;
    };
    expect(typeof payload.exp).toBe("number");
    expect(typeof payload.iat).toBe("number");
    expect(payload.exp!).toBeGreaterThan(payload.iat!);
  });

  it("registers a new user, hashes password with bcrypt, sets httpOnly cookie, and hides passwordHash", async () => {
    const res = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Asha Rao",
      email: "  ASHA@Example.com ",
      password: "Password1",
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe("asha@example.com");
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.tokenVersion).toBeUndefined();

    const setCookie = res.headers["set-cookie"]?.[0] ?? "";
    expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");

    expect(store).toHaveLength(1);
    expect(store[0]!.passwordHash).not.toBe("Password1");
    expect(await verifyPassword("Password1", store[0]!.passwordHash)).toBe(true);
  });

  it("rejects duplicate registration with 409", async () => {
    await request(app).post("/api/v1/auth/signup").send({
      fullName: "Asha Rao",
      email: "asha@example.com",
      password: "Password1",
    });

    const dup = await request(app).post("/api/v1/auth/signup").send({
      fullName: "Asha Again",
      email: "ASHA@example.com",
      password: "Password1",
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("EMAIL_EXISTS");
  });

  it("rejects invalid signup bodies with 400 VALIDATION_ERROR", async () => {
    const res = await request(app).post("/api/v1/auth/signup").send({
      fullName: "A",
      email: "not-an-email",
      password: "weak",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("logs in valid user and returns generic 401 for wrong password or unknown email", async () => {
    await request(app).post("/api/v1/auth/signup").send({
      fullName: "Dev Patel",
      email: "dev@example.com",
      password: "Password1",
    });

    const wrongPass = await request(app).post("/api/v1/auth/login").send({
      email: "dev@example.com",
      password: "WrongPassword9",
    });
    expect(wrongPass.status).toBe(401);
    expect(wrongPass.body.error.code).toBe("INVALID_CREDENTIALS");

    const unknownEmail = await request(app).post("/api/v1/auth/login").send({
      email: "nobody@example.com",
      password: "Password1",
    });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.message).toBe(wrongPass.body.error.message);

    const ok = await request(app).post("/api/v1/auth/login").send({
      email: "DEV@example.com",
      password: "Password1",
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.email).toBe("dev@example.com");
    expect(ok.body.data.user.passwordHash).toBeUndefined();
  });

  it("protects /me, isolates multiple users, and invalidates token on logout", async () => {
    const unauth = await request(app).get("/api/v1/auth/me");
    expect(unauth.status).toBe(401);

    const badCookie = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `${AUTH_COOKIE_NAME}=invalid.jwt.token`);
    expect(badCookie.status).toBe(401);

    const agentA = request.agent(app);
    const agentB = request.agent(app);

    await agentA.post("/api/v1/auth/signup").send({
      fullName: "User A",
      email: "a@example.com",
      password: "Password1",
    });
    await agentB.post("/api/v1/auth/signup").send({
      fullName: "User B",
      email: "b@example.com",
      password: "Password1",
    });

    const meA = await agentA.get("/api/v1/auth/me");
    const meB = await agentB.get("/api/v1/auth/me");
    expect(meA.status).toBe(200);
    expect(meB.status).toBe(200);
    expect(meA.body.data.user.email).toBe("a@example.com");
    expect(meB.body.data.user.email).toBe("b@example.com");
    expect(meA.body.data.user.id).not.toBe(meB.body.data.user.id);

    const logoutA = await agentA.post("/api/v1/auth/logout");
    expect(logoutA.status).toBe(200);

    // Server-side tokenVersion increment invalidates old cookie even if replayed
    const afterLogout = await agentA.get("/api/v1/auth/me");
    expect(afterLogout.status).toBe(401);

    // User B remains unaffected
    const stillB = await agentB.get("/api/v1/auth/me");
    expect(stillB.status).toBe(200);
    expect(stillB.body.data.user.email).toBe("b@example.com");
  });

  it("blocks state-changing requests from an untrusted Origin header (CSRF defense)", async () => {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .set("Origin", "https://evil.example.com")
      .send({ email: "dev@example.com", password: "Password1" });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_ORIGIN_MISMATCH");
  });

  it("rejects tampered JWT tokens and returns 503 when MongoDB is unavailable", async () => {
    const tampered = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `${AUTH_COOKIE_NAME}=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.bad-sig`);
    expect(tampered.status).toBe(401);
    expect(tampered.body.error.code).toBe("INVALID_SESSION");

    vi.spyOn(UserModel, "findOne").mockImplementationOnce((() => ({
      select: () => ({
        exec: async () => {
          const err = new Error("Topology closed");
          err.name = "MongooseServerSelectionError";
          throw err;
        },
      }),
      exec: async () => {
        const err = new Error("Topology closed");
        err.name = "MongooseServerSelectionError";
        throw err;
      },
    })) as never);

    const dbDown = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "dev@example.com", password: "Password1" });
    expect(dbDown.status).toBe(503);
    expect(dbDown.body.error.code).toBe("DATABASE_UNAVAILABLE");
  });
});

