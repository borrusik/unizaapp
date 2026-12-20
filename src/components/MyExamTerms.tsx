"use client";

import Link from "next/link";
import useSWR from "swr";
import { AppIcon } from "@/components/AppIcon";
import { useTranslation, type Lang } from "@/hooks/useTranslation";
import type { ExamTerm } from "@/lib/aivs-exams";
import { downloadIcs, type CalendarEvent } from "@/lib/calendar";
import { getBratislavaDateKey } from "@/lib/uniza-parsers";

const LOCALES: Record<Lang, string> = { sk: "sk-SK", en: "en-GB", uk: "uk-UA", ru: "ru-RU" };

const COPY = {
  sk: { title: "Moje termíny", all: "Všetky termíny", calendar: "Pripomienky do kalendára", today: "Dnes", tomorrow: "Zajtra", inDays: (n: number) => `o ${n} d.` },
  en: { title: "My terms", all: "All terms", calendar: "Reminders to calendar", today: "Today", tomorrow: "Tomorrow", inDays: (n: number) => `in ${n} d` },
  uk: { title: "Мої терміни", all: "Усі терміни", calendar: "Нагадування в календар", today: "Сьогодні", tomorrow: "Завтра", inDays: (n: number) => `через ${n} дн.` },
  ru: { title: "Мои термины", all: "Все термины", calendar: "Напоминания в календарь", today: "Сегодня", tomorrow: "Завтра", inDays: (n: number) => `через ${n} дн.` },
} satisfies Record<Lang, unknown>;

/** Calendar entries for signed-up terms: the phone reminds a day and an hour before. */
export function registeredTermEvents(terms: readonly ExamTerm[]): CalendarEvent[] {
  return terms.map((term) => ({
    uid: `exam-${term.academicYearStart}-${term.id}`,
    title: term.subject,
    date: term.date,
    timeStart: term.time,
    location: term.room,
    description: [term.type, term.teacher, term.note].filter(Boolean).join(" · "),
    alarmsMinutesBefore: [24 * 60, 60],
  }));
}

export function upcomingRegisteredTerms(terms: readonly ExamTerm[], today: string): ExamTerm[] {
  return terms.filter((term) => term.registered && term.date >= today);
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** The student's own exam and cvičenie sign-ups, shown on the home and schedule pages. */
export function MyExamTerms({ limit = 4 }: { limit?: number }) {
  const { lang } = useTranslation();
  const copy = COPY[lang];
  const { data } = useSWR(["uniza_exams", "current"], async () => (await import("@/lib/scraper")).getExamTerms(), { dedupingInterval: 5 * 60 * 1000, revalidateOnFocus: false, shouldRetryOnError: false });
  const today = getBratislavaDateKey(new Date());
  const mine = upcomingRegisteredTerms(data?.terms ?? [], today);
  if (!mine.length) return null;
  const locale = LOCALES[lang];
  const relative = (date: string) => {
    const days = daysBetween(today, date);
    return days === 0 ? copy.today : days === 1 ? copy.tomorrow : copy.inDays(days);
  };
  return (
    <section className="my-exams" aria-label={copy.title}>
      <div className="my-exams-head">
        <span className="bento-card-title"><AppIcon name="clipboard" size={16} />{copy.title}</span>
        <Link prefetch={false} href="/dashboard/exams" className="text-action">{copy.all} →</Link>
      </div>
      <ul>
        {mine.slice(0, limit).map((term) => (
          <li key={term.id} className={daysBetween(today, term.date) <= 1 ? "is-soon" : undefined}>
            <div className="exam-date"><strong>{new Date(`${term.date}T12:00:00Z`).getUTCDate()}</strong><span>{new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(`${term.date}T12:00:00Z`))}</span></div>
            <div className="my-exams-copy"><strong>{term.subject}</strong><span>{new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(`${term.date}T12:00:00Z`))} · {term.time}{term.room ? ` · ${term.room}` : ""}</span></div>
            <span className="badge badge-neutral">{relative(term.date)}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="text-action" onClick={() => downloadIcs(registeredTermEvents(mine), "uniza-moje-terminy.ics")}><AppIcon name="bell" size={16} />{copy.calendar}</button>
    </section>
  );
}
