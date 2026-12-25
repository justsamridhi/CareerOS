/**
 * Shared CareerOS API contracts (pure TypeScript — zero runtime dependencies).
 * Both frontend/ and backend/ must keep their runtime Zod validators aligned with these types.
 */

export const API_PREFIX = "/api/v1" as const;

export const API_ROUTES = {
  health: `${API_PREFIX}/health`,
  auth: {
    signup: `${API_PREFIX}/auth/signup`,
    login: `${API_PREFIX}/auth/login`,
    logout: `${API_PREFIX}/auth/logout`,
    me: `${API_PREFIX}/auth/me`,
    verifyEmail: `${API_PREFIX}/auth/verify-email`,
    forgotPassword: `${API_PREFIX}/auth/forgot-password`,
    resetPassword: `${API_PREFIX}/auth/reset-password`,
  },
  profile: `${API_PREFIX}/profile`,
  roles: `${API_PREFIX}/roles`,
  enrollments: `${API_PREFIX}/enrollments`,
  simulator: `${API_PREFIX}/simulator`,
  speakflow: `${API_PREFIX}/speakflow`,
  repolens: `${API_PREFIX}/repolens`,
  applications: `${API_PREFIX}/applications`,
  progress: `${API_PREFIX}/progress`,
} as const;

export type UserRole = "student" | "admin";

export type ApplicationStage =
  | "interested"
  | "applied"
  | "assessment"
  | "interview"
  | "selected"
  | "rejected";

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface HealthStatus {
  status: "ok" | "degraded";
  service: "careeros-backend";
  timestamp: string;
  database: "connected" | "connecting" | "disconnected";
}

