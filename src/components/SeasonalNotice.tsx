"use client";

import { useSyncExternalStore } from "react";
import { getSeasonalNotice, readNoticeDismissed, writeNoticeDismissed } from "@/lib/academic-calendar";
import { useTranslation, type Lang } from "@/hooks/useTranslation";

const LOCALES: Record<Lang, string> = { sk: "sk-SK", en: "en-GB", uk: "uk-UA", ru: "ru-RU" };

const listeners = new Set<() => void>();
const dismissedInSession = new Set<string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function SeasonalNotice({ now }: { now: Date }) {
  const { t, lang } = useTranslation();
  const notice = getSeasonalNotice(now);
  const storageKey = notice ? `uniza_notice_${notice.id}_dismissed` : "";
  const dismissed = useSyncExternalStore(
    subscribe,
    () => !storageKey || dismissedInSession.has(storageKey) || readNoticeDismissed(() => window.localStorage, storageKey),
    () => true,
  );

  if (!notice || dismissed) return null;

  const locale = LOCALES[lang] || "sk-SK";
  const sessionDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${notice.sessionStart}T00:00:00Z`));
  const countdown = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(notice.daysUntilSession, "day");

  const dismiss = () => {
    if (!writeNoticeDismissed(() => window.localStorage, storageKey)) dismissedInSession.add(storageKey);
    listeners.forEach((listener) => listener());
  };

  return (
    <section className="seasonal-notice" aria-label={t("season_holiday_title")}>
      <div className="seasonal-notice-emoji" aria-hidden="true">🎄</div>
      <div className="seasonal-notice-body">
        <strong>{t("season_holiday_title")}</strong>
        <p>{t("season_holiday_text")}</p>
        <p className="seasonal-notice-session">
          {t("season_session_start").replace("{date}", sessionDate)}
          <span className="badge badge-neutral">{countdown}</span>
        </p>
        <p className="seasonal-notice-hint">{t("season_early_exams")}</p>
      </div>
      <button type="button" className="seasonal-notice-close" onClick={dismiss} aria-label={t("season_dismiss")}>
        ×
      </button>
    </section>
  );
}
