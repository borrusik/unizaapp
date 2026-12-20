"use client";

import { useEffect, useState } from "react";
import { AppIcon } from "@/components/AppIcon";
import { useTranslation } from "@/hooks/useTranslation";
import { getBratislavaDateKey, listDateKeys, localDateTimeToUtcIso } from "@/lib/uniza-parsers";

const STORAGE_KEY = "uniza:notifications:v1";
const SETTINGS_EVENT = "uniza:notifications-change";
const DAYS = ["", "Pondelok", "Utorok", "Streda", "Štvrtok", "Piatok", "Sobota"];
const REFRESH_INTERVAL_MS = 6 * 60 * 60_000;

function eventTime(date: string, time: string) {
  const instant = localDateTimeToUtcIso(date, time);
  return instant ? new Date(instant) : null;
}

export function BrowserNotifications() {
  const { lang } = useTranslation();
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (!("Notification" in window)) { setPermission("unsupported"); return; }
      setPermission(Notification.permission);
      setEnabled(window.localStorage.getItem(STORAGE_KEY) === "on" && Notification.permission === "granted");
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const toggle = async () => {
    if (!("Notification" in window)) return;
    if (enabled) {
      setEnabled(false);
      window.localStorage.removeItem(STORAGE_KEY);
      window.dispatchEvent(new Event(SETTINGS_EVENT));
      return;
    }
    const nextPermission = await Notification.requestPermission();
    setPermission(nextPermission);
    if (nextPermission === "granted") {
      setEnabled(true);
      window.localStorage.setItem(STORAGE_KEY, "on");
      window.dispatchEvent(new Event(SETTINGS_EVENT));
    }
  };

  const copy = lang === "sk"
    ? { title: "Pripomienky", detail: "10 min pred hodinou, deň a hodinu pred tvojím termínom, kým je aplikácia otvorená", denied: "Povoľte upozornenia v nastaveniach prehliadača", on: "Zapnuté", off: "Zapnúť" }
    : lang === "en"
      ? { title: "Reminders", detail: "10 min before a class, a day and an hour before your terms, while the app is open", denied: "Allow notifications in your browser settings", on: "On", off: "Turn on" }
      : lang === "uk"
        ? { title: "Нагадування", detail: "За 10 хв до заняття, за день і за годину до твого терміну, поки застосунок відкритий", denied: "Дозвольте сповіщення в налаштуваннях браузера", on: "Увімкнено", off: "Увімкнути" }
        : { title: "Напоминания", detail: "За 10 мин до занятия, за день и за час до твоего термина, пока приложение открыто", denied: "Разрешите уведомления в настройках браузера", on: "Включены", off: "Включить" };

  if (permission === "unsupported") return null;
  return <button type="button" className="notification-setting" onClick={toggle} disabled={permission === "denied"}><span className="service-icon"><AppIcon name="bell" size={20} /></span><span><strong>{copy.title}</strong><small>{permission === "denied" ? copy.denied : copy.detail}</small></span><span className={`notification-state ${enabled ? "active" : ""}`}>{enabled ? copy.on : copy.off}</span></button>;
}

export function BrowserNotificationScheduler() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const sync = () => setEnabled(
      "Notification" in window &&
      Notification.permission === "granted" &&
      window.localStorage.getItem(STORAGE_KEY) === "on",
    );
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(SETTINGS_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(SETTINGS_EVENT, sync);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !("Notification" in window) || Notification.permission !== "granted") return;
    let cancelled = false;
    let loading = false;
    let lastRefreshStartedAt = 0;
    let refreshTimer: number | undefined;
    let timers: number[] = [];

    const clearNotificationTimers = () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers = [];
    };

    const queueRefresh = () => {
      if (cancelled) return;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        void schedule();
      }, REFRESH_INTERVAL_MS);
    };

    const schedule = async () => {
      if (cancelled || loading) return;
      if (Date.now() - lastRefreshStartedAt < REFRESH_INTERVAL_MS) return;
      loading = true;
      lastRefreshStartedAt = Date.now();
      try {
        const { getScheduleData, getExamTerms } = await import("@/lib/scraper");
        const [scheduleData, exams] = await Promise.all([getScheduleData(), getExamTerms()]);
        if (!["ready", "empty"].includes(scheduleData.status) || exams.loadStatus !== "ready") {
          throw new Error("Reminder data is unavailable");
        }
        const classes = scheduleData.items;
        if (cancelled) return;

        const now = Date.now();
        const dateKeys = listDateKeys(getBratislavaDateKey(new Date()), 7);
        const upcoming = [
          ...classes.flatMap((item) => dateKeys.filter((date) => DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()] === item.day).map((date) => ({ title: item.subject, body: `${item.timeStart} · ${item.room}`, at: eventTime(date, item.timeStart), before: 10 * 60_000 }))),
          // Signed-up exam and cvičenie terms: a day before and an hour before.
          ...exams.terms.filter((term) => term.registered || term.canCancel).flatMap((term) => [24 * 60 * 60_000, 60 * 60_000].map((before) => ({ title: term.subject, body: `${term.date.split("-").reverse().join(".")} · ${term.time}${term.room ? ` · ${term.room}` : ""}`, at: eventTime(term.date, term.time), before }))),
        ];
        const nextTimers: number[] = [];
        for (const event of upcoming) {
          const delay = (event.at?.getTime() || 0) - now - event.before;
          if (delay <= 0 || delay > 7 * 24 * 60 * 60_000) continue;
          nextTimers.push(window.setTimeout(() => {
            if (
              !cancelled &&
              Notification.permission === "granted" &&
              window.localStorage.getItem(STORAGE_KEY) === "on"
            ) {
              new Notification(event.title, { body: event.body, icon: "/icon-192.png" });
            }
          }, delay));
        }
        if (cancelled) {
          nextTimers.forEach((timer) => window.clearTimeout(timer));
          return;
        }
        clearNotificationTimers();
        timers = nextTimers;
      } catch {
        // Keep the last valid timers when a refresh fails transiently.
      } finally {
        loading = false;
        queueRefresh();
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void schedule();
    };
    const refreshWhenOnline = () => void schedule();

    void schedule();
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("online", refreshWhenOnline);
    return () => {
      cancelled = true;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      clearNotificationTimers();
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("online", refreshWhenOnline);
    };
  }, [enabled]);

  return null;
}
