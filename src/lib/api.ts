import { API_BASE_URL } from "@/constants/data";
import { getAuthToken } from "@/lib/authHelpers";

/** An API error with the server's message (`{ error }`) and HTTP status. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Method = "GET" | "POST" | "PUT" | "DELETE";

/**
 * Calls the Zendoro API with the auth token and JSON body, and returns the
 * parsed JSON. Non-2xx responses throw an ApiError carrying the server's
 * `error` message when it sent one.
 */
export async function apiFetch<T>(
  path: string,
  options: { method?: Method; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getAuthToken()}`,
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

/** A user-facing message for a failed request. */
export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof ApiError && e.status < 500) return e.message;
  return fallback;
}
