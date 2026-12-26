import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import {
  csrfOriginCheck,
  requireAuth,
  type AuthenticatedRequest,
} from "../../../middleware/auth.js";
import { AppError } from "../../../middleware/errorHandler.js";
import { isCapabilitySupported } from "../language/language.registry.js";
import { synthesizeCharacterSpeech } from "../soft-skills/speakflowSarvam.service.js";
import { parseVocabularyCsv } from "./csvImport.js";
import {
  MS_PER_DAY,
  computeRetrievability,
  createInitialFsrsState,
  scheduleFsrsReview,
} from "./fsrs.service.js";
import {
  evaluateSentenceWithSarvam,
  generateVocabularyWithSarvam,
} from "./generation.service.js";
import {
  UserVocabularyStateModel,
  VocabularyCardModel,
  VocabularyDeckMembershipModel,
  VocabularyDeckModel,
  VocabularyDeckReportModel,
  VocabularyReviewLogModel,
  type VocabularyCardDoc,
  type VocabularyDeckDoc,
} from "./vocabulary.models.js";
import type { VocabularyCardDto, VocabularyDeckDto } from "./vocabulary.types.js";
import {
  communityDeckQuerySchema,
  createCardSchema,
  createDeckSchema,
  generateVocabularySchema,
  importCsvSchema,
  objectIdSchema,
  reportDeckSchema,
  sentenceFeedbackSchema,
  submitReviewSchema,
  updateCardSchema,
  updateDeckSchema,
} from "./vocabulary.validators.js";

export const vocabularyRouter = Router();

const vocabAiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 35,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const authReq = req as AuthenticatedRequest;
    if (authReq.user?.id) return `user:${authReq.user.id}`;
    return ipKeyGenerator(req.ip ?? "127.0.0.1");
  },
  message: {
    success: false,
    error: {
      code: "RATE_LIMITED",
      message: "Too many AI vocabulary requests. Please wait a few minutes.",
    },
  },
});

const DEFAULT_DAILY_NEW_LIMIT = 20;
const DEFAULT_DAILY_REVIEW_LIMIT = 100;

function normalizeWord(word: string): string {
  return word.trim().toLowerCase().replace(/\s+/g, " ");
}

function toCardDto(doc: VocabularyCardDoc): VocabularyCardDto {
  return {
    id: doc._id.toString(),
    deckId: doc.deckId.toString(),
    word: doc.word,
    nativeScript: doc.nativeScript ?? "",
    meaning: doc.meaning,
    partOfSpeech: doc.partOfSpeech ?? "",
    pronunciation: doc.pronunciation ?? "",
    exampleSentence: doc.exampleSentence ?? "",
    exampleTranslation: doc.exampleTranslation ?? "",
    usageNote: doc.usageNote ?? "",
    synonyms: doc.synonyms ?? [],
    difficulty: doc.difficulty,
    tags: doc.tags ?? [],
    source: doc.source,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function toDeckDto(
  doc: VocabularyDeckDoc,
  userId: string,
  stats?: { dueCount?: number; learnedCount?: number; saved?: boolean },
): VocabularyDeckDto {
  return {
    id: doc._id.toString(),
    ownerDisplayName: doc.ownerDisplayName,
    isOwner: doc.ownerId.toString() === userId,
    title: doc.title,
    description: doc.description ?? "",
    language: doc.language,
    explanationLanguage: doc.explanationLanguage,
    visibility: doc.visibility,
    sourceDeckId: doc.sourceDeckId ? doc.sourceDeckId.toString() : null,
    sourceAttribution: doc.sourceAttribution ?? null,
    cardCount: doc.cardCount ?? 0,
    dueCount: stats?.dueCount ?? 0,
    learnedCount: stats?.learnedCount ?? 0,
    tags: doc.tags ?? [],
    difficulty: doc.difficulty,
    saved: stats?.saved ?? false,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function startOfUserDayUtc(now: Date, tzOffsetMinutes: number): Date {
  const shifted = new Date(now.getTime() + tzOffsetMinutes * 60_000);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - tzOffsetMinutes * 60_000);
}

vocabularyRouter.use(csrfOriginCheck);
vocabularyRouter.use(requireAuth);

/* -------------------------------------------------------------------------- */
/* 1. Personal & Saved Decks CRUD                                             */
/* -------------------------------------------------------------------------- */
vocabularyRouter.get("/decks", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const now = new Date();
  const [ownedDecks, memberships] = await Promise.all([
    VocabularyDeckModel.find({ ownerId: userId }).sort({ updatedAt: -1 }).exec(),
    VocabularyDeckMembershipModel.find({ userId }).lean().exec(),
  ]);

  const savedDeckIds = memberships.map((m) => m.deckId);
  const savedDecks =
    savedDeckIds.length > 0
      ? await VocabularyDeckModel.find({
          _id: { $in: savedDeckIds },
          visibility: "public",
          ownerId: { $ne: userId },
        }).exec()
      : [];

  const allDecks = [...ownedDecks, ...savedDecks];
  const allDeckIds = allDecks.map((d) => d._id);
  const states =
    allDeckIds.length > 0
      ? await UserVocabularyStateModel.find({ userId, deckId: { $in: allDeckIds } })
          .lean()
          .exec()
      : [];

  const dueByDeck = new Map<string, number>();
  const learnedByDeck = new Map<string, number>();
  const trackedByDeck = new Map<string, number>();

  for (const s of states) {
    const key = s.deckId.toString();
    trackedByDeck.set(key, (trackedByDeck.get(key) ?? 0) + 1);
    if (s.due <= now) dueByDeck.set(key, (dueByDeck.get(key) ?? 0) + 1);
    if (s.state === 2) learnedByDeck.set(key, (learnedByDeck.get(key) ?? 0) + 1);
  }

  const savedSet = new Set(savedDeckIds.map((id) => id.toString()));

  res.status(200).json({
    success: true,
    data: {
      decks: allDecks.map((d) => {
        const key = d._id.toString();
        const untrackedNew = Math.max(0, d.cardCount - (trackedByDeck.get(key) ?? 0));
        return toDeckDto(d, userId, {
          dueCount: (dueByDeck.get(key) ?? 0) + untrackedNew,
          learnedCount: learnedByDeck.get(key) ?? 0,
          saved: savedSet.has(key),
        });
      }),
    },
  });
});

vocabularyRouter.post("/decks", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = createDeckSchema.parse(req.body);
  const created = await VocabularyDeckModel.create({
    ownerId: user.id,
    ownerDisplayName: user.fullName || "Learner",
    title: input.title,
    description: input.description,
    language: input.language,
    explanationLanguage: input.explanationLanguage,
    difficulty: input.difficulty,
    tags: input.tags,
    visibility: "private",
    cardCount: 0,
  });

  res.status(201).json({ success: true, data: { deck: toDeckDto(created, user.id) } });
});

vocabularyRouter.get("/decks/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const deck = await VocabularyDeckModel.findById(id).exec();
  if (!deck) throw new AppError(404, "DECK_NOT_FOUND", "Vocabulary deck not found.");

  const isOwner = deck.ownerId.toString() === userId;
  if (!isOwner && deck.visibility !== "public") {
    throw new AppError(403, "FORBIDDEN", "This deck is private.");
  }

  const [cards, membership] = await Promise.all([
    VocabularyCardModel.find({ deckId: deck._id }).sort({ createdAt: -1 }).exec(),
    VocabularyDeckMembershipModel.findOne({ userId, deckId: deck._id }).lean().exec(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      deck: toDeckDto(deck, userId, { saved: Boolean(membership) }),
      cards: cards.map(toCardDto),
    },
  });
});

vocabularyRouter.patch("/decks/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const input = updateDeckSchema.parse(req.body);
  const deck = await VocabularyDeckModel.findOneAndUpdate(
    { _id: id, ownerId: userId },
    { $set: input },
    { new: true, runValidators: true },
  ).exec();

  if (!deck) throw new AppError(404, "DECK_NOT_FOUND", "Deck not found or not owned by you.");
  res.status(200).json({ success: true, data: { deck: toDeckDto(deck, userId) } });
});

vocabularyRouter.delete("/decks/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const deleted = await VocabularyDeckModel.findOneAndDelete({ _id: id, ownerId: userId }).exec();
  if (!deleted) throw new AppError(404, "DECK_NOT_FOUND", "Deck not found or not owned by you.");

  await Promise.all([
    VocabularyCardModel.deleteMany({ deckId: id }).exec(),
    UserVocabularyStateModel.deleteMany({ deckId: id }).exec(),
    VocabularyDeckMembershipModel.deleteMany({ deckId: id }).exec(),
  ]);

  res.status(200).json({ success: true, data: { deletedId: id } });
});

/* -------------------------------------------------------------------------- */
/* 2. Cards CRUD & CSV Import                                                 */
/* -------------------------------------------------------------------------- */
vocabularyRouter.post("/decks/:id/cards", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const deckId = objectIdSchema.parse(req.params.id);
  const input = createCardSchema.parse(req.body);
  const deck = await VocabularyDeckModel.findOne({ _id: deckId, ownerId: userId }).exec();
  if (!deck) throw new AppError(404, "DECK_NOT_FOUND", "Deck not found or not owned by you.");

  const normalized = normalizeWord(input.word);
  const exists = await VocabularyCardModel.findOne({
    deckId: deck._id,
    normalizedWord: normalized,
  }).exec();
  if (exists) {
    throw new AppError(409, "DUPLICATE_CARD", "This word already exists in the deck.");
  }

  const card = await VocabularyCardModel.create({
    deckId: deck._id,
    ...input,
    normalizedWord: normalized,
  });

  deck.cardCount = await VocabularyCardModel.countDocuments({ deckId: deck._id }).exec();
  await deck.save();

  res.status(201).json({ success: true, data: { card: toCardDto(card) } });
});

vocabularyRouter.post("/decks/:id/import-csv", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const deckId = objectIdSchema.parse(req.params.id);
  const { csv } = importCsvSchema.parse(req.body);
  const deck = await VocabularyDeckModel.findOne({ _id: deckId, ownerId: userId }).exec();
  if (!deck) throw new AppError(404, "DECK_NOT_FOUND", "Deck not found or not owned by you.");

  const { cards: parsed, errors } = parseVocabularyCsv(csv);
  if (parsed.length === 0) {
    throw new AppError(400, "INVALID_CSV", errors[0] ?? "No valid rows found in CSV.");
  }

  const existing = await VocabularyCardModel.find({ deckId: deck._id })
    .select({ normalizedWord: 1 })
    .lean()
    .exec();
  const existingSet = new Set(existing.map((e) => e.normalizedWord));

  const toInsert = parsed
    .filter((c) => !existingSet.has(normalizeWord(c.word)))
    .map((c) => ({
      deckId: deck._id,
      ...c,
      normalizedWord: normalizeWord(c.word),
      difficulty: deck.difficulty,
      source: "csv_import" as const,
    }));

  if (toInsert.length > 0) {
    await VocabularyCardModel.insertMany(toInsert);
    deck.cardCount = await VocabularyCardModel.countDocuments({ deckId: deck._id }).exec();
    await deck.save();
  }

  res.status(201).json({
    success: true,
    data: { importedCount: toInsert.length, skippedErrors: errors },
  });
});

vocabularyRouter.patch("/cards/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const input = updateCardSchema.parse(req.body);
  const card = await VocabularyCardModel.findById(id).exec();
  if (!card) throw new AppError(404, "CARD_NOT_FOUND", "Vocabulary card not found.");

  const deck = await VocabularyDeckModel.findOne({ _id: card.deckId, ownerId: userId }).exec();
  if (!deck) throw new AppError(403, "FORBIDDEN", "Only the deck owner can edit this card.");

  Object.assign(card, input);
  if (input.word) {
    card.normalizedWord = normalizeWord(input.word);
  }
  await card.save();

  res.status(200).json({ success: true, data: { card: toCardDto(card) } });
});

vocabularyRouter.delete("/cards/:id", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const card = await VocabularyCardModel.findById(id).exec();
  if (!card) throw new AppError(404, "CARD_NOT_FOUND", "Vocabulary card not found.");

  const deck = await VocabularyDeckModel.findOne({ _id: card.deckId, ownerId: userId }).exec();
  if (!deck) throw new AppError(403, "FORBIDDEN", "Only the deck owner can delete this card.");

  await Promise.all([
    VocabularyCardModel.deleteOne({ _id: card._id }).exec(),
    UserVocabularyStateModel.deleteMany({ cardId: card._id }).exec(),
  ]);

  deck.cardCount = await VocabularyCardModel.countDocuments({ deckId: deck._id }).exec();
  await deck.save();

  res.status(200).json({ success: true, data: { deletedId: id } });
});

/* -------------------------------------------------------------------------- */
/* 3. Sarvam-105B AI Generation & Sentence Feedback                           */
/* -------------------------------------------------------------------------- */
vocabularyRouter.post("/generate", vocabAiLimiter, async (req: AuthenticatedRequest, res) => {
  const input = generateVocabularySchema.parse(req.body);
  const result = await generateVocabularyWithSarvam(input);
  if (!result.ok) {
    throw new AppError(
      result.code === "RATE_LIMITED" ? 429 : 502,
      result.code,
      "Could not generate vocabulary suggestions right now. Please retry.",
    );
  }
  res.status(200).json({ success: true, data: { suggestions: result.suggestions } });
});

vocabularyRouter.post(
  "/sentence-feedback",
  vocabAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const input = sentenceFeedbackSchema.parse(req.body);
    const card = await VocabularyCardModel.findById(input.cardId).exec();
    if (!card) throw new AppError(404, "CARD_NOT_FOUND", "Card not found.");

    const deck = await VocabularyDeckModel.findById(card.deckId).exec();
    if (!deck) throw new AppError(404, "DECK_NOT_FOUND", "Deck not found.");
    if (deck.ownerId.toString() !== userId && deck.visibility !== "public") {
      throw new AppError(403, "FORBIDDEN", "Not authorised to access this private deck.");
    }

    const result = await evaluateSentenceWithSarvam({
      word: card.word,
      meaning: card.meaning,
      sentence: input.sentence,
      language: deck.language,
    });
    if (!result.ok) {
      throw new AppError(
        result.code === "RATE_LIMITED" ? 429 : 502,
        result.code,
        "Could not evaluate your sentence right now.",
      );
    }

    res.status(200).json({ success: true, data: result });
  },
);

vocabularyRouter.post(
  "/cards/:id/pronounce",
  vocabAiLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user?.id;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

    const cardId = objectIdSchema.parse(req.params.id);
    const card = await VocabularyCardModel.findById(cardId).exec();
    if (!card) throw new AppError(404, "CARD_NOT_FOUND", "Card not found.");

    const deck = await VocabularyDeckModel.findById(card.deckId).exec();
    if (!deck || !isCapabilitySupported(deck.language, "tts")) {
      throw new AppError(400, "TTS_UNSUPPORTED", "Pronunciation audio is unavailable for this language.");
    }
    if (deck.ownerId.toString() !== userId && deck.visibility !== "public") {
      throw new AppError(403, "FORBIDDEN", "Not authorised to access this private deck.");
    }

    const text = req.body?.mode === "example" && card.exampleSentence ? card.exampleSentence : card.word;
    const tts = await synthesizeCharacterSpeech(text, { languageCode: deck.language });
    if (!tts.ok) {
      throw new AppError(
        tts.code === "RATE_LIMITED" ? 429 : 502,
        tts.code,
        "Could not synthesize pronunciation audio right now.",
      );
    }

    res.status(200).json({ success: true, data: { audioBase64: tts.audioBase64, format: "wav" } });
  },
);

/* -------------------------------------------------------------------------- */
/* 4. FSRS Study Engine & Reviews                                             */
/* -------------------------------------------------------------------------- */
vocabularyRouter.get("/study/due", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const now = new Date();
  const requestedDeckId = typeof req.query.deckId === "string" && req.query.deckId.trim()
    ? objectIdSchema.parse(req.query.deckId)
    : null;

  const memberships = await VocabularyDeckMembershipModel.find({ userId }).lean().exec();
  const ownedDecks = await VocabularyDeckModel.find({ ownerId: userId }).exec();
  const savedIds = memberships.map((m) => m.deckId);
  const savedDecks =
    savedIds.length > 0
      ? await VocabularyDeckModel.find({ _id: { $in: savedIds }, visibility: "public" }).exec()
      : [];

  let studyDecks = [...ownedDecks, ...savedDecks];
  if (requestedDeckId) {
    studyDecks = studyDecks.filter((d) => d._id.toString() === requestedDeckId);
  }
  const deckMap = new Map(studyDecks.map((d) => [d._id.toString(), d]));
  const deckIds = studyDecks.map((d) => d._id);

  if (deckIds.length === 0) {
    res.status(200).json({ success: true, data: { dueCards: [] } });
    return;
  }

  const [cards, states] = await Promise.all([
    VocabularyCardModel.find({ deckId: { $in: deckIds } }).exec(),
    UserVocabularyStateModel.find({ userId, deckId: { $in: deckIds } }).lean().exec(),
  ]);

  const stateByCard = new Map(states.map((s) => [s.cardId.toString(), s]));
  const meaningsByDeck = new Map<string, string[]>();
  for (const c of cards) {
    const key = c.deckId.toString();
    const list = meaningsByDeck.get(key) ?? [];
    list.push(c.meaning);
    meaningsByDeck.set(key, list);
  }

  const dueItems = [];
  let newAdded = 0;

  for (const card of cards) {
    const deck = deckMap.get(card.deckId.toString());
    if (!deck) continue;

    const existing = stateByCard.get(card._id.toString());
    if (existing && existing.due > now) continue;
    if (!existing && newAdded >= DEFAULT_DAILY_NEW_LIMIT) continue;
    if (dueItems.length >= DEFAULT_DAILY_REVIEW_LIMIT) break;

    if (!existing) newAdded++;

    const init = createInitialFsrsState(now);
    const elapsedDays = existing?.lastReview
      ? Math.max(0, (now.getTime() - existing.lastReview.getTime()) / MS_PER_DAY)
      : 0;
    const stability = existing?.stability ?? init.stability;

    const otherMeanings = (meaningsByDeck.get(card.deckId.toString()) ?? []).filter(
      (m) => m !== card.meaning,
    );
    const distractors = Array.from(new Set(otherMeanings)).slice(0, 3);

    dueItems.push({
      card: toCardDto(card),
      deckTitle: deck.title,
      deckLanguage: deck.language,
      state: {
        due: (existing?.due ?? init.due).toISOString(),
        stability,
        difficulty: existing?.difficulty ?? init.difficulty,
        reps: existing?.reps ?? 0,
        lapses: existing?.lapses ?? 0,
        fsrsState: existing?.state ?? 0,
        lastReview: existing?.lastReview ? existing.lastReview.toISOString() : null,
        retrievability: computeRetrievability(elapsedDays, stability),
      },
      distractors,
    });
  }

  // Overdue / already-started cards first, then new cards.
  dueItems.sort((a, b) => new Date(a.state.due).getTime() - new Date(b.state.due).getTime());

  res.status(200).json({ success: true, data: { dueCards: dueItems.slice(0, 40) } });
});

vocabularyRouter.post("/reviews", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const input = submitReviewSchema.parse(req.body);
  const card = await VocabularyCardModel.findById(input.cardId).exec();
  if (!card) throw new AppError(404, "CARD_NOT_FOUND", "Card not found.");

  const deck = await VocabularyDeckModel.findById(card.deckId).exec();
  if (!deck) throw new AppError(404, "DECK_NOT_FOUND", "Deck not found.");
  if (deck.ownerId.toString() !== userId && deck.visibility !== "public") {
    throw new AppError(403, "FORBIDDEN", "Not authorised to review cards in this private deck.");
  }

  const now = new Date();
  const existing = await UserVocabularyStateModel.findOne({ userId, cardId: card._id }).exec();
  const currentState = existing
    ? {
        due: existing.due,
        lastReview: existing.lastReview,
        stability: existing.stability,
        difficulty: existing.difficulty,
        elapsedDays: existing.elapsedDays,
        scheduledDays: existing.scheduledDays,
        reps: existing.reps,
        lapses: existing.lapses,
        state: existing.state,
        learningSteps: existing.learningSteps,
        schedulerVersion: existing.schedulerVersion,
      }
    : createInitialFsrsState(now);

  const scheduled = scheduleFsrsReview(currentState, input.rating, now);

  await UserVocabularyStateModel.findOneAndUpdate(
    { userId, cardId: card._id },
    { $set: { deckId: deck._id, ...scheduled.nextState } },
    { upsert: true, new: true },
  ).exec();

  await VocabularyReviewLogModel.create({
    userId,
    cardId: card._id,
    deckId: deck._id,
    rating: input.rating,
    reviewedAt: now,
    previousDue: scheduled.previousDue,
    nextDue: scheduled.nextState.due,
    elapsedDays: scheduled.elapsedDays,
    scheduledDays: scheduled.scheduledDays,
    schedulerVersion: scheduled.nextState.schedulerVersion,
  });

  res.status(200).json({
    success: true,
    data: {
      cardId: card._id.toString(),
      nextDue: scheduled.nextState.due.toISOString(),
      scheduledDays: scheduled.scheduledDays,
      stability: scheduled.nextState.stability,
      difficulty: scheduled.nextState.difficulty,
      reps: scheduled.nextState.reps,
      lapses: scheduled.nextState.lapses,
      state: scheduled.nextState.state,
      schedulerVersion: scheduled.nextState.schedulerVersion,
    },
  });
});

/* -------------------------------------------------------------------------- */
/* 5. Community Decks (discover, publish, save, fork, report)                 */
/* -------------------------------------------------------------------------- */
vocabularyRouter.get("/community", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const query = communityDeckQuerySchema.parse(req.query);
  const filter: Record<string, unknown> = { visibility: "public" };
  if (query.language) filter.language = query.language;
  if (query.difficulty) filter.difficulty = query.difficulty;
  if (query.search) {
    filter.$or = [
      { title: { $regex: query.search, $options: "i" } },
      { description: { $regex: query.search, $options: "i" } },
    ];
  }

  const [decks, memberships] = await Promise.all([
    VocabularyDeckModel.find(filter).sort({ updatedAt: -1 }).limit(query.limit).exec(),
    VocabularyDeckMembershipModel.find({ userId }).lean().exec(),
  ]);
  const savedSet = new Set(memberships.map((m) => m.deckId.toString()));

  res.status(200).json({
    success: true,
    data: {
      decks: decks.map((d) => toDeckDto(d, userId, { saved: savedSet.has(d._id.toString()) })),
    },
  });
});

vocabularyRouter.post("/decks/:id/publish", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const deck = await VocabularyDeckModel.findOneAndUpdate(
    { _id: id, ownerId: userId },
    { $set: { visibility: "public" } },
    { new: true },
  ).exec();
  if (!deck) throw new AppError(404, "DECK_NOT_FOUND", "Deck not found or not owned by you.");

  res.status(200).json({ success: true, data: { deck: toDeckDto(deck, userId) } });
});

vocabularyRouter.post("/decks/:id/save", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const deck = await VocabularyDeckModel.findById(id).exec();
  if (!deck || deck.visibility !== "public") {
    throw new AppError(404, "DECK_NOT_FOUND", "Public community deck not found.");
  }

  await VocabularyDeckMembershipModel.findOneAndUpdate(
    { userId, deckId: deck._id },
    { $setOnInsert: { status: "saved", sourceDeckId: deck.sourceDeckId } },
    { upsert: true },
  ).exec();

  res.status(200).json({ success: true, data: { savedDeckId: id } });
});

vocabularyRouter.post("/decks/:id/fork", async (req: AuthenticatedRequest, res) => {
  const user = req.user;
  if (!user) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const id = objectIdSchema.parse(req.params.id);
  const sourceDeck = await VocabularyDeckModel.findById(id).exec();
  if (!sourceDeck || (sourceDeck.visibility !== "public" && sourceDeck.ownerId.toString() !== user.id)) {
    throw new AppError(404, "DECK_NOT_FOUND", "Community deck not found.");
  }

  const sourceCards = await VocabularyCardModel.find({ deckId: sourceDeck._id }).lean().exec();
  const forked = await VocabularyDeckModel.create({
    ownerId: user.id,
    ownerDisplayName: user.fullName || "Learner",
    title: `${sourceDeck.title} (Copy)`.slice(0, 100),
    description: sourceDeck.description,
    language: sourceDeck.language,
    explanationLanguage: sourceDeck.explanationLanguage,
    difficulty: sourceDeck.difficulty,
    tags: sourceDeck.tags,
    visibility: "private",
    sourceDeckId: sourceDeck._id,
    sourceAttribution: sourceDeck.ownerDisplayName,
    cardCount: sourceCards.length,
  });

  if (sourceCards.length > 0) {
    await VocabularyCardModel.insertMany(
      sourceCards.map((c) => ({
        deckId: forked._id,
        word: c.word,
        normalizedWord: c.normalizedWord,
        nativeScript: c.nativeScript,
        meaning: c.meaning,
        partOfSpeech: c.partOfSpeech,
        pronunciation: c.pronunciation,
        exampleSentence: c.exampleSentence,
        exampleTranslation: c.exampleTranslation,
        usageNote: c.usageNote,
        synonyms: c.synonyms,
        difficulty: c.difficulty,
        tags: c.tags,
        source: c.source,
      })),
    );
  }

  // Personal FSRS state is NEVER copied from the original creator.
  res.status(201).json({ success: true, data: { deck: toDeckDto(forked, user.id) } });
});

vocabularyRouter.post("/decks/:id/report", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const deckId = objectIdSchema.parse(req.params.id);
  const input = reportDeckSchema.parse(req.body);
  const deck = await VocabularyDeckModel.findById(deckId).exec();
  if (!deck || deck.visibility !== "public") {
    throw new AppError(404, "DECK_NOT_FOUND", "Public community deck not found.");
  }
  const report = await VocabularyDeckReportModel.create({
    reporterId: userId,
    deckId,
    reason: input.reason,
    details: input.details,
  });

  res.status(201).json({ success: true, data: { reportId: report._id.toString() } });
});

/* -------------------------------------------------------------------------- */
/* 6. Real Progress & Review History                                          */
/* -------------------------------------------------------------------------- */
vocabularyRouter.get("/progress", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const tzOffset = Number.isFinite(Number(req.query.tzOffsetMinutes))
    ? Number(req.query.tzOffsetMinutes)
    : 330;
  const now = new Date();
  const todayStart = startOfUserDayUtc(now, tzOffset);

  const [states, logs, ownedDecks, memberships] = await Promise.all([
    UserVocabularyStateModel.find({ userId }).lean().exec(),
    VocabularyReviewLogModel.find({ userId }).sort({ reviewedAt: -1 }).limit(200).exec(),
    VocabularyDeckModel.find({ ownerId: userId }).select({ _id: 1, cardCount: 1, title: 1 }).lean().exec(),
    VocabularyDeckMembershipModel.find({ userId }).select({ deckId: 1 }).lean().exec(),
  ]);

  const savedDecks =
    memberships.length > 0
      ? await VocabularyDeckModel.find({
          _id: { $in: memberships.map((m) => m.deckId) },
          visibility: "public",
        })
          .select({ _id: 1, cardCount: 1, title: 1 })
          .lean()
          .exec()
      : [];

  const totalAccessibleCards = [...ownedDecks, ...savedDecks].reduce(
    (sum, d) => sum + (d.cardCount ?? 0),
    0,
  );
  const wordsLearned = states.filter((s) => s.state === 2).length;
  const cardsDueToday = states.filter((s) => s.due <= now).length;
  const overdueCount = states.filter((s) => s.due < todayStart).length;
  const newCardsAvailable = Math.max(0, totalAccessibleCards - states.length);

  const cardsReviewedToday = logs.filter((l) => l.reviewedAt >= todayStart).length;
  const totalReviews = logs.length;
  const rememberedCount = logs.filter((l) => l.rating >= 3).length;
  const reviewAccuracyPercent =
    totalReviews > 0 ? Math.round((rememberedCount / totalReviews) * 100) : null;

  // Compute real consecutive study-day streak
  const dayKeys = new Set(
    logs.map((l) => startOfUserDayUtc(l.reviewedAt, tzOffset).toISOString().slice(0, 10)),
  );
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const checkDate = new Date(todayStart.getTime() - i * MS_PER_DAY)
      .toISOString()
      .slice(0, 10);
    if (dayKeys.has(checkDate)) {
      streak++;
    } else if (i === 0) {
      continue; // Today hasn't been studied yet; check yesterday.
    } else {
      break;
    }
  }

  const recentLogs = logs.slice(0, 10);
  const cardIds = recentLogs.map((l) => l.cardId);
  const cards =
    cardIds.length > 0
      ? await VocabularyCardModel.find({ _id: { $in: cardIds } }).select({ _id: 1, word: 1 }).lean().exec()
      : [];
  const cardNameMap = new Map(cards.map((c) => [c._id.toString(), c.word]));
  const deckTitleMap = new Map([...ownedDecks, ...savedDecks].map((d) => [d._id.toString(), d.title]));

  res.status(200).json({
    success: true,
    data: {
      wordsLearned,
      cardsDueToday: cardsDueToday + Math.min(newCardsAvailable, DEFAULT_DAILY_NEW_LIMIT),
      overdueCount,
      cardsReviewedToday,
      newCardsAvailable,
      totalReviews,
      reviewAccuracyPercent,
      currentStreakDays: streak,
      recentActivity: recentLogs.map((l) => ({
        id: l._id.toString(),
        cardWord: cardNameMap.get(l.cardId.toString()) ?? "Word",
        deckTitle: deckTitleMap.get(l.deckId.toString()) ?? "Deck",
        rating: l.rating,
        reviewedAt: l.reviewedAt.toISOString(),
        nextDue: l.nextDue.toISOString(),
      })),
    },
  });
});

vocabularyRouter.get("/review-history", async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.id;
  if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication required.");

  const logs = await VocabularyReviewLogModel.find({ userId })
    .sort({ reviewedAt: -1 })
    .limit(100)
    .lean()
    .exec();

  res.status(200).json({
    success: true,
    data: {
      history: logs.map((l) => ({
        id: l._id.toString(),
        cardId: l.cardId.toString(),
        deckId: l.deckId.toString(),
        rating: l.rating,
        reviewedAt: l.reviewedAt.toISOString(),
        nextDue: l.nextDue.toISOString(),
        elapsedDays: l.elapsedDays,
        scheduledDays: l.scheduledDays,
        schedulerVersion: l.schedulerVersion,
      })),
    },
  });
});

