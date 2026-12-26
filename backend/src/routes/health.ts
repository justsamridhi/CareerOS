import { Router } from "express";
import { getDatabaseStatus } from "../config/db.js";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  const database = getDatabaseStatus();
  const isHealthy = database === "connected";

  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    data: {
      status: isHealthy ? "ok" : "degraded",
      service: "careeros-backend",
      timestamp: new Date().toISOString(),
      database,
    },
  });
});

