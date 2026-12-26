import { create } from "zustand";
import { authApi, type AuthUser } from "../services/authApi";
import { EMPTY_PROFILE_DRAFT, type ProfileDraft } from "../utils/onboardingParser";

export interface ActivityEntry {
  id: string;
  label: string;
  detail: string;
  timestamp: string;
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "error";

export interface CareerState {
  user: AuthUser | null;
  authStatus: AuthStatus;
  authError: string | null;
  sessionEmail: string | null;
  profile: ProfileDraft;
  profileSaved: boolean;
  onboardingSkipped: boolean;
  enrolledRoleIds: string[];
  activity: ActivityEntry[];
  setSessionEmail: (email: string | null) => void;
  setAuthenticatedUser: (user: AuthUser) => void;
  checkSession: () => Promise<void>;
  saveProfile: (profile: ProfileDraft) => void;
  skipOnboarding: () => void;
  toggleEnrollment: (roleId: string, roleTitle: string) => void;
  addActivity: (label: string, detail: string) => void;
  resetSession: () => void;
}

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export const useCareerStore = create<CareerState>((set) => ({
  user: null,
  authStatus: "loading",
  authError: null,
  sessionEmail: null,
  profile: { ...EMPTY_PROFILE_DRAFT },
  profileSaved: false,
  onboardingSkipped: false,
  enrolledRoleIds: [],
  activity: [],

  setSessionEmail: (email) => set({ sessionEmail: email }),

  setAuthenticatedUser: (user) =>
    set((state) => ({
      user,
      authStatus: "authenticated",
      authError: null,
      sessionEmail: user.email,
      profile: {
        ...state.profile,
        fullName: state.profile.fullName || user.fullName,
      },
    })),

  checkSession: async () => {
    set({ authStatus: "loading", authError: null });
    const result = await authApi.me();
    if (result.ok) {
      const user = result.data.user;
      set((state) => ({
        user,
        authStatus: "authenticated",
        authError: null,
        sessionEmail: user.email,
        profile: {
          ...state.profile,
          fullName: state.profile.fullName || user.fullName,
        },
      }));
    } else if (result.status === 401) {
      set({
        user: null,
        authStatus: "unauthenticated",
        authError: null,
        sessionEmail: null,
      });
    } else {
      set({
        authStatus: "error",
        authError: result.message,
      });
    }
  },

  saveProfile: (profile) =>
    set((state) => ({
      profile,
      profileSaved: true,
      onboardingSkipped: false,
      activity: [
        {
          id: `profile-${Date.now()}`,
          label: "Profile updated",
          detail: profile.fullName
            ? `Saved preferences for ${profile.fullName}`
            : "Saved personalisation preferences",
          timestamp: nowLabel(),
        },
        ...state.activity.slice(0, 9),
      ],
    })),

  skipOnboarding: () => set({ onboardingSkipped: true }),

  toggleEnrollment: (roleId, roleTitle) =>
    set((state) => {
      const exists = state.enrolledRoleIds.includes(roleId);
      const enrolledRoleIds = exists
        ? state.enrolledRoleIds.filter((id) => id !== roleId)
        : [...state.enrolledRoleIds, roleId];

      return {
        enrolledRoleIds,
        activity: [
          {
            id: `role-${Date.now()}`,
            label: exists ? "Unenrolled from role" : "Enrolled in role",
            detail: roleTitle,
            timestamp: nowLabel(),
          },
          ...state.activity.slice(0, 9),
        ],
      };
    }),

  addActivity: (label, detail) =>
    set((state) => ({
      activity: [
        {
          id: `act-${Date.now()}`,
          label,
          detail,
          timestamp: nowLabel(),
        },
        ...state.activity.slice(0, 9),
      ],
    })),

  resetSession: () =>
    set({
      user: null,
      authStatus: "unauthenticated",
      authError: null,
      sessionEmail: null,
      profile: { ...EMPTY_PROFILE_DRAFT },
      profileSaved: false,
      onboardingSkipped: false,
      enrolledRoleIds: [],
      activity: [],
    }),
}));
