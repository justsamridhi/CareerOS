import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { env, isProduction } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { applicationsRouter } from "./routes/applications.js";
import { authRouter } from "./routes/auth.js";
import { careersRouter } from "./routes/careers.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { healthRouter } from "./routes/health.js";
import { jobsRouter } from "./routes/jobs.js";
import { profileRouter } from "./routes/profile.js";
import { repolensRouter } from "./modules/repolens/repolens.routes.js";
import { brandRouter } from "./modules/brand/brand.routes.js";
import { companionRouter } from "./modules/companion/companion.routes.js";
import { speakFlowCoreRouter } from "./modules/speakflow/core/speakFlowCore.routes.js";
import { communityRouter } from "./modules/speakflow/community/community.routes.js";
import { debateRouter } from "./modules/speakflow/debate/debate.routes.js";
import { languageRouter } from "./modules/speakflow/language/language.routes.js";
import { rehearseRouter } from "./modules/speakflow/rehearse/rehearse.routes.js";
import { softSkillsRouter } from "./modules/speakflow/soft-skills/softSkills.routes.js";
import { vocabularyRouter } from "./modules/speakflow/vocabulary/vocabulary.routes.js";

export function createApp() {
  const app = express();

  // Required for secure cookies & accurate client IP rate limiting behind proxies.
  // Use TRUST_PROXY_HOPS=1 directly on Render, or TRUST_PROXY_HOPS=2 behind Vercel rewrite -> Render.
  if (isProduction) {
    app.set("trust proxy", env.TRUST_PROXY_HOPS);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 200,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Please try again later.",
        },
      },
    }),
  );

  // Endpoint-scoped JSON parsers for audio uploads MUST run BEFORE the global 1MB parser.
  // Once parsed, Express skips subsequent body-parser invocations on the same request.
  const repolensAudioParser = express.json({ limit: "4mb" });
  const companionAudioParser = express.json({ limit: "8mb" });
  const speakflowTranscribeParser = express.json({ limit: "12mb" });
  app.post("/api/v1/repolens/analyses/:id/answer", repolensAudioParser);
  app.post("/api/v1/repolens/analyses/:id/pitch-feedback", repolensAudioParser);
  app.post("/api/v1/companion/sessions/:id/voice", companionAudioParser);
  app.post("/api/v1/companion/progress/:exerciseId/voice", companionAudioParser);
  app.post("/api/v1/brand/progress/:activityId/voice", companionAudioParser);
  app.post("/api/v1/speakflow/sessions/:id/transcribe", speakflowTranscribeParser);

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(cookieParser(env.COOKIE_SECRET));

  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/profile", profileRouter);
  app.use("/api/v1/dashboard", dashboardRouter);
  app.use("/api/v1/careers", careersRouter);
  app.use("/api/v1/jobs", jobsRouter);
  app.use("/api/v1/applications", applicationsRouter);
  app.use("/api/v1/repolens", repolensRouter);
  app.use("/api/v1/brand", brandRouter);
  app.use("/api/v1/companion", companionRouter);
  app.use("/api/v1/speakflow/soft-skills", softSkillsRouter);
  app.use("/api/v1/speakflow/community", communityRouter);
  app.use("/api/v1/speakflow/vocabulary", vocabularyRouter);
  app.use("/api/v1/speakflow/debate", debateRouter);
  app.use("/api/v1/speakflow/rehearse", rehearseRouter);
  app.use("/api/v1/speakflow", languageRouter);
  app.use("/api/v1/speakflow", speakFlowCoreRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

