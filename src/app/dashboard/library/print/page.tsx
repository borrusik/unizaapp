"use client";

import Link from "next/link";
import { useState } from "react";
import { AppIcon } from "@/components/AppIcon";
import { useTranslation, type Lang } from "@/hooks/useTranslation";
import { LIBRARY_URLS } from "@/lib/library";

const COPY: Record<Lang, { title: string; lead: string; external: string; loading: string; back: string }> = {
  sk: { title: "Objednať tlač", lead: "Oficiálny formulár knižnice priamo v aplikácii. Súbory idú rovno do knižnice, aplikácia ich nevidí.", external: "Otvoriť v prehliadači", loading: "Načítavam formulár knižnice…", back: "Späť do knižnice" },
  en: { title: "Order printing", lead: "The library's official form, right inside the app. Files go straight to the library; the app never sees them.", external: "Open in browser", loading: "Loading the library form…", back: "Back to the library" },
  uk: { title: "Замовити друк", lead: "Офіційна форма бібліотеки прямо в застосунку. Файли йдуть одразу до бібліотеки, застосунок їх не бачить.", external: "Відкрити в браузері", loading: "Завантажую форму бібліотеки…", back: "Назад до бібліотеки" },
  ru: { title: "Заказать печать", lead: "Официальная форма библиотеки прямо в приложении. Файлы уходят сразу в библиотеку, приложение их не видит.", external: "Открыть в браузере", loading: "Загружаю форму библиотеки…", back: "Назад в библиотеку" },
};

export default function LibraryPrintPage() {
  const { lang } = useTranslation();
  const c = COPY[lang];
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="dashboard-page dashboard-page-standard">
      <div className="top-bar page-title-row">
        <div className="top-bar-title">{c.title}</div>
        <Link prefetch={false} href="/dashboard/library" className="icon-button" aria-label={c.back}><AppIcon name="x" size={20} /></Link>
      </div>
      <div className="container library-page">
        <p className="library-lead">{c.lead}</p>
        <a className="text-action" href={LIBRARY_URLS.printOrder} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 4, marginBottom: 12 }}>{c.external} <AppIcon name="external-link" size={14} /></a>
        <div className="library-print-frame">
          {!loaded ? <p className="library-note" role="status">{c.loading}</p> : null}
          <iframe
            src={LIBRARY_URLS.printOrder}
            title={c.title}
            onLoad={() => setLoaded(true)}
            allow="clipboard-write"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>
    </div>
  );
}
