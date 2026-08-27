export const RESEARCH_TYPES = [
  "company_update",
  "analyst_note",
  "earnings_results",
  "other",
] as const;
export type ResearchType = (typeof RESEARCH_TYPES)[number];

export const MEETING_TYPES = [
  "analyst_meeting",
  "company_visit",
  "company_update",
  "plant_visit",
] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

export type Analyst = {
  id: string;
  name: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type PublicationAnalyst = { id: string; name: string; active: boolean };

export type Publication = {
  id: string;
  publication_date: string; // YYYY-MM-DD
  stock_symbol: string;
  research_type: ResearchType;
  other_type: string | null;
  analysts: PublicationAnalyst[];
  created_at: string;
  updated_at: string;
};

export type Meeting = {
  id: string;
  analyst_id: string;
  analyst_name: string;
  analyst_active: boolean;
  company_symbol: string;
  meeting_date: string; // YYYY-MM-DD
  meeting_time: string; // HH:MM
  meeting_type: MeetingType;
  created_at: string;
  updated_at: string;
};

/** Entities that the real-time channel can announce as changed. */
export type ChangeEntity = "analysts" | "publications" | "meetings";
