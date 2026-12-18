import { getAuthToken } from "@/lib/authHelpers";
import { apiFetch } from "@/lib/api";

let synced: { token: string; promise: Promise<void> } | null = null;

/**
 * Tells the backend the browser's time zone, once per signed-in token.
 *
 * Reminder emails go out in this zone, and the first report converts
 * reminder times that were saved as wall-clock times to UTC. Task deadlines
 * (`dueAt`) are only correct after that, so stores that read them await
 * this first. Failures are ignored: the next page load tries again.
 */
export function ensureTimezoneSynced(): Promise<void> {
  const token = getAuthToken();
  if (!token) return Promise.resolve();
  if (synced?.token === token) return synced.promise;

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const promise = timezone
    ? apiFetch("/user/timezone", { method: "PUT", body: { timezone } }).then(
        () => undefined,
        () => undefined,
      )
    : Promise.resolve();
  synced = { token, promise };
  return promise;
}
