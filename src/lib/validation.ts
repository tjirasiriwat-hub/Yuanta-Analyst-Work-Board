import { ISO_DATE, TIME_HHMM } from "./dates";
import { MEETING_TYPES, RESEARCH_TYPES, type MeetingType, type ResearchType } from "./types";

/**
 * Field-level validation shared by the API routes. Errors are returned keyed by
 * field name so the UI can render them underneath the matching input.
 */
export type FieldErrors = Record<string, string>;

/** Error codes; the client turns them into localized messages. */
export const E = {
  required: "required",
  invalidDate: "invalid_date",
  invalidTime: "invalid_time",
  invalidType: "invalid_type",
  duplicateAnalyst: "duplicate_analyst",
  nameTaken: "name_taken",
  tooLong: "too_long",
} as const;

export function cleanSymbol(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export type PublicationInput = {
  publication_date: string;
  stock_symbol: string;
  research_type: ResearchType;
  other_type: string | null;
  analyst_ids: string[];
};

export function validatePublication(
  body: Record<string, unknown>,
): { data: PublicationInput; errors: null } | { data: null; errors: FieldErrors } {
  const errors: FieldErrors = {};

  const publication_date = cleanText(body.publication_date);
  if (!publication_date) errors.publication_date = E.required;
  else if (!ISO_DATE.test(publication_date) || Number.isNaN(Date.parse(publication_date)))
    errors.publication_date = E.invalidDate;

  const stock_symbol = cleanSymbol(body.stock_symbol);
  if (!stock_symbol) errors.stock_symbol = E.required;
  else if (stock_symbol.length > 32) errors.stock_symbol = E.tooLong;

  const research_type = cleanText(body.research_type) as ResearchType;
  if (!research_type) errors.research_type = E.required;
  else if (!RESEARCH_TYPES.includes(research_type)) errors.research_type = E.invalidType;

  let other_type: string | null = null;
  if (research_type === "other") {
    other_type = cleanText(body.other_type);
    if (!other_type) errors.other_type = E.required;
    else if (other_type.length > 120) errors.other_type = E.tooLong;
  }

  const rawAnalysts = Array.isArray(body.analyst_ids) ? body.analyst_ids : [];
  const analyst_ids = rawAnalysts.map(cleanText).filter(Boolean);
  if (analyst_ids.length === 0) errors.analyst_ids = E.required;
  else if (new Set(analyst_ids).size !== analyst_ids.length)
    errors.analyst_ids = E.duplicateAnalyst;

  if (Object.keys(errors).length > 0) return { data: null, errors };
  return {
    data: { publication_date, stock_symbol, research_type, other_type, analyst_ids },
    errors: null,
  };
}

export type MeetingInput = {
  analyst_id: string;
  company_symbol: string;
  meeting_date: string;
  meeting_time: string;
  meeting_type: MeetingType;
};

export function validateMeeting(
  body: Record<string, unknown>,
): { data: MeetingInput; errors: null } | { data: null; errors: FieldErrors } {
  const errors: FieldErrors = {};

  const analyst_id = cleanText(body.analyst_id);
  if (!analyst_id) errors.analyst_id = E.required;

  const company_symbol = cleanSymbol(body.company_symbol);
  if (!company_symbol) errors.company_symbol = E.required;
  else if (company_symbol.length > 32) errors.company_symbol = E.tooLong;

  const meeting_date = cleanText(body.meeting_date);
  if (!meeting_date) errors.meeting_date = E.required;
  else if (!ISO_DATE.test(meeting_date) || Number.isNaN(Date.parse(meeting_date)))
    errors.meeting_date = E.invalidDate;

  const meeting_time = cleanText(body.meeting_time).slice(0, 5);
  if (!meeting_time) errors.meeting_time = E.required;
  else if (!TIME_HHMM.test(meeting_time) || meeting_time < "07:00" || meeting_time > "20:00")
    errors.meeting_time = E.invalidTime;

  const meeting_type = cleanText(body.meeting_type) as MeetingType;
  if (!meeting_type) errors.meeting_type = E.required;
  else if (!MEETING_TYPES.includes(meeting_type)) errors.meeting_type = E.invalidType;

  if (Object.keys(errors).length > 0) return { data: null, errors };
  return {
    data: { analyst_id, company_symbol, meeting_date, meeting_time, meeting_type },
    errors: null,
  };
}
