// Contest profile: what a player tells us before their first game.
// Pure validation, shared by the API (authoritative) and the form (hints).
//
// Anyone can play (DESIGN-DECISIONS §5); prizes are for MUJ students only,
// so year / branch / registration number are asked only of MUJ students and
// are what makes them prize-eligible. WhatsApp is how a winner is contacted
// and is never shown to other players.

export const MUJ_COLLEGE = "Manipal University Jaipur";

export const BRANCH_SUGGESTIONS = [
  "Computer Science", "CSE (AI & ML)", "CSE (Data Science)", "CSE (IoT)", "Information Technology",
  "Computer & Communication", "Electronics & Communication", "Electrical", "Mechanical", "Mechatronics",
  "Civil", "Automobile", "Chemical", "Biotechnology", "Architecture", "BBA", "B.Com", "MBA",
  "BCA", "MCA", "Law", "Design", "Fine Arts", "Hotel Management", "Journalism", "Psychology",
  "Physics", "Chemistry", "Mathematics", "Economics", "Other",
];

export interface ProfileInput {
  fullName?: unknown;
  whatsapp?: unknown;
  isMuj?: unknown;
  college?: unknown;
  studyYear?: unknown;
  branch?: unknown;
  registrationNo?: unknown;
}

export interface CleanProfile {
  fullName: string;
  whatsapp: string; // +91XXXXXXXXXX
  college: string | null;
  studyYear: number | null;
  branch: string | null;
  registrationNo: string | null; // uppercase, no spaces
}

export type ProfileErrors = Partial<Record<keyof CleanProfile | "isMuj", string>>;

const str = (v: unknown) => (typeof v === "string" ? v.normalize("NFKC").replace(/\s+/g, " ").trim() : "");
// Starts with a letter; then letters (any script), digits, spaces, . ' -
// No links, no emoji, no markup.
const NAME_OK = /^[\p{L}][\p{L}\p{M}\p{N} .'-]{1,59}$/u; // \p{M}: Indian-script vowel signs
const TEXT_OK = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .&()/,'-]{0,79}$/u;

/** Indian mobile → +91XXXXXXXXXX, or null. Accepts spaces, dashes, 0 / 91 / +91 prefixes. */
export function normaliseWhatsapp(v: unknown): string | null {
  const digits = str(v).replace(/[\s\-()]/g, "").replace(/^\+?91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** Registration number → uppercase, no spaces/dashes; 6–20 letters and digits with at least 4 digits. */
export function normaliseRegistrationNo(v: unknown): string | null {
  const s = str(v).toUpperCase().replace(/[\s\-/]/g, "");
  return /^[A-Z0-9]{6,20}$/.test(s) && (s.match(/\d/g)?.length ?? 0) >= 4 ? s : null;
}

export function validateProfile(input: ProfileInput): { ok: true; value: CleanProfile } | { ok: false; errors: ProfileErrors } {
  const errors: ProfileErrors = {};

  const fullName = str(input.fullName);
  if (!NAME_OK.test(fullName) || /https?|www\.|\.(com|in|net)\b/i.test(fullName)) errors.fullName = "Enter your name (2–60 characters, no symbols).";

  const whatsapp = normaliseWhatsapp(input.whatsapp);
  if (!whatsapp) errors.whatsapp = "Enter a 10-digit Indian mobile number.";

  if (typeof input.isMuj !== "boolean") errors.isMuj = "Tell us if you study at MUJ.";
  const isMuj = input.isMuj === true;

  let college: string | null = null;
  let studyYear: number | null = null;
  let branch: string | null = null;
  let registrationNo: string | null = null;

  if (isMuj) {
    college = MUJ_COLLEGE;
    const y = typeof input.studyYear === "number" ? input.studyYear : Number(str(input.studyYear));
    if (Number.isInteger(y) && y >= 1 && y <= 6) studyYear = y;
    else errors.studyYear = "Pick your year.";
    branch = str(input.branch);
    if (!TEXT_OK.test(branch)) { errors.branch = "Enter your branch."; branch = null; }
    registrationNo = normaliseRegistrationNo(input.registrationNo);
    if (!registrationNo) errors.registrationNo = "Enter your registration number as it appears on your college ID.";
  } else {
    const c = str(input.college);
    if (c && !TEXT_OK.test(c)) errors.college = "Enter your college name.";
    else college = c || null;
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { fullName, whatsapp: whatsapp!, college, studyYear, branch, registrationNo } };
}

/** A player can start a game once these are set. */
export function isProfileComplete(u: { fullName: string | null; whatsapp: string | null }): boolean {
  return !!u.fullName && !!u.whatsapp;
}

/** Prize-eligible profile: an MUJ student with a registration number (college ID checked if they win). */
export function isPrizeProfile(u: { college: string | null; registrationNo: string | null }): boolean {
  return u.college === MUJ_COLLEGE && !!u.registrationNo;
}
