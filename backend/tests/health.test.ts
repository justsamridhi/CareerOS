import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import * as db from "../src/config/db.js";

describe("Backend health & error handling", () => {
  const app = createApp();

  it("GET /api/v1/health returns HTTP 503 degraded envelope when database is disconnected", async () => {
    const res = await request(app).get("/api/v1/health");

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.status).toBe("degraded");
    expect(res.body.data.service).toBe("careeros-backend");
    expect(res.body.data.database).toBe("disconnected");
  });

  it("GET /api/v1/health returns HTTP 200 ok envelope when database is connected", async () => {
    const spy = vi.spyOn(db, "getDatabaseStatus").mockReturnValue("connected");
    try {
      const res = await request(app).get("/api/v1/health");

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe("ok");
      expect(res.body.data.service).toBe("careeros-backend");
      expect(res.body.data.database).toBe("connected");
    } finally {
      spy.mockRestore();
    }
  });

  it("returns structured 404 for unknown routes", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});

