import mongoose, { Schema, type HydratedDocument, type Model, type Types } from "mongoose";
import {
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguageCode,
} from "../language/language.registry.js";
import type {
  AvailabilitySlot,
  ConnectionStatus,
  FeedbackPreference,
  PracticeFormat,
  ProficiencyLevel,
  RoomStatus,
  RoomType,
} from "./community.types.js";

/* -------------------------------------------------------------------------- */
/* A. Language Exchange Profiles                                              */
/* -------------------------------------------------------------------------- */
export interface ILanguageExchangeProfile {
  userId: Types.ObjectId;
  displayName: string;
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
  lastMatchedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const availabilitySlotSchema = new Schema<AvailabilitySlot>(
  {
    day: { type: String, enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], required: true },
    startHour: { type: Number, min: 0, max: 23, required: true },
    endHour: { type: Number, min: 1, max: 24, required: true },
  },
  { _id: false },
);

const languageExchangeProfileSchema = new Schema<ILanguageExchangeProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    displayName: { type: String, required: true, trim: true, maxlength: 60 },
    languagesSpoken: {
      type: [{ type: String, enum: SUPPORTED_LANGUAGE_CODES }],
      default: [],
    },
    languagesLearning: {
      type: [{ type: String, enum: SUPPORTED_LANGUAGE_CODES }],
      default: [],
    },
    proficiencyByLanguage: { type: Schema.Types.Mixed, default: {} },
    interests: { type: [String], default: [] },
    learningGoals: { type: [String], default: [] },
    availability: { type: [availabilitySlotSchema], default: [] },
    timezone: { type: String, default: "Asia/Kolkata", trim: true, maxlength: 60 },
    preferredFormats: {
      type: [{ type: String, enum: ["text", "voice_note", "live_audio"] }],
      default: ["text", "voice_note"],
    },
    feedbackPreferences: {
      type: [
        {
          type: String,
          enum: [
            "suggest_expressions",
            "correct_grammar",
            "explain_words",
            "no_interruption",
          ],
        },
      ],
      default: ["suggest_expressions"],
    },
    bio: { type: String, default: "", trim: true, maxlength: 300 },
    isDiscoverable: { type: Boolean, default: true },
    notificationsOptIn: { type: Boolean, default: false },
    lastMatchedAt: { type: Date, default: null },
  },
  { collection: "language_exchange_profiles", timestamps: true },
);

languageExchangeProfileSchema.index({ isDiscoverable: 1, languagesSpoken: 1 });
languageExchangeProfileSchema.index({ isDiscoverable: 1, languagesLearning: 1 });

export type LanguageExchangeProfileDoc = HydratedDocument<ILanguageExchangeProfile>;
export const LanguageExchangeProfileModel: Model<ILanguageExchangeProfile> = mongoose.models
  .LanguageExchangeProfile
  ? mongoose.model<ILanguageExchangeProfile>("LanguageExchangeProfile")
  : mongoose.model<ILanguageExchangeProfile>(
      "LanguageExchangeProfile",
      languageExchangeProfileSchema,
    );

/* -------------------------------------------------------------------------- */
/* B. Partner Connections                                                     */
/* -------------------------------------------------------------------------- */
export interface IPartnerConnection {
  requesterId: Types.ObjectId;
  recipientId: Types.ObjectId;
  pairKey: string;
  status: ConnectionStatus;
  compatibilityReasons: string[];
  createdAt: Date;
  updatedAt: Date;
}

const partnerConnectionSchema = new Schema<IPartnerConnection>(
  {
    requesterId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    pairKey: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected", "cancelled", "removed"],
      default: "pending",
      required: true,
    },
    compatibilityReasons: { type: [String], default: [] },
  },
  { collection: "partner_connections", timestamps: true },
);

partnerConnectionSchema.index({ recipientId: 1, status: 1 });
partnerConnectionSchema.index({ requesterId: 1, status: 1 });

export type PartnerConnectionDoc = HydratedDocument<IPartnerConnection>;
export const PartnerConnectionModel: Model<IPartnerConnection> = mongoose.models
  .PartnerConnection
  ? mongoose.model<IPartnerConnection>("PartnerConnection")
  : mongoose.model<IPartnerConnection>("PartnerConnection", partnerConnectionSchema);

/* -------------------------------------------------------------------------- */
/* C. Community Conversations                                                 */
/* -------------------------------------------------------------------------- */
export interface ICommunityConversation {
  participantIds: Types.ObjectId[];
  connectionId: Types.ObjectId;
  lastMessageAt: Date | null;
  lastMessagePreview: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const communityConversationSchema = new Schema<ICommunityConversation>(
  {
    participantIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      required: true,
      validate: [(v: Types.ObjectId[]) => v.length === 2, "Conversation requires exactly two participants."],
    },
    connectionId: {
      type: Schema.Types.ObjectId,
      ref: "PartnerConnection",
      required: true,
      unique: true,
    },
    lastMessageAt: { type: Date, default: null },
    lastMessagePreview: { type: String, default: null, maxlength: 140 },
  },
  { collection: "community_conversations", timestamps: true },
);

communityConversationSchema.index({ participantIds: 1, lastMessageAt: -1 });

export type CommunityConversationDoc = HydratedDocument<ICommunityConversation>;
export const CommunityConversationModel: Model<ICommunityConversation> = mongoose.models
  .CommunityConversation
  ? mongoose.model<ICommunityConversation>("CommunityConversation")
  : mongoose.model<ICommunityConversation>("CommunityConversation", communityConversationSchema);

/* -------------------------------------------------------------------------- */
/* D. Community Messages & Voice Note Metadata                                */
/* -------------------------------------------------------------------------- */
export interface ICommunityMessage {
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  messageType: "text" | "voice_note";
  text: string;
  voiceNoteReference: string | null;
  durationSeconds: number | null;
  transcript: string | null;
  status: "sent" | "delivered" | "read";
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const communityMessageSchema = new Schema<ICommunityMessage>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "CommunityConversation",
      required: true,
      index: true,
    },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    messageType: { type: String, enum: ["text", "voice_note"], required: true },
    text: { type: String, default: "", maxlength: 2000 },
    voiceNoteReference: { type: String, default: null, maxlength: 120 },
    durationSeconds: { type: Number, default: null, min: 0, max: 120 },
    transcript: { type: String, default: null, maxlength: 4000 },
    status: { type: String, enum: ["sent", "delivered", "read"], default: "sent" },
    deletedAt: { type: Date, default: null },
  },
  { collection: "community_messages", timestamps: true },
);

communityMessageSchema.index({ conversationId: 1, createdAt: -1 });

export type CommunityMessageDoc = HydratedDocument<ICommunityMessage>;
export const CommunityMessageModel: Model<ICommunityMessage> = mongoose.models.CommunityMessage
  ? mongoose.model<ICommunityMessage>("CommunityMessage")
  : mongoose.model<ICommunityMessage>("CommunityMessage", communityMessageSchema);

/**
 * Ephemeral GridFS-style voice note blobs with automatic TTL expiry (7 days).
 * Keeps large audio binary payloads strictly out of community_messages documents.
 */
export interface IVoiceNoteBlob {
  noteRef: string;
  conversationId: Types.ObjectId;
  senderId: Types.ObjectId;
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  data: Buffer;
  expiresAt: Date;
  createdAt: Date;
}

const voiceNoteBlobSchema = new Schema<IVoiceNoteBlob>(
  {
    noteRef: { type: String, required: true, unique: true },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "CommunityConversation",
      required: true,
      index: true,
    },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    mimeType: { type: String, required: true, maxlength: 80 },
    sizeBytes: { type: Number, required: true, max: 2 * 1024 * 1024 },
    durationSeconds: { type: Number, required: true, min: 0.5, max: 60 },
    data: { type: Buffer, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "community_voice_notes", timestamps: { createdAt: true, updatedAt: false } },
);

voiceNoteBlobSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const VoiceNoteBlobModel: Model<IVoiceNoteBlob> = mongoose.models.VoiceNoteBlob
  ? mongoose.model<IVoiceNoteBlob>("VoiceNoteBlob")
  : mongoose.model<IVoiceNoteBlob>("VoiceNoteBlob", voiceNoteBlobSchema);

/* -------------------------------------------------------------------------- */
/* E. Community Audio Rooms                                                   */
/* -------------------------------------------------------------------------- */
export interface ICommunityRoom {
  hostId: Types.ObjectId;
  title: string;
  topic: string;
  description: string;
  language: SupportedLanguageCode;
  roomType: RoomType;
  livekitRoomName: string;
  participantLimit: number;
  activeParticipantIds: Types.ObjectId[];
  mutedParticipantIds: Types.ObjectId[];
  status: RoomStatus;
  scheduledAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const communityRoomSchema = new Schema<ICommunityRoom>(
  {
    hostId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    topic: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, default: "", trim: true, maxlength: 500 },
    language: { type: String, enum: SUPPORTED_LANGUAGE_CODES, required: true },
    roomType: { type: String, enum: ["public", "private", "scheduled"], required: true },
    livekitRoomName: { type: String, required: true, unique: true },
    participantLimit: { type: Number, default: 8, min: 2, max: 24 },
    activeParticipantIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
    mutedParticipantIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
    status: { type: String, enum: ["open", "scheduled", "closed"], default: "open" },
    scheduledAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { collection: "community_rooms", timestamps: true },
);

communityRoomSchema.index({ status: 1, roomType: 1, language: 1 });
communityRoomSchema.index({ expiresAt: 1 });

export type CommunityRoomDoc = HydratedDocument<ICommunityRoom>;
export const CommunityRoomModel: Model<ICommunityRoom> = mongoose.models.CommunityRoom
  ? mongoose.model<ICommunityRoom>("CommunityRoom")
  : mongoose.model<ICommunityRoom>("CommunityRoom", communityRoomSchema);

/* -------------------------------------------------------------------------- */
/* F. Room Invitations (hashed codes, TTL cleanup)                            */
/* -------------------------------------------------------------------------- */
export interface IRoomInvitation {
  roomId: Types.ObjectId;
  createdBy: Types.ObjectId;
  invitationCodeHash: string;
  expiresAt: Date;
  maxUses: number;
  usedCount: number;
  revokedAt: Date | null;
  createdAt: Date;
}

const roomInvitationSchema = new Schema<IRoomInvitation>(
  {
    roomId: { type: Schema.Types.ObjectId, ref: "CommunityRoom", required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    invitationCodeHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    maxUses: { type: Number, default: 10, min: 1, max: 100 },
    usedCount: { type: Number, default: 0, min: 0 },
    revokedAt: { type: Date, default: null },
  },
  { collection: "room_invitations", timestamps: { createdAt: true, updatedAt: false } },
);

roomInvitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RoomInvitationModel: Model<IRoomInvitation> = mongoose.models.RoomInvitation
  ? mongoose.model<IRoomInvitation>("RoomInvitation")
  : mongoose.model<IRoomInvitation>("RoomInvitation", roomInvitationSchema);

/* -------------------------------------------------------------------------- */
/* G. Safety: Blocks & Reports                                                */
/* -------------------------------------------------------------------------- */
export interface ICommunityBlock {
  blockerId: Types.ObjectId;
  blockedId: Types.ObjectId;
  createdAt: Date;
}

const communityBlockSchema = new Schema<ICommunityBlock>(
  {
    blockerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    blockedId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { collection: "community_blocks", timestamps: { createdAt: true, updatedAt: false } },
);

communityBlockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });
communityBlockSchema.index({ blockedId: 1 });

export const CommunityBlockModel: Model<ICommunityBlock> = mongoose.models.CommunityBlock
  ? mongoose.model<ICommunityBlock>("CommunityBlock")
  : mongoose.model<ICommunityBlock>("CommunityBlock", communityBlockSchema);

export interface ICommunityReport {
  reporterId: Types.ObjectId;
  targetType: "user" | "message" | "room";
  targetId: Types.ObjectId;
  reason: string;
  details: string;
  status: "open" | "reviewed" | "resolved";
  createdAt: Date;
}

const communityReportSchema = new Schema<ICommunityReport>(
  {
    reporterId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    targetType: { type: String, enum: ["user", "message", "room"], required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    reason: { type: String, required: true, trim: true, maxlength: 100 },
    details: { type: String, default: "", trim: true, maxlength: 1000 },
    status: { type: String, enum: ["open", "reviewed", "resolved"], default: "open" },
  },
  { collection: "community_reports", timestamps: { createdAt: true, updatedAt: false } },
);

communityReportSchema.index({ status: 1, createdAt: -1 });

export const CommunityReportModel: Model<ICommunityReport> = mongoose.models.CommunityReport
  ? mongoose.model<ICommunityReport>("CommunityReport")
  : mongoose.model<ICommunityReport>("CommunityReport", communityReportSchema);

