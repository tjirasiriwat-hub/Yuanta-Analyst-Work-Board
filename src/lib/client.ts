"use client";

/** Browser-side API client. All persistence goes through these calls. */

export type ApiFailure = {
  error: string;
  fields?: Record<string, string>;
  usage?: number;
  status: number;
};

export class ApiError extends Error {
  readonly failure: ApiFailure;
  constructor(failure: ApiFailure) {
    super(failure.error);
    this.failure = failure;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
    });
  } catch {
    throw new ApiError({ error: "network", status: 0 });
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError({
      error: typeof payload.error === "string" ? payload.error : "server_error",
      fields: payload.fields,
      usage: payload.usage,
      status: response.status,
    });
  }
  return payload.data as T;
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, body: unknown) =>
    request<T>(url, { method: "POST", body: JSON.stringify(body) }),
  put: <T>(url: string, body: unknown) =>
    request<T>(url, { method: "PUT", body: JSON.stringify(body) }),
  del: <T>(url: string) => request<T>(url, { method: "DELETE" }),
};

/** Builds a query string, dropping empty values. */
export function qs(params: Record<string, string | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}
