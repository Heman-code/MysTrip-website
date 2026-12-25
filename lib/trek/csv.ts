// The admin's CSV: one row per person, ready for the trek guide and the accounts.
import { ageOn, EXPERIENCE, FITNESS, money, TREK, YEARS, type AdminTrekRow } from "./trek";

export const STATE_LABEL = { full: "Paid in full", part: "Part paid", unpaid: "Not paid" } as const;

/** CSV cell; also defuses spreadsheet formulas (=, +, -, @ at the start). */
function cell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function trekCsv(rows: AdminTrekRow[]): string {
  const header = ["Status", "Payment", "Paid", "Being checked", "Still due", "Name", "Email", "WhatsApp", "Registration no.", "Year", "Course and branch", "Date of birth",
    "Age on 22 Jan", "Gender", "Blood group", "Parent / guardian", "Guardian phone", "Trek experience", "5 km in 40 min", "Medical condition", "Medical notes", "Cleared by team",
    "Allergies", "Gear to arrange", "Gear notes", "Agreed to terms at", "Registered at"];
  const lines = rows.map((r) => {
    const m = money(r.payments);
    return [r.seat === null ? "Removed" : "Going", STATE_LABEL[m.state], m.paid, m.checking, m.due, r.fullName, r.email, r.whatsapp, r.registrationNo,
      YEARS.find(([y]) => y === r.studyYear)?.[1], r.branch, r.dateOfBirth, ageOn(r.dateOfBirth, TREK.startDate), r.gender, r.bloodGroup, r.guardianName, r.guardianPhone,
      EXPERIENCE[r.experience], FITNESS[r.fitness], r.hasCondition ? "Yes" : "No", r.medicalNotes, r.healthClearedAt ? "Yes" : "", r.allergies, r.gear.join("; "), r.gearNotes,
      r.agreedAt, r.createdAt].map(cell).join(",");
  });
  return "\uFEFF" + [header.map(cell).join(","), ...lines].join("\r\n");
}
