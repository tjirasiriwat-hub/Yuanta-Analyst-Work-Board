import ExcelJS from "exceljs";
import { handler } from "@/lib/api";
import { listMeetings, listPublications } from "@/lib/repository";
import { formatDate } from "@/lib/dates";
import { RESEARCH_TYPES, type ResearchType, type MeetingType } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RESEARCH_LABEL: Record<ResearchType, string> = {
  company_update: "Company Update",
  analyst_note: "Analyst Note",
  earnings_results: "Earnings Results",
  other: "Other",
};

const MEETING_LABEL: Record<MeetingType, string> = {
  analyst_meeting: "Analyst Meeting",
  company_visit: "Company Visit",
  company_update: "Company Update",
  plant_visit: "Plant Visit",
};

const HEADER_FILL = "FF1B3A85";

function styleSheet(sheet: ExcelJS.Worksheet, widths: number[]) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
  header.alignment = { vertical: "middle" };
  header.height = 22;
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
  // Freeze the header and enable filtering so the file is usable as-is.
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: widths.length },
  };
  for (let row = 2; row <= sheet.rowCount; row++) {
    sheet.getRow(row).alignment = { vertical: "middle" };
  }
}

/**
 * Builds a two-sheet workbook straight from the database. Passing the same
 * filter query the UI is using exports exactly the visible rows; passing none
 * exports everything.
 */
export const GET = handler(async (request) => {
  const p = request.nextUrl.searchParams;

  const [publications, meetings] = await Promise.all([
    listPublications({
      from: p.get("from"),
      to: p.get("to"),
      stock: p.get("stock"),
      analystId: p.get("analyst"),
      researchType: RESEARCH_TYPES.includes(p.get("type") as ResearchType) ? p.get("type") : null,
    }),
    listMeetings({ from: p.get("from"), to: p.get("to"), analystId: p.get("analyst") }),
  ]);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Yuanta Analyst Work Board";
  workbook.created = new Date();

  const researchSheet = workbook.addWorksheet("Research Publications");
  researchSheet.addRow(["Date", "Stock", "Research Type", "Analyst"]);
  for (const publication of publications) {
    researchSheet.addRow([
      formatDate(publication.publication_date),
      publication.stock_symbol,
      publication.research_type === "other"
        ? `Other: ${publication.other_type}`
        : RESEARCH_LABEL[publication.research_type],
      publication.analysts.map((a) => a.name).join(", "),
    ]);
  }
  styleSheet(researchSheet, [14, 14, 26, 40]);

  const meetingSheet = workbook.addWorksheet("Analyst Meetings");
  meetingSheet.addRow(["Date", "Time", "Analyst", "Company", "Meeting Type"]);
  for (const meeting of meetings) {
    meetingSheet.addRow([
      formatDate(meeting.meeting_date),
      meeting.meeting_time,
      meeting.analyst_name,
      meeting.company_symbol,
      MEETING_LABEL[meeting.meeting_type],
    ]);
  }
  styleSheet(meetingSheet, [14, 10, 28, 14, 22]);

  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);

  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="yuanta-analyst-work-board-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
});
