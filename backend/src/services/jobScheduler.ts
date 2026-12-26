import { JOB_REFRESH_INTERVAL_MS } from "../config/jobBoards.js";
import { env } from "../config/env.js";
import { refreshConfiguredJobBoards } from "./jobSyncService.js";

let timerHandle: ReturnType<typeof setInterval> | null = null;
let cycleRunning = false;

/**
 * Starts a non-blocking, overlap-guarded periodic refresh for configured public boards.
 * Automatically disabled in test environments so tests never spawn background timers.
 */
export function startJobRefreshScheduler(): void {
  if (env.NODE_ENV === "test" || timerHandle !== null) {
    return;
  }

  const runSafeCycle = async () => {
    if (cycleRunning) return;
    cycleRunning = true;
    try {
      await refreshConfiguredJobBoards({ force: false });
    } catch {
      console.warn("Scheduled job refresh encountered an error; existing cache retained.");
    } finally {
      cycleRunning = false;
    }
  };

  // Run one initial non-blocking sync shortly after server boot
  const bootTimer = setTimeout(() => {
    void runSafeCycle();
  }, 5_000);
  bootTimer.unref?.();

  timerHandle = setInterval(() => {
    void runSafeCycle();
  }, JOB_REFRESH_INTERVAL_MS);
  timerHandle.unref?.();
}

export function stopJobRefreshScheduler(): void {
  if (timerHandle !== null) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
}

