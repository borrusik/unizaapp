// Univerzitná knižnica UNIZA: opening hours, print price list and links.
// Source: https://uk.uniza.sk/sluzby, https://uk.uniza.sk/e-copy and the
// official price list https://uk.uniza.sk/documents/cennik-sluzieb-2026.pdf
// (valid from 1 January 2026, prices incl. VAT). Update when the library
// publishes a new price list or holiday hours.

export const LIBRARY_URLS = {
  home: "https://uk.uniza.sk/",
  printOrder: "https://uk.uniza.sk/tlac",
  printInfo: "https://uk.uniza.sk/e-copy",
  priceList: "https://uk.uniza.sk/documents/cennik-sluzieb-2026.pdf",
  scanning: "https://uk.uniza.sk/sluzby/samoobsluzne-skenovanie",
  studySpaces: "https://uk.uniza.sk/studijne-priestory",
  reservations: "https://uk.uniza.sk/rezervacie",
  loans: "https://uk.uniza.sk/sluzby/vypozicky",
  catalogue: "https://kniznica4.uniza.sk/",
  digitalLibrary: "https://uk.uniza.sk/digitalna-kniznica",
  creoLab: "https://uk.uniza.sk/creo-lab",
  contact: "https://uk.uniza.sk/kontakt",
  map: "https://www.google.com/maps/search/?api=1&query=Univerzitn%C3%A1+kni%C5%BEnica+UNIZA%2C+Ul.+vysoko%C5%A1kol%C3%A1kov+24%2C+%C5%BDilina",
} as const;

export const LIBRARY_CONTACT = {
  address: "Ul. vysokoškolákov 24, 010 08 Žilina",
  email: "kniznica@uniza.sk",
  phone: "041 / 513 14 53",
  phoneHref: "tel:+421415131453",
} as const;

/** Regular hours by ISO weekday (1 = Monday … 7 = Sunday); null = closed. */
export const LIBRARY_WEEKLY_HOURS: Record<number, { open: string; close: string } | null> = {
  1: { open: "08:00", close: "18:00" },
  2: { open: "08:00", close: "18:00" },
  3: { open: "08:00", close: "18:00" },
  4: { open: "08:00", close: "18:00" },
  5: { open: "08:00", close: "15:00" },
  6: null,
  7: null,
};

/** Announced exceptions, inclusive date ranges in Žilina local time. */
export const LIBRARY_EXCEPTIONS: Array<{ from: string; to: string; hours: { open: string; close: string } | null }> = [
  { from: "2026-12-21", to: "2026-12-21", hours: { open: "08:00", close: "15:00" } },
  { from: "2026-12-22", to: "2026-12-22", hours: { open: "08:00", close: "12:00" } },
  { from: "2026-12-23", to: "2027-01-06", hours: null },
];

export type PaperFormat = "A4" | "A3";
export type PrintColor = "bw" | "color";
export type Binding = "none" | "comb" | "strip";

/** Price per printed side in EUR (duplex sheet = two sides, same as the official list). */
export const PRINT_PRICES: Record<PrintColor, Record<PaperFormat, number>> = {
  bw: { A4: 0.1, A3: 0.2 },
  color: { A4: 0.3, A3: 0.7 },
};
export const LAMINATING_PRICES: Record<PaperFormat, number> = { A4: 1, A3: 1.5 };
export const COMB_BINDING_PRICE = 2; // up to 100 pages
export const SCAN_PRICE_A4 = 0.1;
export const ORDER_LIMITS = { files: 3, pages: 100, fileMiB: 20, totalMiB: 40 } as const;

export interface PrintEstimateInput {
  pages: number;
  copies: number;
  format: PaperFormat;
  color: PrintColor;
  duplex: boolean;
  binding: Binding;
  laminate: boolean;
}

export interface PrintEstimate {
  sheets: number;
  print: number;
  binding: number;
  laminating: number;
  total: number;
  /** True when part of the price must be confirmed by the library (strip binding). */
  needsConfirmation: boolean;
}

const cents = (value: number) => Math.round(value * 100) / 100;
const clampInt = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.floor(Number.isFinite(value) ? value : min)));

export function estimatePrintPrice(input: PrintEstimateInput): PrintEstimate {
  const pages = clampInt(input.pages, 1, ORDER_LIMITS.pages);
  const copies = clampInt(input.copies, 1, 999);
  const sheetsPerCopy = input.duplex ? Math.ceil(pages / 2) : pages;
  const sheets = sheetsPerCopy * copies;
  const print = cents(pages * copies * PRINT_PRICES[input.color][input.format]);
  const binding = input.binding === "comb" ? cents(COMB_BINDING_PRICE * copies) : 0;
  const laminating = input.laminate ? cents(sheets * LAMINATING_PRICES[input.format]) : 0;
  return {
    sheets,
    print,
    binding,
    laminating,
    total: cents(print + binding + laminating),
    needsConfirmation: input.binding === "strip",
  };
}

function zilinaParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Bratislava",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}`, weekday };
}

export function libraryHoursFor(date: string, weekday: number) {
  const exception = LIBRARY_EXCEPTIONS.find((item) => date >= item.from && date <= item.to);
  if (exception) return { hours: exception.hours, exception: true, until: exception.hours ? undefined : exception.to };
  return { hours: LIBRARY_WEEKLY_HOURS[weekday] ?? null, exception: false, until: undefined };
}

export type LibraryStatus =
  | { state: "open"; closesAt: string; exception: boolean }
  | { state: "opens-later"; opensAt: string; exception: boolean }
  | { state: "closed"; exception: boolean; closedUntil?: string };

export function libraryStatus(now: Date): LibraryStatus {
  const { date, time, weekday } = zilinaParts(now);
  const today = libraryHoursFor(date, weekday);
  if (!today.hours) return { state: "closed", exception: today.exception, closedUntil: today.until };
  if (time < today.hours.open) return { state: "opens-later", opensAt: today.hours.open, exception: today.exception };
  if (time < today.hours.close) return { state: "open", closesAt: today.hours.close, exception: today.exception };
  return { state: "closed", exception: today.exception };
}

/** Exceptions that end today or later, for the "holiday hours" notice. */
export function upcomingLibraryExceptions(now: Date) {
  const { date } = zilinaParts(now);
  return LIBRARY_EXCEPTIONS.filter((item) => item.to >= date);
}
