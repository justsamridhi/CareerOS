import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: "NOT_FOUND",
      message: `Route ${req.method} ${req.originalUrl} not found.`,
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    const details: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "body";
      details[key] ??= [];
      details[key].push(issue.message);
    }

    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed.",
        details,
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (
    err &&
    typeof err === "object" &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  ) {
    res.status(409).json({
      success: false,
      error: {
        code: "DUPLICATE_RESOURCE",
        message: "A record with this unique value already exists.",
      },
    });
    return;
  }

  if (
    err &&
    typeof err === "object" &&
    "name" in err &&
    ((err as { name?: unknown }).name === "MongoNetworkError" ||
      (err as { name?: unknown }).name === "MongooseServerSelectionError")
  ) {
    res.status(503).json({
      success: false,
      error: {
        code: "DATABASE_UNAVAILABLE",
        message: "Database service is temporarily unavailable.",
      },
    });
    return;
  }

  // Handle body-parser Payload Too Large cleanly (never leak stack trace).
  if (
    err &&
    typeof err === "object" &&
    "type" in err &&
    (err as { type?: unknown }).type === "entity.too.large"
  ) {
    res.status(413).json({
      success: false,
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body exceeds the allowed size limit.",
      },
    });
    return;
  }

  // Safe diagnostic metadata only — never log request bodies, headers, keys, or tokens.
  const label = err instanceof Error ? err.name : "UnknownError";
  console.error(
    `Unhandled backend error (${label}) on ${_req.method} ${_req.path} at ${new Date().toISOString()}.`,
  );

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected server error occurred.",
    },
  });
}
