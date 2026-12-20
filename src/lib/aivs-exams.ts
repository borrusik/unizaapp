import * as cheerio from "cheerio";

export type ExamTerm = {
  id: string;
  academicYearStart: number;
  subject: string;
  subjectCode: string;
  date: string;
  time: string;
  room: string;
  teacher: string;
  capacity: number | null;
  occupied: number | null;
  type: string;
  note: string;
  deadline: string;
  canRegister: boolean;
  canCancel: boolean;
  /** Exercise (cvičenie) sign-up, exam, credit test or project defence. */
  kind: ExamTermKind;
  /** AIVS highlights the student's own terms in green. */
  registered: boolean;
  /** Why the action button is missing, when AIVS says so. */
  closedReason: "" | "full" | "deadline";
  /** Official AIVS page with this subject's terms. */
  listUrl: string;
};

export type ExamTermKind = "exercise" | "exam" | "credit" | "project";

export function examTermKind(type: string): ExamTermKind {
  const normalized = type.toLocaleLowerCase("sk");
  if (normalized.includes("cvičen")) return "exercise";
  if (normalized.includes("zápočet")) return "credit";
  if (normalized.includes("semestráln") || normalized.includes("projekt")) return "project";
  return "exam";
}

export type InternalExamTerm = ExamTerm & {
  actionHref: string;
  listHref: string;
};

const AIVS_BASE = "https://vzdelavanie.uniza.sk/vzdelavanie/";

/**
 * AIVS signs a student in with a plain link to terminy_uid.php and signs out
 * through `javascript:odhlasenie('<pid>')`, which asks for confirmation and
 * then opens the same endpoint. Older pages used terminy_s.php links.
 */
export function examActionHref(href: string): string {
  const trimmed = href.trim();
  if (/^terminy_(?:uid|s)\.php\?pid=[^\s"'<>]+$/i.test(trimmed)) return trimmed;
  const scripted = trimmed.match(/^javascript:\s*odhlasenie(?:_en)?\(\s*['"]([A-Za-z0-9+/=%_-]+)['"]\s*\)\s*;?$/i);
  return scripted ? `terminy_uid.php?pid=${encodeURIComponent(decodeURIComponent(scripted[1]))}` : "";
}

function numberOrNull(value: string) {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseAivsExamTerms(
  html: string,
  subject: string,
  subjectCode: string,
  academicYearStart: number,
  listHref: string,
): InternalExamTerm[] {
  const $ = cheerio.load(html);
  const terms = new Map<string, InternalExamTerm>();

  const listUrl = (() => {
    try {
      const url = new URL(listHref, AIVS_BASE);
      return url.origin === new URL(AIVS_BASE).origin && url.pathname === "/vzdelavanie/terminy_s.php" ? url.toString() : "";
    } catch { return ""; }
  })();

  $("tr").each((_index, row) => {
    const cells = $(row).children("td");
    if (cells.length < 7) return;
    // Cancelled terms stay listed in red with "Termín zrušený" and no links.
    if (/Termín zrušený/i.test(cells.eq(cells.length - 1).text())) return;
    const dateAndTime = cells.eq(0).text().replace(/\s+/g, " ").trim();
    const match = dateAndTime.match(/^(\d{2})\.(\d{2})\.(\d{4})\s*\/\s*(\d{1,2}:\d{2})$/);
    if (!match) return;

    const actionCell = cells.eq(cells.length - 1);
    const infoHref = actionCell.find("a[href*='terminy_s.php?pid=']").last().attr("href") || "";
    const infoPid = (() => {
      try { return new URL(infoHref, "https://vzdelavanie.uniza.sk/vzdelavanie/").searchParams.get("pid") || ""; }
      catch { return ""; }
    })();
    const actionLink = actionCell.find("a").filter((_i, link) => {
      const title = $(link).find("img").attr("title") || $(link).attr("title") || "";
      return /Prihlásenie na termín|Odhlásenie z termínu/i.test(title);
    }).first();
    const actionTitle = actionLink.find("img").attr("title") || actionLink.attr("title") || "";
    const rawActionHref = actionLink.attr("href") || "";
    const actionHref = examActionHref(rawActionHref);
    const directAction = Boolean(actionHref);
    const deadlineMatch = rawActionHref.match(/Uzávierka termínu:\s*([^'";)]+)/i);
    const full = /Kapacita termínu naplnená/i.test(rawActionHref);
    const rowStyle = ($(row).attr("style") || "").toLowerCase();
    const canCancel = directAction && /Odhlásenie z termínu/i.test(actionTitle);
    const type = cells.eq(5).text().replace(/\s+/g, " ").trim();
    const date = `${match[3]}-${match[2]}-${match[1]}`;
    const id = infoPid || [academicYearStart, subjectCode, date, match[4], cells.eq(1).text().trim()].join("|");

    terms.set(id, {
      id,
      academicYearStart,
      subject,
      subjectCode,
      date,
      time: match[4].padStart(5, "0"),
      room: cells.eq(1).text().trim(),
      teacher: cells.eq(2).text().replace(/\s+/g, " ").trim(),
      capacity: numberOrNull(cells.eq(3).text()),
      occupied: numberOrNull(cells.eq(4).text()),
      type,
      note: cells.eq(6).text().replace(/\s+/g, " ").trim(),
      deadline: deadlineMatch?.[1]?.trim() || "",
      canRegister: directAction && /Prihlásenie na termín/i.test(actionTitle),
      canCancel,
      kind: examTermKind(type),
      registered: canCancel || rowStyle.includes("#d0ffd0") || /Odhlásenie z termínu/i.test(actionTitle),
      closedReason: directAction ? "" : full ? "full" : deadlineMatch ? "deadline" : "",
      listUrl,
      actionHref,
      listHref,
    });
  });

  return [...terms.values()].sort((left, right) => `${left.date}T${left.time}`.localeCompare(`${right.date}T${right.time}`));
}

/** A sign-up is confirmed by AIVS marking the term as the student's; a sign-out by it no longer doing so. */
export function isExamChangeConfirmed(term: Pick<ExamTerm, "registered" | "canCancel">, action: "register" | "cancel"): boolean {
  const signedUp = term.registered || term.canCancel;
  return action === "register" ? signedUp : !signedUp;
}

export type ExamSubjectGroup<T extends ExamTerm = ExamTerm> = {
  key: string;
  subject: string;
  subjectCode: string;
  /** Exercise sign-ups are listed apart from real exams. */
  kind: ExamTermKind;
  terms: T[];
  /** Terms the student is already signed up for. */
  registered: T[];
  openCount: number;
};

/**
 * One subject can publish dozens of terms (language exams especially), so the
 * exam list shows one group per subject and kind, ordered by its first term.
 * Terms must already be sorted by date.
 */
export function groupExamTermsBySubject<T extends ExamTerm>(terms: readonly T[]): ExamSubjectGroup<T>[] {
  const groups = new Map<string, ExamSubjectGroup<T>>();
  for (const term of terms) {
    const kind = term.kind === "exercise" ? "exercise" : "exam";
    const key = `${term.subjectCode || term.subject}|${kind}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, subject: term.subject, subjectCode: term.subjectCode, kind, terms: [], registered: [], openCount: 0 };
      groups.set(key, group);
    }
    group.terms.push(term);
    if (term.registered) group.registered.push(term);
    if (term.canRegister) group.openCount += 1;
  }
  return [...groups.values()];
}
