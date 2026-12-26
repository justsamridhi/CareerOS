import { createApp } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { env } from "./config/env.js";
import { startJobRefreshScheduler, stopJobRefreshScheduler } from "./services/jobScheduler.js";

async function start(): Promise<void> {
  try {
    await connectDatabase(env.MONGODB_URI);
  } catch (err: unknown) {
    const label = err instanceof Error ? err.name : "ConnectionError";
    const safeHint =
      err instanceof Error && err.message.includes("MONGODB_URI is not set")
        ? "MONGODB_URI is missing in backend/.env."
        : "Verify MONGODB_URI format, Atlas database user credentials, and Network Access IP allowlist.";
    console.error(`MongoDB connection failed (${label}). ${safeHint} Server not started.`);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.info(`CareerOS backend running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    startJobRefreshScheduler();
  });

  const shutdown = async (signal: string) => {
    console.info(`Received ${signal}. Shutting down gracefully...`);
    stopJobRefreshScheduler();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void start();
