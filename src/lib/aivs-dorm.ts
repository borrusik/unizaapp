import * as cheerio from "cheerio";

export type DormCampus = "vd" | "hliny";

export type DormInfo = {
  /** "2026 / 2027" as AIVS prints it. */
  academicYear: string;
  accommodated: boolean;
  block: string;
  room: string;
  from: string;
  to: string;
  /** Date the prescribed amount is counted to, e.g. "31.12.2026". */
  dueDate: string;
  prescribed: number | null;
  paid: number | null;
  /** Prescribed minus paid; positive means the student still owes money. */
  difference: number | null;
  /** Allocation for the year shown, when AIVS states one. */
  allocation: DormCampus | "none" | null;
  points: { label: string; value: string }[];
};

function money(value: string): number | null {
  const normalized = value.replace(/\s|€|eur/gi, "").replace(",", ".");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parses AIVS ubytovanie.php. Every value sits right after a label span with a
 * stable id (ubyt-lng2 … ubyt-lng22), so the text after each span is read.
 */
export function parseAivsDorm(html: string): DormInfo | null {
  const $ = cheerio.load(html);
  if (!$("#id-tabulka-ubytovanie").length && !$("#ubyt-lng1").length) return null;

  const after = (id: string) => {
    const span = $(`#${id}`).first();
    if (!span.length) return "";
    let text = "";
    let node = span[0].nextSibling;
    while (node && node.type === "text") {
      text += (node as unknown as { data: string }).data;
      node = node.nextSibling;
    }
    return text.replace(/\s+/g, " ").trim();
  };

  const heading = $("#ubyt-lng1").parent().text().replace(/\s+/g, " ");
  const academicYear = heading.match(/(\d{4})\s*\/\s*(\d{4})/)?.slice(1, 3).join(" / ") || "";
  const block = after("ubyt-lng2");
  const room = after("ubyt-lng3");
  const allocation = $("#ubyt-lng12").length ? "hliny" : $("#ubyt-lng13").length ? "vd" : $("#ubyt-lng14").length ? "none" : null;

  const points = [16, 17, 18, 19, 20, 21, 22]
    .map((index) => ({
      label: $(`#ubyt-lng${index}`).text().replace(/[:\s]+$/, "").trim(),
      value: after(`ubyt-lng${index}`),
    }))
    .filter((item) => item.label && item.value);

  return {
    academicYear,
    accommodated: Boolean(block || room),
    block,
    room,
    from: after("ubyt-lng4"),
    to: after("ubyt-lng5"),
    dueDate: after("ubyt-lng6"),
    prescribed: money(after("ubyt-lng7")),
    paid: money(after("ubyt-lng8")),
    difference: money(after("ubyt-lng9")),
    allocation,
    points,
  };
}

/** Hliny blocks are numbered H1…H7; Veľký Diel uses AB, CD and E–H. */
export function guessDormCampus(info: Pick<DormInfo, "block" | "allocation"> | null | undefined): DormCampus | null {
  if (!info) return null;
  const block = info.block.trim().toUpperCase();
  if (/^H\s*\d/.test(block)) return "hliny";
  if (/^(?:A|B|C|D|AB|CD|E|F|G|H|D[A-H])$/.test(block)) return "vd";
  if (info.allocation === "vd" || info.allocation === "hliny") return info.allocation;
  return null;
}
