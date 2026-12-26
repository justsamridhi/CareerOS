import type { SupportedLanguageCode } from "../language/language.registry.js";

export type ProficiencyLevel = "beginner" | "elementary" | "intermediate" | "upper_intermediate" | "advanced" | "native";
export type PracticeFormat = "text" | "voice_note" | "live_audio";
export type FeedbackPreference =
  | "suggest_expressions"
  | "correct_grammar"
  | "explain_words"
  | "no_interruption";

export type DayOfWeek = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface AvailabilitySlot {
  day: DayOfWeek;
  startHour: number; // 0..23
  endHour: number; // 1..24
}

export interface CommunityProfileDto {
  id: string;
  displayName: string;
  avatarInitials: string;
  languagesSpoken: SupportedLanguageCode[];
  languagesLearning: SupportedLanguageCode[];
  proficiencyByLanguage: Record<string, ProficiencyLevel>;
  interests: string[];
  learningGoals: string[];
  availability: AvailabilitySlot[];
  timezone: string;
  preferredFormats: PracticeFormat[];
  feedbackPreferences: FeedbackPreference[];
  bio: string;
  isDiscoverable: boolean;
  notificationsOptIn: boolean;
  updatedAt: string;
}

export interface PartnerMatchDto {
  profile: Omit<CommunityProfileDto, "notificationsOptIn" | "isDiscoverable">;
  matchType: "reciprocal" | "one_way";
  compatibilityScore: number;
  reasons: string[];
  sharedInterests: string[];
  connectionStatus: "none" | "pending_outgoing" | "pending_incoming" | "accepted";
  connectionId: string | null;
}

export type ConnectionStatus = "pending" | "accepted" | "rejected" | "cancelled" | "removed";

export interface ConnectionDto {
  id: string;
  direction: "incoming" | "outgoing";
  status: ConnectionStatus;
  compatibilityReasons: string[];
  partner: {
    profileId: string;
    displayName: string;
    avatarInitials: string;
    languagesSpoken: SupportedLanguageCode[];
    languagesLearning: SupportedLanguageCode[];
    interests: string[];
    preferredFormats: PracticeFormat[];
    feedbackPreferences: FeedbackPreference[];
    bio: string;
  };
  conversationId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDto {
  id: string;
  connectionId: string;
  partner: {
    profileId: string;
    displayName: string;
    avatarInitials: string;
    languagesSpoken: SupportedLanguageCode[];
    languagesLearning: SupportedLanguageCode[];
    feedbackPreferences: FeedbackPreference[];
  };
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  createdAt: string;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  isMine: boolean;
  senderDisplayName: string;
  messageType: "text" | "voice_note";
  text: string;
  voiceNoteReference: string | null;
  durationSeconds: number | null;
  transcript: string | null;
  status: "sent" | "delivered" | "read";
  deleted: boolean;
  createdAt: string;
}

export type RoomType = "public" | "private" | "scheduled";
export type RoomStatus = "open" | "scheduled" | "closed";

export interface RoomDto {
  id: string;
  title: string;
  topic: string;
  description: string;
  language: SupportedLanguageCode;
  roomType: RoomType;
  participantLimit: number;
  participantCount: number;
  status: RoomStatus;
  isHost: boolean;
  hostDisplayName: string;
  scheduledAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface MatchWeights {
  reciprocalLanguage: number;
  proficiency: number;
  availability: number;
  sharedInterests: number;
  timezone: number;
  learningGoals: number;
  fairnessWaitTime: number;
}

export const DEFAULT_MATCH_WEIGHTS: MatchWeights = {
  reciprocalLanguage: 0.35,
  proficiency: 0.2,
  availability: 0.2,
  sharedInterests: 0.1,
  timezone: 0.05,
  learningGoals: 0.05,
  fairnessWaitTime: 0.05,
};

