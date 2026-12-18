"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppIcon, type AppIconName } from "@/components/AppIcon";
import { useTranslation, type Lang } from "@/hooks/useTranslation";
import {
  COMB_BINDING_PRICE,
  estimatePrintPrice,
  LAMINATING_PRICES,
  LIBRARY_CONTACT,
  LIBRARY_URLS,
  LIBRARY_WEEKLY_HOURS,
  libraryStatus,
  ORDER_LIMITS,
  PRINT_PRICES,
  SCAN_PRICE_A4,
  upcomingLibraryExceptions,
  type Binding,
  type LibraryStatus,
  type PaperFormat,
  type PrintColor,
} from "@/lib/library";

const LOCALES: Record<Lang, string> = { sk: "sk-SK", en: "en-GB", uk: "uk-UA", ru: "ru-RU" };

const COPY = {
  sk: {
    title: "Knižnica",
    subtitle: "Univerzitná knižnica UNIZA",
    open: "Otvorené", closesAt: "do", closed: "Zatvorené", opensAt: "Otvára o", closedUntil: "Zatvorené do",
    hours: "Otváracie hodiny", weekdays: ["Po", "Ut", "St", "Št", "Pi", "So", "Ne"], dayClosed: "zatvorené",
    special: "Sviatočné hodiny",
    print: "Tlač", printLead: "Pošli súbor online a vyzdvihni si výtlačky v požičovni knižnice.",
    order: "Objednať tlač", orderHint: "uk.uniza.sk/tlac · oficiálny formulár knižnice",
    steps: [
      "Nahraj PDF, JPG, PNG alebo dokument Office a vyber formát, farebnosť a potlač.",
      "Po odoslaní dostaneš číslo objednávky. Potvrdenie ešte neznamená, že je vytlačené.",
      "Vyzdvihni si tlač v požičovni, nahlás číslo objednávky a zaplať na mieste.",
    ],
    limits: `Najviac ${ORDER_LIMITS.files} súbory, ${ORDER_LIMITS.fileMiB} MiB na súbor, ${ORDER_LIMITS.totalMiB} MiB spolu a ${ORDER_LIMITS.pages} strán.`,
    calc: "Koľko to bude stáť", pages: "Strany", copies: "Kópie", format: "Formát", color: "Farba", bw: "Čiernobiela", colorful: "Farebná",
    sides: "Potlač", single: "Jednostranne", duplex: "Obojstranne", binding: "Väzba", none: "Bez väzby", comb: "Hrebeňová", strip: "Lištová",
    laminate: "Laminovanie", sheets: "listov", total: "Odhad",
    stripNote: "Cenu lištovej väzby potvrdí knižnica.",
    estimateNote: "Orientačná cena podľa cenníka 2026 (s DPH). Konečnú cenu potvrdí požičovňa.",
    prices: "Cenník", perSide: "za stranu", scan: "Skenovanie A4", combLabel: "Hrebeňová väzba (do 100 strán)", lamLabel: "Laminovanie", fullList: "Celý cenník (PDF)",
    more: "Ďalšie služby",
    links: { scanning: "Samoobslužné skenovanie", reservations: "Rezervácia študovní a boxov", catalogue: "Online katalóg (OPAC)", loans: "Výpožičky a registrácia", digital: "Elektronické zdroje", creo: "Creo Lab · 3D tlač" },
    contact: "Kontakt", map: "Mapa",
  },
  en: {
    title: "Library",
    subtitle: "UNIZA University Library",
    open: "Open", closesAt: "until", closed: "Closed", opensAt: "Opens at", closedUntil: "Closed until",
    hours: "Opening hours", weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], dayClosed: "closed",
    special: "Holiday hours",
    print: "Printing", printLead: "Send your file online and pick up the prints at the library lending desk.",
    order: "Order printing", orderHint: "uk.uniza.sk/tlac · official library form",
    steps: [
      "Upload a PDF, JPG, PNG or Office file and choose format, colour and sides.",
      "You get an order number. The confirmation does not mean it is already printed.",
      "Pick up at the lending desk, give the order number and pay there.",
    ],
    limits: `Up to ${ORDER_LIMITS.files} files, ${ORDER_LIMITS.fileMiB} MiB each, ${ORDER_LIMITS.totalMiB} MiB total and ${ORDER_LIMITS.pages} pages.`,
    calc: "How much will it cost", pages: "Pages", copies: "Copies", format: "Format", color: "Colour", bw: "Black & white", colorful: "Colour",
    sides: "Sides", single: "Single-sided", duplex: "Double-sided", binding: "Binding", none: "None", comb: "Comb", strip: "Strip",
    laminate: "Laminating", sheets: "sheets", total: "Estimate",
    stripNote: "The library confirms the price of strip binding.",
    estimateNote: "Approximate price from the 2026 price list (incl. VAT). The lending desk confirms the final price.",
    prices: "Price list", perSide: "per side", scan: "Scanning A4", combLabel: "Comb binding (up to 100 pages)", lamLabel: "Laminating", fullList: "Full price list (PDF)",
    more: "More services",
    links: { scanning: "Self-service scanning", reservations: "Book study rooms and boxes", catalogue: "Online catalogue (OPAC)", loans: "Loans and registration", digital: "Electronic resources", creo: "Creo Lab · 3D printing" },
    contact: "Contact", map: "Map",
  },
  uk: {
    title: "Бібліотека",
    subtitle: "Університетська бібліотека UNIZA",
    open: "Відчинено", closesAt: "до", closed: "Зачинено", opensAt: "Відчиняється о", closedUntil: "Зачинено до",
    hours: "Години роботи", weekdays: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"], dayClosed: "зачинено",
    special: "Святковий графік",
    print: "Друк", printLead: "Надішли файл онлайн і забери роздруківки на абонементі бібліотеки.",
    order: "Замовити друк", orderHint: "uk.uniza.sk/tlac · офіційна форма бібліотеки",
    steps: [
      "Завантаж PDF, JPG, PNG або файл Office і вибери формат, колір і друк з одного чи двох боків.",
      "Ти отримаєш номер замовлення. Підтвердження ще не означає, що вже надруковано.",
      "Забери друк на абонементі, назви номер замовлення й оплати на місці.",
    ],
    limits: `До ${ORDER_LIMITS.files} файлів, ${ORDER_LIMITS.fileMiB} MiB кожен, ${ORDER_LIMITS.totalMiB} MiB разом і ${ORDER_LIMITS.pages} сторінок.`,
    calc: "Скільки це коштуватиме", pages: "Сторінки", copies: "Копії", format: "Формат", color: "Колір", bw: "Чорно-білий", colorful: "Кольоровий",
    sides: "Друк", single: "Однобічний", duplex: "Двобічний", binding: "Палітурка", none: "Без палітурки", comb: "Пружина", strip: "Планка",
    laminate: "Ламінування", sheets: "аркушів", total: "Орієнтовно",
    stripNote: "Ціну палітурки планкою підтвердить бібліотека.",
    estimateNote: "Орієнтовна ціна за прейскурантом 2026 (з ПДВ). Остаточну ціну підтвердить абонемент.",
    prices: "Ціни", perSide: "за сторінку", scan: "Сканування A4", combLabel: "Палітурка пружиною (до 100 сторінок)", lamLabel: "Ламінування", fullList: "Повний прейскурант (PDF)",
    more: "Інші послуги",
    links: { scanning: "Самообслуговуване сканування", reservations: "Бронювання читалень і боксів", catalogue: "Онлайн-каталог (OPAC)", loans: "Позики й реєстрація", digital: "Електронні ресурси", creo: "Creo Lab · 3D-друк" },
    contact: "Контакти", map: "Мапа",
  },
  ru: {
    title: "Библиотека",
    subtitle: "Университетская библиотека UNIZA",
    open: "Открыто", closesAt: "до", closed: "Закрыто", opensAt: "Откроется в", closedUntil: "Закрыто до",
    hours: "Часы работы", weekdays: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"], dayClosed: "закрыто",
    special: "Праздничный график",
    print: "Печать", printLead: "Отправь файл онлайн и забери распечатки на абонементе библиотеки.",
    order: "Заказать печать", orderHint: "uk.uniza.sk/tlac · официальная форма библиотеки",
    steps: [
      "Загрузи PDF, JPG, PNG или файл Office и выбери формат, цвет и одно- или двустороннюю печать.",
      "Ты получишь номер заказа. Подтверждение ещё не значит, что уже напечатано.",
      "Забери печать на абонементе, назови номер заказа и оплати на месте.",
    ],
    limits: `До ${ORDER_LIMITS.files} файлов, ${ORDER_LIMITS.fileMiB} MiB каждый, ${ORDER_LIMITS.totalMiB} MiB всего и ${ORDER_LIMITS.pages} страниц.`,
    calc: "Сколько это будет стоить", pages: "Страницы", copies: "Копии", format: "Формат", color: "Цвет", bw: "Чёрно-белая", colorful: "Цветная",
    sides: "Печать", single: "Односторонняя", duplex: "Двусторонняя", binding: "Переплёт", none: "Без переплёта", comb: "Пружина", strip: "Планка",
    laminate: "Ламинирование", sheets: "листов", total: "Примерно",
    stripNote: "Цену переплёта планкой подтвердит библиотека.",
    estimateNote: "Ориентировочная цена по прейскуранту 2026 (с НДС). Окончательную цену подтвердит абонемент.",
    prices: "Цены", perSide: "за страницу", scan: "Сканирование A4", combLabel: "Переплёт пружиной (до 100 страниц)", lamLabel: "Ламинирование", fullList: "Полный прейскурант (PDF)",
    more: "Другие услуги",
    links: { scanning: "Самостоятельное сканирование", reservations: "Бронирование читален и боксов", catalogue: "Онлайн-каталог (OPAC)", loans: "Выдача книг и регистрация", digital: "Электронные ресурсы", creo: "Creo Lab · 3D-печать" },
    contact: "Контакты", map: "Карта",
  },
} as const;

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <div className="print-field">
      <span className="print-field-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button key={option.value} type="button" role="radio" aria-checked={value === option.value} className={value === option.value ? "active" : ""} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const set = (next: number) => onChange(Math.min(max, Math.max(min, Number.isFinite(next) ? Math.round(next) : min)));
  return (
    <div className="print-field">
      <span className="print-field-label">{label}</span>
      <div className="print-stepper">
        <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label={`${label} −`}>−</button>
        <input type="number" inputMode="numeric" min={min} max={max} value={value} aria-label={label} onChange={(event) => set(Number(event.target.value))} />
        <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`${label} +`}>+</button>
      </div>
    </div>
  );
}

export default function LibraryPage() {
  const { lang } = useTranslation();
  const c = COPY[lang] ?? COPY.sk;
  const money = useMemo(() => new Intl.NumberFormat(LOCALES[lang], { style: "currency", currency: "EUR" }), [lang]);
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(LOCALES[lang], { day: "numeric", month: "long", timeZone: "UTC" }), [lang]);
  const formatDate = (iso: string) => dateFmt.format(new Date(`${iso}T12:00:00Z`));

  const [status, setStatus] = useState<LibraryStatus | null>(null);
  const [exceptions, setExceptions] = useState<ReturnType<typeof upcomingLibraryExceptions>>([]);
  useEffect(() => {
    const update = () => { const now = new Date(); setStatus(libraryStatus(now)); setExceptions(upcomingLibraryExceptions(now)); };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [pages, setPages] = useState(10);
  const [copies, setCopies] = useState(1);
  const [format, setFormat] = useState<PaperFormat>("A4");
  const [color, setColor] = useState<PrintColor>("bw");
  const [duplex, setDuplex] = useState(false);
  const [binding, setBinding] = useState<Binding>("none");
  const [laminate, setLaminate] = useState(false);
  const estimate = estimatePrintPrice({ pages, copies, format, color, duplex, binding, laminate });

  const statusText = !status ? "" : status.state === "open"
    ? `${c.open} ${c.closesAt} ${status.closesAt}`
    : status.state === "opens-later"
      ? `${c.closed} · ${c.opensAt} ${status.opensAt}`
      : status.closedUntil ? `${c.closedUntil} ${formatDate(status.closedUntil)}` : c.closed;

  const links: Array<{ href: string; label: string; icon: AppIconName }> = [
    { href: LIBRARY_URLS.reservations, label: c.links.reservations, icon: "calendar" },
    { href: LIBRARY_URLS.scanning, label: c.links.scanning, icon: "download" },
    { href: LIBRARY_URLS.catalogue, label: c.links.catalogue, icon: "search" },
    { href: LIBRARY_URLS.loans, label: c.links.loans, icon: "book" },
    { href: LIBRARY_URLS.digitalLibrary, label: c.links.digital, icon: "info" },
    { href: LIBRARY_URLS.creoLab, label: c.links.creo, icon: "star" },
  ];

  const hoursRows = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, hours: LIBRARY_WEEKLY_HOURS[day] }));

  return (
    <div className="dashboard-page dashboard-page-standard">
      <div className="top-bar page-title-row">
        <div className="top-bar-title">{c.title}</div>
        <Link prefetch={false} href="/dashboard" className="icon-button" aria-label={c.title}><AppIcon name="x" size={20} /></Link>
      </div>

      <div className="container library-page animate-slide-up">
        <section className="library-hero">
          <span className="service-icon"><AppIcon name="library" size={22} /></span>
          <div>
            <strong>{c.subtitle}</strong>
            <small>{LIBRARY_CONTACT.address}</small>
          </div>
          {status ? <span className={`library-status ${status.state === "open" ? "open" : "closed"}`} role="status">{statusText}</span> : null}
        </section>

        <section className="library-section" aria-labelledby="library-print">
          <h2 id="library-print" className="library-heading"><AppIcon name="printer" size={18} />{c.print}</h2>
          <p className="library-lead">{c.printLead}</p>
          <a className="library-order" href={LIBRARY_URLS.printOrder} target="_blank" rel="noopener noreferrer">
            <AppIcon name="printer" size={22} />
            <span><strong>{c.order}</strong><small>{c.orderHint}</small></span>
            <AppIcon name="external-link" size={17} />
          </a>
          <ol className="library-steps">{c.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <p className="library-note">{c.limits}</p>

          <div className="print-calc">
            <div className="print-calc-title">{c.calc}</div>
            <div className="print-calc-grid">
              <Stepper label={c.pages} value={pages} min={1} max={ORDER_LIMITS.pages} onChange={setPages} />
              <Stepper label={c.copies} value={copies} min={1} max={999} onChange={setCopies} />
              <Segmented label={c.format} value={format} onChange={setFormat} options={[{ value: "A4", label: "A4" }, { value: "A3", label: "A3" }]} />
              <Segmented label={c.color} value={color} onChange={setColor} options={[{ value: "bw", label: c.bw }, { value: "color", label: c.colorful }]} />
              <Segmented label={c.sides} value={duplex ? "duplex" : "single"} onChange={(value) => setDuplex(value === "duplex")} options={[{ value: "single", label: c.single }, { value: "duplex", label: c.duplex }]} />
              <Segmented label={c.binding} value={binding} onChange={setBinding} options={[{ value: "none", label: c.none }, { value: "comb", label: c.comb }, { value: "strip", label: c.strip }]} />
            </div>
            <label className="print-toggle">
              <input type="checkbox" checked={laminate} onChange={(event) => setLaminate(event.target.checked)} />
              <span>{c.laminate}</span>
            </label>
            <div className="print-total" aria-live="polite">
              <span>{c.total}<small>{estimate.sheets} {c.sheets}</small></span>
              <strong>{money.format(estimate.total)}{estimate.needsConfirmation ? " +" : ""}</strong>
            </div>
            {estimate.needsConfirmation ? <p className="library-note">{c.stripNote}</p> : null}
            <p className="library-note">{c.estimateNote}</p>
          </div>

          <div className="library-prices">
            <div className="print-calc-title">{c.prices}</div>
            <table>
              <thead><tr><th></th><th>A4</th><th>A3</th></tr></thead>
              <tbody>
                <tr><th>{c.bw} <small>{c.perSide}</small></th><td>{money.format(PRINT_PRICES.bw.A4)}</td><td>{money.format(PRINT_PRICES.bw.A3)}</td></tr>
                <tr><th>{c.colorful} <small>{c.perSide}</small></th><td>{money.format(PRINT_PRICES.color.A4)}</td><td>{money.format(PRINT_PRICES.color.A3)}</td></tr>
                <tr><th>{c.lamLabel}</th><td>{money.format(LAMINATING_PRICES.A4)}</td><td>{money.format(LAMINATING_PRICES.A3)}</td></tr>
                <tr><th>{c.combLabel}</th><td colSpan={2}>{money.format(COMB_BINDING_PRICE)}</td></tr>
                <tr><th>{c.scan}</th><td colSpan={2}>{money.format(SCAN_PRICE_A4)}</td></tr>
              </tbody>
            </table>
            <a className="text-link" href={LIBRARY_URLS.priceList} target="_blank" rel="noopener noreferrer">{c.fullList} <AppIcon name="external-link" size={13} /></a>
          </div>
        </section>

        <section className="library-section" aria-labelledby="library-hours">
          <h2 id="library-hours" className="library-heading"><AppIcon name="history" size={18} />{c.hours}</h2>
          <dl className="library-hours">
            {hoursRows.map(({ day, hours }) => (
              <div key={day}><dt>{c.weekdays[day - 1]}</dt><dd>{hours ? `${hours.open}–${hours.close}` : c.dayClosed}</dd></div>
            ))}
          </dl>
          {exceptions.length ? (
            <div className="library-exceptions">
              <strong>{c.special}</strong>
              {exceptions.map((item) => (
                <span key={item.from}>
                  {item.from === item.to ? formatDate(item.from) : `${formatDate(item.from)} – ${formatDate(item.to)}`}: {item.hours ? `${item.hours.open}–${item.hours.close}` : c.dayClosed}
                </span>
              ))}
            </div>
          ) : null}
        </section>

        <section className="library-section" aria-labelledby="library-more">
          <h2 id="library-more" className="library-heading"><AppIcon name="building" size={18} />{c.more}</h2>
          <div className="services-list">
            {links.map((link) => (
              <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" className="service-row">
                <span className="service-icon"><AppIcon name={link.icon} size={20} /></span>
                <span><strong>{link.label}</strong><small>{new URL(link.href).hostname}</small></span>
                <AppIcon name="external-link" size={17} />
              </a>
            ))}
          </div>
        </section>

        <section className="library-section" aria-labelledby="library-contact">
          <h2 id="library-contact" className="library-heading"><AppIcon name="mail" size={18} />{c.contact}</h2>
          <div className="library-contact">
            <a href={`mailto:${LIBRARY_CONTACT.email}`}><AppIcon name="mail" size={17} />{LIBRARY_CONTACT.email}</a>
            <a href={LIBRARY_CONTACT.phoneHref}><AppIcon name="phone" size={17} />{LIBRARY_CONTACT.phone}</a>
            <a href={LIBRARY_URLS.map} target="_blank" rel="noopener noreferrer"><AppIcon name="map-pin" size={17} />{c.map}</a>
          </div>
        </section>
      </div>
    </div>
  );
}
