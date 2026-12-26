import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { CAREER_SEED_DATA } from "../data/careerSeedData.js";
import { CareerRoleModel } from "../models/CareerRole.js";

async function seedCareers(): Promise<void> {
  await connectDatabase(env.MONGODB_URI);

  const operations = CAREER_SEED_DATA.map((item) => ({
    updateOne: {
      filter: { slug: item.slug },
      update: { $set: item },
      upsert: true,
    },
  }));

  const result = await CareerRoleModel.bulkWrite(operations);
  console.info(
    `Career seed complete: ${result.upsertedCount} inserted, ${result.modifiedCount} updated, ${CAREER_SEED_DATA.length} total roles.`,
  );

  await disconnectDatabase();
}

seedCareers().catch(async (err: unknown) => {
  const label = err instanceof Error ? err.name : "SeedError";
  console.error(`Career seed failed (${label}).`);
  await disconnectDatabase();
  process.exit(1);
});

