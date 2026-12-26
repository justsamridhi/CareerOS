import { createHmac, randomBytes } from "node:crypto";
import { env } from "../../../config/env.js";

export interface LiveKitTokenGrant {
  room: string;
  identity: string;
  displayName: string;
  isHost: boolean;
  canPublish: boolean;
  ttlSeconds?: number;
}

export interface LiveKitJoinPayload {
  configured: boolean;
  livekitUrl: string | null;
  roomName: string;
  participantIdentity: string;
  token: string | null;
  expiresAt: string;
  audioOnly: true;
  recordingEnabled: false;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

/**
 * Generates an opaque LiveKit room name that contains no personal data.
 */
export function generateOpaqueRoomName(): string {
  return `sf_room_${randomBytes(12).toString("hex")}`;
}

/**
 * Generates an opaque participant identity for a user in a specific room.
 * Never embeds email addresses, phone numbers, or raw MongoDB user IDs.
 */
export function generateOpaqueParticipantIdentity(userId: string, roomId: string): string {
  const digest = createHmac("sha256", env.LIVEKIT_API_SECRET ?? env.JWT_SECRET ?? "careeros-ephemeral")
    .update(`${roomId}:${userId}`)
    .digest("hex")
    .slice(0, 20);
  return `p_${digest}`;
}

export function isLiveKitConfigured(): boolean {
  return Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
}

/**
 * Signs a short-lived HS256 JWT conforming to LiveKit's Access Token specification.
 * Compatible with official LiveKit servers & client SDKs without exposing LIVEKIT_API_SECRET.
 */
export function createLiveKitParticipantToken(grant: LiveKitTokenGrant): LiveKitJoinPayload {
  const ttlSeconds = Math.min(Math.max(grant.ttlSeconds ?? 3600, 300), 7200);
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + ttlSeconds;

  if (!isLiveKitConfigured()) {
    return {
      configured: false,
      livekitUrl: null,
      roomName: grant.room,
      participantIdentity: grant.identity,
      token: null,
      expiresAt: new Date(expSec * 1000).toISOString(),
      audioOnly: true,
      recordingEnabled: false,
    };
  }

  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    iss: env.LIVEKIT_API_KEY,
    sub: grant.identity,
    name: grant.displayName.slice(0, 60),
    nbf: nowSec - 10,
    exp: expSec,
    video: {
      roomJoin: true,
      room: grant.room,
      canPublish: grant.canPublish,
      canPublishData: true,
      canSubscribe: true,
      roomAdmin: grant.isHost,
    },
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = createHmac("sha256", env.LIVEKIT_API_SECRET!)
    .update(signingInput)
    .digest();

  return {
    configured: true,
    livekitUrl: env.LIVEKIT_URL ?? null,
    roomName: grant.room,
    participantIdentity: grant.identity,
    token: `${signingInput}.${base64UrlEncode(signature)}`,
    expiresAt: new Date(expSec * 1000).toISOString(),
    audioOnly: true,
    recordingEnabled: false,
  };
}

