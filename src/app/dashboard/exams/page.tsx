"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import useSWR from "swr";
import { AppIcon } from "@/components/AppIcon";
import { IntegrationErrorNotice } from "@/components/IntegrationErrorNotice";
import { AcademicPeriodControls } from "@/components/AcademicPeriodControls";
import { useTranslation, type Lang } from "@/hooks/useTranslation";
import { groupExamTermsBySubject, type ExamSubjectGroup, type ExamTerm } from "@/lib/aivs-exams";
import type { IntegrationOperationResult } from "@/lib/uniza-parsers";
import { downloadIcs } from "@/lib/calendar";
import { getBratislavaDateKey } from "@/lib/uniza-parsers";

const LOCALES: Record<Lang, string> = { sk: "sk-SK", en: "en-GB", uk: "uk-UA", ru: "ru-RU" };

type KindFilter = "all" | "exams" | "exercises";

const SIGNUP_COPY = {
  sk: { allSubjects: "Všetky predmety", examSection: "Skúšky a zápočty", exerciseSection: "Prihlasovanie na cvičenia", termsCount: (n: number) => `Termíny: ${n}`, openCount: (n: number) => `voľné: ${n}`, all: "Všetko", exams: "Skúšky", exercises: "Cvičenia", registered: "Prihlásený", open: "Voľné", full: "Plné", closed: "Uzavreté", summary: (r: number, o: number) => `Prihlásený na ${r} · voľné na prihlásenie ${o}`, disabled: "Prihlasovanie priamo v aplikácii je zatiaľ vypnuté. Na voľný termín sa prihlásiš vo Vzdelávaní:", openAivs: "Otvoriť vo Vzdelávaní", kinds: { exercise: "Cvičenie", exam: "Skúška", credit: "Zápočet", project: "Semestrálna práca" } },
  en: { allSubjects: "All subjects", examSection: "Exams and credit tests", exerciseSection: "Exercise sign-ups", termsCount: (n: number) => `Terms: ${n}`, openCount: (n: number) => `open: ${n}`, all: "All", exams: "Exams", exercises: "Exercises", registered: "Signed up", open: "Open", full: "Full", closed: "Closed", summary: (r: number, o: number) => `Signed up for ${r} · open for sign-up ${o}`, disabled: "Signing up inside the app is switched off for now. Use Vzdelávanie for open terms:", openAivs: "Open in Vzdelávanie", kinds: { exercise: "Exercise", exam: "Exam", credit: "Credit test", project: "Term project" } },
  uk: { allSubjects: "Усі предмети", examSection: "Іспити та заліки", exerciseSection: "Запис на цвічення", termsCount: (n: number) => `Термінів: ${n}`, openCount: (n: number) => `вільно: ${n}`, all: "Усе", exams: "Іспити", exercises: "Цвічення", registered: "Записаний", open: "Вільно", full: "Немає місць", closed: "Закрито", summary: (r: number, o: number) => `Записаний: ${r} · вільно для запису: ${o}`, disabled: "Запис прямо в застосунку поки вимкнено. На вільний термін можна записатися у Vzdelávanie:", openAivs: "Відкрити у Vzdelávanie", kinds: { exercise: "Цвічення", exam: "Іспит", credit: "Залік", project: "Семестрова робота" } },
  ru: { allSubjects: "Все предметы", examSection: "Экзамены и зачёты", exerciseSection: "Запись на цвичения", termsCount: (n: number) => `Терминов: ${n}`, openCount: (n: number) => `свободно: ${n}`, all: "Всё", exams: "Экзамены", exercises: "Цвичения", registered: "Записан", open: "Свободно", full: "Мест нет", closed: "Закрыто", summary: (r: number, o: number) => `Записан: ${r} · свободно для записи: ${o}`, disabled: "Запись прямо в приложении пока выключена. На свободный термин можно записаться в Vzdelávanie:", openAivs: "Открыть в Vzdelávanie", kinds: { exercise: "Цвичение", exam: "Экзамен", credit: "Зачёт", project: "Семестровая работа" } },
} satisfies Record<Lang, unknown>;

type SignupCopy = (typeof SIGNUP_COPY)[Lang];

function formatDate(term: ExamTerm, locale: string) {
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${term.date}T12:00:00Z`));
}

function ExamRow({ term, locale, t, onAction, copy, actionsEnabled, hideSubject = false }: { hideSubject?: boolean; term: ExamTerm; locale: string; t: ReturnType<typeof useTranslation>["t"]; onAction: (term: ExamTerm, action: "register" | "cancel") => void; copy: SignupCopy; actionsEnabled: boolean }) {
  const status = term.registered
    ? <span className="exam-badge registered"><AppIcon name="check" size={12} />{copy.registered}</span>
    : term.canRegister ? <span className="exam-badge open">{copy.open}</span>
      : term.closedReason === "full" ? <span className="exam-badge">{copy.full}</span>
        : term.closedReason === "deadline" ? <span className="exam-badge">{copy.closed}</span> : null;
  const offerAivs = !actionsEnabled && (term.canRegister || term.canCancel) && term.listUrl;
  return (
    <article className={`exam-row${term.registered ? " is-registered" : ""}`}>
      <div className="exam-date"><strong>{new Date(`${term.date}T12:00:00Z`).getUTCDate()}</strong><span>{new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(`${term.date}T12:00:00Z`))}</span></div>
      <div className="exam-copy">{hideSubject ? null : <h3>{term.subject}</h3>}<p className={hideSubject ? "exam-when" : undefined}>{formatDate(term, locale)} · {term.time}{term.room ? ` · ${term.room}` : ""}</p><div className="exam-meta"><span className="exam-badge">{copy.kinds[term.kind] ?? term.type}</span>{status}{term.teacher ? <span><AppIcon name="user" size={14} />{term.teacher}</span> : null}{term.capacity !== null ? <span>{t("exams_capacity")}: {term.occupied ?? 0}/{term.capacity}</span> : null}</div>{term.note ? <small>{term.note}</small> : null}</div>
      <div className="exam-actions"><button type="button" className="icon-button" aria-label={t("exams_export") as string} onClick={() => downloadIcs([{ uid: `exam-${term.academicYearStart}-${term.id}`, title: term.subject, date: term.date, timeStart: term.time, location: term.room, description: [term.type, term.teacher, term.note].filter(Boolean).join(" · ") }], `uniza-${term.subjectCode || "exam"}.ics`)}><AppIcon name="download" size={18} /></button>{offerAivs ? <a className="btn-compact" href={term.listUrl} target="_blank" rel="noopener noreferrer">{copy.openAivs}</a> : null}{actionsEnabled && term.canRegister ? <button type="button" className="btn-compact" onClick={() => onAction(term, "register")}>{t("exams_register")}</button> : null}{actionsEnabled && term.canCancel ? <button type="button" className="text-action danger" onClick={() => onAction(term, "cancel")}>{t("exams_cancel")}</button> : null}</div>
    </article>
  );
}

type RowProps = Omit<Parameters<typeof ExamRow>[0], "term" | "hideSubject">;

function ExamSubject({ group, rowProps, past = false, open = false }: { group: ExamSubjectGroup; rowProps: RowProps; past?: boolean; open?: boolean }) {
  const { copy, locale } = rowProps;
  const shortDate = (term: ExamTerm) => `${new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${term.date}T12:00:00Z`))} · ${term.time}`;
  const kinds = [...new Set(group.terms.map((term) => copy.kinds[term.kind] ?? term.type))];
  return (
    <details className={`exam-subject${group.registered.length ? " is-registered" : ""}`} open={open || undefined}>
      <summary>
        <div className="exam-subject-copy">
          <h3>{group.subject}</h3>
          <div className="exam-meta">
            {kinds.map((kind) => <span key={kind} className="exam-badge">{kind}</span>)}
            {group.registered.map((term) => <span key={term.id} className="exam-badge registered"><AppIcon name="check" size={12} />{shortDate(term)}</span>)}
            <span>{copy.termsCount(group.terms.length)}{!past && group.openCount ? ` · ${copy.openCount(group.openCount)}` : ""}</span>
          </div>
        </div>
        <AppIcon name="chevron-down" size={19} />
      </summary>
      <div className="exam-list">{group.terms.map((term) => <ExamRow key={term.id} term={term} hideSubject {...rowProps} />)}</div>
    </details>
  );
}

export default function ExamsPage() {
  const { t, lang } = useTranslation();
  const [academicYearStart, setAcademicYearStart] = useState<number>();
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [selected, setSelected] = useState<{ term: ExamTerm; action: "register" | "cancel" } | null>(null);
  const [result, setResult] = useState<IntegrationOperationResult | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<unknown>(null);
  const [pending, startTransition] = useTransition();
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
  const copy = SIGNUP_COPY[lang];

  useEffect(() => {
    const stored = Number(window.localStorage.getItem("uniza:academic-year:v1"));
    // localStorage is only readable after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Number.isInteger(stored) && stored > 2000) setAcademicYearStart(stored);
    setPreferencesReady(true);
  }, []);

  const { data, error, isLoading, mutate } = useSWR(preferencesReady ? ["uniza_exams", academicYearStart ?? "current"] : null, async () => (await import("@/lib/scraper")).getExamTerms(academicYearStart), { dedupingInterval: 5 * 60 * 1000, revalidateOnFocus: false });
  const today = getBratislavaDateKey(new Date());
  const allTerms = useMemo(() => data?.terms || [], [data?.terms]);
  const hasExercises = allTerms.some((term) => term.kind === "exercise");
  const kindTerms = useMemo(() => allTerms.filter((term) => kindFilter === "all" || (kindFilter === "exercises" ? term.kind === "exercise" : term.kind !== "exercise")), [allTerms, kindFilter]);
  const subjectOptions = useMemo(() => {
    const options = new Map<string, boolean>();
    for (const term of kindTerms) if (term.date >= today) options.set(term.subject, (options.get(term.subject) ?? false) || term.registered);
    return [...options.entries()].map(([subject, registered]) => ({ subject, registered })).toSorted((left, right) => Number(right.registered) - Number(left.registered) || left.subject.localeCompare(right.subject, "sk"));
  }, [kindTerms, today]);
  const activeSubject = subjectFilter && subjectOptions.some((option) => option.subject === subjectFilter) ? subjectFilter : null;
  const terms = useMemo(() => activeSubject ? kindTerms.filter((term) => term.subject === activeSubject) : kindTerms, [kindTerms, activeSubject]);
  const actionsEnabled = data?.actionsEnabled ?? false;
  const upcoming = useMemo(() => terms.filter((term) => term.date >= today), [terms, today]);
  const past = useMemo(() => terms.filter((term) => term.date < today).toReversed(), [terms, today]);
  const upcomingGroups = useMemo(() => groupExamTermsBySubject(upcoming), [upcoming]);
  const examGroups = upcomingGroups.filter((group) => group.kind !== "exercise");
  const exerciseGroups = upcomingGroups.filter((group) => group.kind === "exercise");
  const pastGroups = useMemo(() => groupExamTermsBySubject(past), [past]);

  const refresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try { await mutate(async () => (await import("@/lib/scraper")).getExamTerms(academicYearStart, true), { revalidate: false }); setRefreshError(null); } catch (failure) { setRefreshError(failure); } finally { setIsRefreshing(false); }
  };

  const confirm = () => {
    if (!selected || pending) return;
    startTransition(async () => {
      const api = await import("@/lib/scraper");
      const operation = selected.action === "register" ? api.registerExam : api.cancelExam;
      const response = await operation(selected.term.id, selected.term.academicYearStart);
      setResult(response);
      setSelected(null);
      try { await mutate(() => api.getExamTerms(academicYearStart, true), { revalidate: false }); }
      catch (failure) { setRefreshError(failure); }
    });
  };

  const years = data?.academicYears || [];
  const selectedYear = data?.selectedStartYear || academicYearStart || 0;
  const registeredCount = upcoming.filter((term) => term.registered).length;
  const openCount = upcoming.filter((term) => term.canRegister).length;
  const rowProps = { locale: LOCALES[lang], t, copy, actionsEnabled, onAction: (term: ExamTerm, action: "register" | "cancel") => setSelected({ term, action }) };

  return (
    <div className="dashboard-page dashboard-page-standard">
      <div className="top-bar page-title-row"><div className="top-bar-title">{t("exams_title")}</div><button type="button" className="icon-button" onClick={refresh} disabled={isRefreshing} aria-label={t("common_refresh") as string}><AppIcon name="refresh" size={20} className={isRefreshing ? "spin" : ""} /></button></div>
      <div className="container">
        <IntegrationErrorNotice error={error || refreshError} hasData={Boolean(data)} retry={() => void refresh()} />
        <AcademicPeriodControls academicYearLabel={t("common_academic_year") as string} years={years} selectedStartYear={selectedYear} onYearChange={(year) => { setAcademicYearStart(year); window.localStorage.setItem("uniza:academic-year:v1", String(year)); }} semester="winter" onSemesterChange={() => undefined} winterLabel="" summerLabel="" winterCount={0} summerCount={0} disabled={isLoading || years.length === 0} hideSemester />
        {result ? <div className={`operation-message ${result.status}`} role="status"><AppIcon name={result.status === "success" ? "check" : "warning"} size={19} /><span>{result.message}</span><button type="button" onClick={() => setResult(null)} aria-label="Close"><AppIcon name="x" size={17} /></button></div> : null}
        {!preferencesReady || isLoading && !data ? <div className="exam-list">{[1,2,3].map((item) => <div key={item} className="exam-row skeleton" />)}</div> : error && !data ? null : (
          <>
            {hasExercises ? <div className="segmented exam-filter" role="group">{(["all", "exams", "exercises"] as const).map((value) => <button key={value} type="button" className={kindFilter === value ? "active" : ""} aria-pressed={kindFilter === value} onClick={() => setKindFilter(value)}>{copy[value]}</button>)}</div> : null}
            {subjectOptions.length > 1 ? <div className="exam-subject-picker" role="group" aria-label={copy.allSubjects}><button type="button" className={activeSubject ? "" : "active"} aria-pressed={!activeSubject} onClick={() => setSubjectFilter(null)}>{copy.allSubjects}</button>{subjectOptions.map((option) => <button key={option.subject} type="button" className={activeSubject === option.subject ? "active" : ""} aria-pressed={activeSubject === option.subject} onClick={() => setSubjectFilter(option.subject)}>{option.subject}{option.registered ? <span className="dot" aria-hidden="true" /> : null}</button>)}</div> : null}
            {upcoming.length ? <p className="library-note" role="status">{copy.summary(registeredCount, openCount)}</p> : null}
            {!actionsEnabled && openCount > 0 ? <p className="exam-actions-note">{copy.disabled} <a href="https://vzdelavanie.uniza.sk/vzdelavanie/predmety_s.php" target="_blank" rel="noopener noreferrer">vzdelavanie.uniza.sk</a></p> : null}
            <div className="section-heading-row"><h2>{t("exams_upcoming")}</h2>{upcoming.length > 0 ? <button type="button" className="text-action" onClick={() => downloadIcs(upcoming.map((term) => ({ uid: `exam-${term.academicYearStart}-${term.id}`, title: term.subject, date: term.date, timeStart: term.time, location: term.room, description: [term.type, term.teacher, term.note].filter(Boolean).join(" · ") })), "uniza-exams.ics")}><AppIcon name="download" size={16} />{t("exams_export")}</button> : null}</div>
            {upcoming.length ? <>{examGroups.length ? <><h3 className="exam-section-title">{copy.examSection}</h3><div className="exam-subjects">{examGroups.map((group) => <ExamSubject key={`${group.key}|${activeSubject ?? ""}`} group={group} rowProps={rowProps} open={Boolean(activeSubject)} />)}</div></> : null}{exerciseGroups.length ? <><h3 className="exam-section-title">{copy.exerciseSection}</h3><div className="exam-subjects">{exerciseGroups.map((group) => <ExamSubject key={`${group.key}|${activeSubject ?? ""}`} group={group} rowProps={rowProps} open={Boolean(activeSubject)} />)}</div></> : null}</> : <div className="empty-state compact"><AppIcon name="calendar" size={36} /><p>{t("exams_empty")}</p></div>}
            {past.length ? <details className="food-history-details exam-history"><summary><span>{t("exams_past")} ({past.length})</span><AppIcon name="chevron-down" size={19} /></summary><div className="exam-subjects">{pastGroups.map((group) => <ExamSubject key={group.key} group={group} rowProps={rowProps} past />)}</div></details> : null}
          </>
        )}
      </div>
      {selected ? <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !pending) setSelected(null); }}><section className="action-dialog" role="dialog" aria-modal="true" aria-labelledby="exam-dialog-title"><div className="dialog-icon"><AppIcon name="calendar" size={24} /></div><h2 id="exam-dialog-title">{selected.action === "register" ? t("exams_confirm_register") : t("exams_confirm_cancel")}</h2><p>{selected.term.subject}</p><dl><div><dt>{formatDate(selected.term, LOCALES[lang])}</dt><dd>{selected.term.time}</dd></div>{selected.term.room ? <div><dt>{t("system_campus_map")}</dt><dd>{selected.term.room}</dd></div> : null}{selected.term.deadline ? <div><dt>Deadline</dt><dd>{selected.term.deadline}</dd></div> : null}</dl><div className="dialog-actions"><button type="button" className="btn-secondary" onClick={() => setSelected(null)} disabled={pending}>{t("food_close")}</button><button type="button" className={selected.action === "cancel" ? "btn-danger" : "btn-primary"} onClick={confirm} disabled={pending}>{pending ? "…" : selected.action === "register" ? t("exams_register") : t("exams_cancel")}</button></div></section></div> : null}
    </div>
  );
}
