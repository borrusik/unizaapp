"use client";

import { useTranslation } from "@/hooks/useTranslation";

export function GradeAverageLabel({ source }: { source: "aivs" | "personal" | "graded" }) {
  const { lang } = useTranslation();
  const copy = {
    ru: { aivs: "Средний в Vzdelávanie", personal: "Личный расчёт", graded: "Средний по выставленным оценкам" },
    uk: { aivs: "Середній у Vzdelávanie", personal: "Особистий розрахунок", graded: "Середній за виставленими оцінками" },
    sk: { aivs: "Priemer vo Vzdelávaní", personal: "Osobný výpočet", graded: "Priemer zo zadaných známok" },
    en: { aivs: "Vzdelávanie average", personal: "Personal estimate", graded: "Average of recorded grades" },
  }[lang];
  return <>{copy[source]}</>;
}
