import { Router } from "express";
import { getDatabaseStatus } from "../config/db.js";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  const database = getDatabaseStatus();

  res.status(200).json({
    success: true,
    data: {
      status: database === "connected" ? "ok" : "degraded",
      service: "careeros-backend",
      timestamp: new Date().toISOString(),
      database,
    },
  });
});

