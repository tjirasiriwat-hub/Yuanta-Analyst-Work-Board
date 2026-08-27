"use client";

import type { TranslationKey } from "@/i18n/dictionary";
import { ApiError } from "./client";

/** Maps a server error code to a translation key. */
export function errorKey(error: unknown): TranslationKey {
  if (!(error instanceof ApiError)) return "error.generic";
  switch (error.failure.error) {
    case "network":
      return "error.network";
    case "stale_record":
      return "error.stale";
    case "not_found":
      return "error.not_found";
    case "duplicate":
      return "error.duplicate";
    default:
      return "error.generic";
  }
}

/** Field-level codes returned by the API, mapped to translation keys. */
export function fieldErrorKey(code: string): TranslationKey {
  const key = `error.${code}` as TranslationKey;
  return key;
}

export function fieldErrors(error: unknown): Record<string, string> {
  return error instanceof ApiError ? (error.failure.fields ?? {}) : {};
}
