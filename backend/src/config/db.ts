import mongoose from "mongoose";

export type DatabaseStatus = "connected" | "connecting" | "disconnected";

export function getDatabaseStatus(): DatabaseStatus {
  switch (mongoose.connection.readyState) {
    case 1:
      return "connected";
    case 2:
      return "connecting";
    default:
      return "disconnected";
  }
}

export async function connectDatabase(mongoUri?: string): Promise<void> {
  if (!mongoUri || !mongoUri.trim()) {
    throw new Error("MONGODB_URI is not set in backend/.env.");
  }

  mongoose.set("strictQuery", true);

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB connection lost.");
  });

  mongoose.connection.on("error", (err: unknown) => {
    const label = err instanceof Error ? err.name : "UnknownError";
    console.error(`MongoDB runtime error (${label}).`);
  });

  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 8000,
  });

  const dbName = mongoose.connection.name || "default";
  console.info(`MongoDB connected successfully (database: ${dbName}).`);
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
