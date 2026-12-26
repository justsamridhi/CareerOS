import { describe, expect, it } from "vitest";
import {
  generateOpaqueParticipantIdentity,
  generateOpaqueRoomName,
} from "../src/modules/speakflow/community/livekit.service.js";
import {
  rankLanguagePartners,
  type MatchableProfile,
} from "../src/modules/speakflow/community/matching.service.js";
import { signN8nPayload } from "../src/modules/speakflow/community/n8n.service.js";

function makeProfile(overrides: Partial<MatchableProfile>): MatchableProfile {
  return {
    profileId: "p-default",
    userId: "u-default",
    languagesSpoken: ["en-IN"],
    languagesLearning: ["hi-IN"],
    proficiencyByLanguage: { "en-IN": "native", "hi-IN": "beginner" },
    interests: ["technology"],
    learningGoals: ["fluency"],
    availability: [{ day: "mon", startHour: 18, endHour: 20 }],
    timezone: "Asia/Kolkata",
    preferredFormats: ["text", "voice_note"],
    isDiscoverable: true,
    lastMatchedAt: null,
    ...overrides,
  };
}

describe("SpeakFlow Community matching engine", () => {
  it("ranks reciprocal matches ahead of one-way matches and explains reasons", () => {
    const me = makeProfile({ userId: "u-me", profileId: "p-me" });
    const reciprocal = makeProfile({
      userId: "u-rec",
      profileId: "p-rec",
      languagesSpoken: ["hi-IN"],
      languagesLearning: ["en-IN"],
      proficiencyByLanguage: { "hi-IN": "native", "en-IN": "beginner" },
      interests: ["technology", "travel"],
    });
    const oneWay = makeProfile({
      userId: "u-one",
      profileId: "p-one",
      languagesSpoken: ["hi-IN"],
      languagesLearning: ["ta-IN"],
      proficiencyByLanguage: { "hi-IN": "advanced", "ta-IN": "beginner" },
    });

    const results = rankLanguagePartners({
      me,
      candidates: [oneWay, reciprocal],
      blockedUserIds: new Set(),
    });

    expect(results).toHaveLength(2);
    expect(results[0]?.matchType).toBe("reciprocal");
    expect(results[0]?.candidate.userId).toBe("u-rec");
    expect(results[0]?.reasons).toContain("Both want to practise each other's languages");
    expect(results[1]?.matchType).toBe("one_way");
  });

  it("excludes blocked users, self, undiscoverable profiles, and same-language-only learners", () => {
    const me = makeProfile({ userId: "u-me" });
    const blocked = makeProfile({
      userId: "u-blocked",
      languagesSpoken: ["hi-IN"],
      languagesLearning: ["en-IN"],
    });
    const hidden = makeProfile({
      userId: "u-hidden",
      isDiscoverable: false,
      languagesSpoken: ["hi-IN"],
      languagesLearning: ["en-IN"],
    });
    const nonComplementary = makeProfile({
      userId: "u-same",
      languagesSpoken: ["en-IN"],
      languagesLearning: ["hi-IN"],
    });

    const results = rankLanguagePartners({
      me,
      candidates: [me, blocked, hidden, nonComplementary],
      blockedUserIds: new Set(["u-blocked"]),
    });

    expect(results).toHaveLength(0);
  });
});

describe("LiveKit & n8n helpers", () => {
  it("generates opaque room names and deterministic opaque participant identities", () => {
    const roomName = generateOpaqueRoomName();
    expect(roomName).toMatch(/^sf_room_[a-f0-9]{24}$/);

    const idA = generateOpaqueParticipantIdentity("507f1f77bcf86cd799439011", "room-1");
    const idB = generateOpaqueParticipantIdentity("507f1f77bcf86cd799439011", "room-1");
    expect(idA).toBe(idB);
    expect(idA).not.toContain("507f1f77bcf86cd799439011");
  });

  it("produces stable HMAC-SHA256 signatures for n8n webhook payloads", () => {
    const sig1 = signN8nPayload('{"eventId":"1"}', "test-secret-value-1234");
    const sig2 = signN8nPayload('{"eventId":"1"}', "test-secret-value-1234");
    const sig3 = signN8nPayload('{"eventId":"2"}', "test-secret-value-1234");
    expect(sig1).toBe(sig2);
    expect(sig1).not.toBe(sig3);
    expect(sig1).toMatch(/^[a-f0-9]{64}$/);
  });
});

