"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { AppIcon } from "@/components/AppIcon";
import { IntegrationErrorNotice } from "@/components/IntegrationErrorNotice";
import { useTranslation, type Lang } from "@/hooks/useTranslation";
import { guessDormCampus, type DormCampus } from "@/lib/aivs-dorm";
import {
  APPLIANCE_FEES,
  APPLIANCE_PRICE_LIST_URL,
  DORM_LINKS,
  DORM_PAYMENTS,
  EMANY,
  FREE_APPLIANCES,
  LAUNDRY_FEES,
  monthlyApplianceTotal,
} from "@/lib/dorm";

const CAMPUS_KEY = "uniza:dorm-campus:v1";
const APPLIANCES_KEY = "uniza:dorm-appliances:v1";

const COPY = {
  sk: {
    title: "Internát", subtitle: "Ubytovanie, platby a spotrebiče",
    room: "Izba", block: "Blok", stay: "Ubytovanie", notAccommodated: "Vo Vzdelávaní nie je uvedené ubytovanie na tento rok.",
    prescribed: "Predpísané k", paid: "Uhradené", owe: "Zostáva doplatiť", settled: "Všetko je zaplatené", overpaid: "Preplatok",
    pay: "Platba za ubytovanie", payLead: "Iba bankovým prevodom. Suma je v políčku ROZDIEL vo Vzdelávaní.",
    campus: "Ubytovacie zariadenie", iban: "IBAN", vs: "Variabilný symbol", ks: "Konštantný symbol", ss: "Špecifický symbol", ssValue: "tvoje rodné číslo (10 číslic bez lomky)", amount: "Suma", swift: "SWIFT (zo zahraničia)",
    payNote: "Peniaze musia byť pripísané do termínu podľa zmluvy. Pri platbe v posledný deň si nechaj potvrdenie.",
    info: "Informácie k ubytovaniu (PDF)", prices: "Cenníky ubytovania",
    appliances: "Elektrospotrebiče", appliancesLead: "Vlastné spotrebiče sa nahlasujú na internáte a platia mesačne cez eMANY.",
    perMonth: "/ mes.", yourTotal: "Tvoje spotrebiče spolu", free: "Zadarmo", freeList: "fén, žehlička na vlasy, holiaci strojček, budík, nabíjačka, žehlička z recepcie",
    laundry: "Práčovňa (blok DG)", wash: "pranie", dry: "sušenie",
    payEmany: "Zaplatiť v eMANY", payEmanyHint: "emany.uniza.sk · prihlásenie LDAP účtom", topUp: "Dobiť eMANY kartou", topUpHint: "Platobná brána, peniaze sú hneď na účte",
    topUpBank: "Dobitie prevodom (2 dni)", vsPersonal: "tvoje osobné číslo",
    priceListNote: "Podľa cenníka č. 359 UZ Veľký Diel (od 1. 9. 2024). Hliny môžu mať iné ceny.", priceListLink: "Cenník spotrebičov (PDF)",
    microwave: "len v blokoch bez kuchynky",
    more: "Ďalšie", portal: "Internátny portál iklub.sk", internet: "Registrácia internetu na internáte", aivs: "Ubytovanie vo Vzdelávaní",
    contact: "Ubytovacie oddelenie", points: "Body pri prideľovaní", allocation: { vd: "Pridelené ubytovanie: Veľký Diel", hliny: "Pridelené ubytovanie: Hliny", none: "Ubytovanie na ďalší rok zatiaľ nie je pridelené" },
    names: { fridge: "Chladnička do 120 l", computer: "Počítačová zostava", coffee: "Kávovar", tv: "TV / monitor", microwave: "Mikrovlnná rúra", multicooker: "Multifunkčný hrniec", kettle: "Rýchlovarná kanvica", toaster: "Hriankovač", blender: "Mixér" },
  },
  en: {
    title: "Dormitory", subtitle: "Accommodation, payments and appliances",
    room: "Room", block: "Block", stay: "Stay", notAccommodated: "Vzdelávanie shows no accommodation for this year.",
    prescribed: "Charged up to", paid: "Paid", owe: "Left to pay", settled: "Everything is paid", overpaid: "Overpaid",
    pay: "Paying for accommodation", payLead: "Bank transfer only. The amount is the ROZDIEL field in Vzdelávanie.",
    campus: "Dormitory", iban: "IBAN", vs: "Variable symbol", ks: "Constant symbol", ss: "Specific symbol", ssValue: "your birth number (10 digits, no slash)", amount: "Amount", swift: "SWIFT (from abroad)",
    payNote: "The money must arrive by the date in your contract. Keep the receipt if you pay on the last day.",
    info: "Accommodation information (PDF)", prices: "Accommodation price lists",
    appliances: "Electrical appliances", appliancesLead: "Your own appliances are registered at the dormitory and paid monthly in eMANY.",
    perMonth: "/ mo", yourTotal: "Your appliances in total", free: "Free", freeList: "hair dryer or straightener, shaver, alarm clock, charger, iron from reception",
    laundry: "Laundry (block DG)", wash: "wash", dry: "dryer",
    payEmany: "Pay in eMANY", payEmanyHint: "emany.uniza.sk · sign in with your LDAP account", topUp: "Top up eMANY by card", topUpHint: "Payment gateway, money arrives at once",
    topUpBank: "Top up by transfer (2 days)", vsPersonal: "your personal number",
    priceListNote: "From price list No. 359 of UZ Veľký Diel (since 1 Sep 2024). Hliny prices may differ.", priceListLink: "Appliance price list (PDF)",
    microwave: "only in blocks without a kitchenette",
    more: "More", portal: "Dormitory portal iklub.sk", internet: "Dormitory internet registration", aivs: "Accommodation in Vzdelávanie",
    contact: "Accommodation office", points: "Allocation points", allocation: { vd: "Allocated: Veľký Diel", hliny: "Allocated: Hliny", none: "Next year's accommodation is not allocated yet" },
    names: { fridge: "Fridge up to 120 l", computer: "Computer set", coffee: "Coffee maker", tv: "TV / monitor", microwave: "Microwave", multicooker: "Multicooker", kettle: "Electric kettle", toaster: "Toaster", blender: "Blender" },
  },
  uk: {
    title: "Гуртожиток", subtitle: "Проживання, оплата й електроприлади",
    room: "Кімната", block: "Блок", stay: "Проживання", notAccommodated: "У Vzdelávanie немає поселення на цей рік.",
    prescribed: "Нараховано до", paid: "Сплачено", owe: "Залишилось доплатити", settled: "Усе сплачено", overpaid: "Переплата",
    pay: "Оплата проживання", payLead: "Лише банківським переказом. Сума — у полі ROZDIEL у Vzdelávanie.",
    campus: "Гуртожиток", iban: "IBAN", vs: "Варіабельний символ", ks: "Константний символ", ss: "Специфічний символ", ssValue: "твій rodné číslo (10 цифр без скісної риски)", amount: "Сума", swift: "SWIFT (з-за кордону)",
    payNote: "Гроші мають надійти до дати з договору. Якщо платиш в останній день, збережи квитанцію.",
    info: "Інформація про поселення (PDF)", prices: "Ціни на проживання",
    appliances: "Електроприлади", appliancesLead: "Власні прилади реєструють у гуртожитку й оплачують щомісяця через eMANY.",
    perMonth: "/ міс.", yourTotal: "Твої прилади разом", free: "Безкоштовно", freeList: "фен, випрямляч, бритва, будильник, зарядка, праска з рецепції",
    laundry: "Пральня (блок DG)", wash: "прання", dry: "сушіння",
    payEmany: "Оплатити в eMANY", payEmanyHint: "emany.uniza.sk · вхід через LDAP-акаунт", topUp: "Поповнити eMANY карткою", topUpHint: "Платіжний шлюз, гроші надходять одразу",
    topUpBank: "Поповнення переказом (2 дні)", vsPersonal: "твій особовий номер",
    priceListNote: "За прейскурантом № 359 UZ Veľký Diel (з 1.09.2024). На Hliny ціни можуть відрізнятися.", priceListLink: "Ціни на прилади (PDF)",
    microwave: "лише в блоках без кухні",
    more: "Інше", portal: "Портал гуртожитків iklub.sk", internet: "Реєстрація інтернету в гуртожитку", aivs: "Ubytovanie у Vzdelávanie",
    contact: "Відділ поселення", points: "Бали при розподілі", allocation: { vd: "Поселення: Veľký Diel", hliny: "Поселення: Hliny", none: "Поселення на наступний рік ще не призначено" },
    names: { fridge: "Холодильник до 120 л", computer: "Комп’ютер", coffee: "Кавоварка", tv: "Телевізор / монітор", microwave: "Мікрохвильовка", multicooker: "Мультиварка", kettle: "Електрочайник", toaster: "Тостер", blender: "Блендер" },
  },
  ru: {
    title: "Общежитие", subtitle: "Проживание, оплата и электроприборы",
    room: "Комната", block: "Блок", stay: "Проживание", notAccommodated: "В Vzdelávanie нет заселения на этот год.",
    prescribed: "Начислено до", paid: "Оплачено", owe: "Осталось доплатить", settled: "Всё оплачено", overpaid: "Переплата",
    pay: "Оплата проживания", payLead: "Только банковским переводом. Сумма — в поле ROZDIEL в Vzdelávanie.",
    campus: "Общежитие", iban: "IBAN", vs: "Вариабельный символ", ks: "Константный символ", ss: "Специфический символ", ssValue: "твой rodné číslo (10 цифр без косой черты)", amount: "Сумма", swift: "SWIFT (из-за границы)",
    payNote: "Деньги должны прийти до даты из договора. Если платишь в последний день, сохрани квитанцию.",
    info: "Информация о заселении (PDF)", prices: "Цены на проживание",
    appliances: "Электроприборы", appliancesLead: "Свои приборы регистрируют в общежитии и оплачивают каждый месяц через eMANY.",
    perMonth: "/ мес.", yourTotal: "Твои приборы вместе", free: "Бесплатно", freeList: "фен, утюжок для волос, бритва, будильник, зарядка, утюг с рецепции",
    laundry: "Прачечная (блок DG)", wash: "стирка", dry: "сушка",
    payEmany: "Оплатить в eMANY", payEmanyHint: "emany.uniza.sk · вход через LDAP-аккаунт", topUp: "Пополнить eMANY картой", topUpHint: "Платёжный шлюз, деньги приходят сразу",
    topUpBank: "Пополнение переводом (2 дня)", vsPersonal: "твой личный номер",
    priceListNote: "По прейскуранту № 359 UZ Veľký Diel (с 1.09.2024). На Hliny цены могут отличаться.", priceListLink: "Цены на приборы (PDF)",
    microwave: "только в блоках без кухни",
    more: "Ещё", portal: "Портал общежитий iklub.sk", internet: "Регистрация интернета в общежитии", aivs: "Ubytovanie в Vzdelávanie",
    contact: "Отдел заселения", points: "Баллы при распределении", allocation: { vd: "Заселение: Veľký Diel", hliny: "Заселение: Hliny", none: "Заселение на следующий год ещё не назначено" },
    names: { fridge: "Холодильник до 120 л", computer: "Компьютер", coffee: "Кофеварка", tv: "Телевизор / монитор", microwave: "Микроволновка", multicooker: "Мультиварка", kettle: "Электрочайник", toaster: "Тостер", blender: "Блендер" },
  },
} satisfies Record<Lang, unknown>;

const LOCALES: Record<Lang, string> = { sk: "sk-SK", en: "en-GB", uk: "uk-UA", ru: "ru-RU" };

function CopyRow({ label, value, copyValue, copiedLabel, copyLabel }: { label: string; value: string; copyValue?: string; copiedLabel: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyValue ?? value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_600);
    } catch { /* clipboard blocked */ }
  };
  return (
    <div className="dorm-copy-row">
      <dt>{label}</dt>
      <dd>
        <span>{value}</span>
        {copyValue !== "" ? <button type="button" className="text-action" onClick={copy} aria-label={`${copyLabel}: ${label}`}>{copied ? copiedLabel : copyLabel}</button> : null}
      </dd>
    </div>
  );
}

export default function DormPage() {
  const { t, lang } = useTranslation();
  const c = COPY[lang];
  const money = new Intl.NumberFormat(LOCALES[lang], { style: "currency", currency: "EUR" });
  const { data, error, isLoading, mutate } = useSWR("uniza_dorm", async () => (await import("@/lib/scraper")).getDormInfo(), { dedupingInterval: 10 * 60 * 1000, revalidateOnFocus: false });
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<unknown>(null);
  const [campusChoice, setCampusChoice] = useState<DormCampus | null>(null);
  const [appliances, setAppliances] = useState<string[]>([]);

  useEffect(() => {
    // Preferences are only readable after hydration.
    try {
      const storedCampus = window.localStorage.getItem(CAMPUS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (storedCampus === "vd" || storedCampus === "hliny") setCampusChoice(storedCampus);
      const storedAppliances = JSON.parse(window.localStorage.getItem(APPLIANCES_KEY) || "[]");
      if (Array.isArray(storedAppliances)) setAppliances(storedAppliances.filter((id) => APPLIANCE_FEES.some((fee) => fee.id === id)));
    } catch { /* storage unavailable */ }
  }, []);

  const campus: DormCampus = campusChoice ?? guessDormCampus(data) ?? "vd";
  const payment = DORM_PAYMENTS[campus];
  const owed = data?.difference ?? null;

  const chooseCampus = (value: DormCampus) => {
    setCampusChoice(value);
    try { window.localStorage.setItem(CAMPUS_KEY, value); } catch { /* ignore */ }
  };
  const toggleAppliance = (id: string) => {
    setAppliances((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      try { window.localStorage.setItem(APPLIANCES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await mutate(async () => (await import("@/lib/scraper")).getDormInfo(true), { revalidate: false });
      setRefreshError(null);
    } catch (failure) { setRefreshError(failure); } finally { setRefreshing(false); }
  };

  const copyProps = { copyLabel: t("common_copy") as string, copiedLabel: t("common_copied") as string };

  return (
    <div className="dashboard-page dashboard-page-standard">
      <div className="top-bar page-title-row">
        <div className="top-bar-title">{c.title}</div>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" className="icon-button" onClick={refresh} disabled={refreshing} aria-label={t("common_refresh") as string}><AppIcon name="refresh" size={20} className={refreshing ? "spin" : ""} /></button>
          <Link prefetch={false} href="/dashboard/services" className="icon-button" aria-label={t("common_back") as string}><AppIcon name="x" size={20} /></Link>
        </div>
      </div>

      <div className="container library-page animate-slide-up">
        <IntegrationErrorNotice error={error || refreshError} hasData={Boolean(data)} retry={() => void refresh()} />

        <section className="library-hero">
          <span className="service-icon"><AppIcon name="home" size={22} /></span>
          <div>
            {isLoading && !data ? <strong className="skeleton" style={{ minHeight: 18 }} /> : data?.accommodated ? (
              <>
                <strong>{c.block} {data.block} · {c.room} {data.room}</strong>
                <small>{payment.name} · {c.stay} {data.from} – {data.to}</small>
              </>
            ) : (
              <>
                <strong>{c.subtitle}</strong>
                <small>{data ? c.notAccommodated : payment.name}</small>
              </>
            )}
          </div>
          {owed !== null ? (
            <span className={`library-status ${owed > 0 ? "closed" : "open"}`} role="status">
              {owed > 0 ? `${c.owe}: ${money.format(owed)}` : owed < 0 ? `${c.overpaid}: ${money.format(-owed)}` : c.settled}
            </span>
          ) : null}
        </section>

        {data?.accommodated && data.prescribed !== null ? (
          <dl className="dorm-balance">
            <div><dt>{c.prescribed} {data.dueDate}</dt><dd>{money.format(data.prescribed)}</dd></div>
            <div><dt>{c.paid}</dt><dd>{data.paid !== null ? money.format(data.paid) : "—"}</dd></div>
            <div className={owed && owed > 0 ? "owed" : ""}><dt>ROZDIEL</dt><dd>{owed !== null ? money.format(owed) : "—"}</dd></div>
          </dl>
        ) : null}

        {data?.allocation ? <p className="library-note">{c.allocation[data.allocation]}{data.points.length ? ` · ${c.points}: ${data.points.map((item) => `${item.label} ${item.value}`).join(", ")}` : ""}</p> : null}

        <section className="library-section" aria-labelledby="dorm-pay">
          <h2 id="dorm-pay" className="library-heading"><AppIcon name="send" size={18} />{c.pay}</h2>
          <p className="library-lead">{c.payLead}</p>
          <div className="segmented" role="group" aria-label={c.campus} style={{ marginBottom: 12 }}>
            {(["vd", "hliny"] as const).map((value) => (
              <button key={value} type="button" className={campus === value ? "active" : ""} aria-pressed={campus === value} onClick={() => chooseCampus(value)}>{DORM_PAYMENTS[value].name}</button>
            ))}
          </div>
          <dl className="dorm-copy library-prices">
            {owed !== null && owed > 0 ? <CopyRow label={c.amount} value={money.format(owed)} copyValue={owed.toFixed(2)} {...copyProps} /> : null}
            <CopyRow label={c.iban} value={payment.iban} copyValue={payment.iban.replace(/\s/g, "")} {...copyProps} />
            <CopyRow label={c.vs} value={payment.variableSymbol} {...copyProps} />
            <CopyRow label={c.ks} value={payment.constantSymbol} {...copyProps} />
            <CopyRow label={c.ss} value={c.ssValue} copyValue="" {...copyProps} />
            <CopyRow label={c.swift} value={payment.swift} {...copyProps} />
          </dl>
          <p className="library-note">{c.payNote}</p>
          <div className="services-list">
            <a href={payment.infoUrl} target="_blank" rel="noopener noreferrer" className="service-row"><span className="service-icon"><AppIcon name="info" size={20} /></span><span><strong>{c.info}</strong><small>iklub.sk</small></span><AppIcon name="external-link" size={17} /></a>
            <a href={payment.priceListUrl} target="_blank" rel="noopener noreferrer" className="service-row"><span className="service-icon"><AppIcon name="clipboard" size={20} /></span><span><strong>{c.prices}</strong><small>iklub.sk</small></span><AppIcon name="external-link" size={17} /></a>
          </div>
        </section>

        <section className="library-section" aria-labelledby="dorm-appliances">
          <h2 id="dorm-appliances" className="library-heading"><AppIcon name="star" size={18} />{c.appliances}</h2>
          <p className="library-lead">{c.appliancesLead}</p>
          <div className="print-calc">
            <div className="dorm-appliances">
              {APPLIANCE_FEES.map((fee) => (
                <label key={fee.id} className="print-toggle">
                  <input type="checkbox" checked={appliances.includes(fee.id)} onChange={() => toggleAppliance(fee.id)} />
                  <span>{c.names[fee.id as keyof typeof c.names]}{fee.note ? <small> · {c.microwave}</small> : null}</span>
                  <em>{money.format(fee.monthly)} {c.perMonth}</em>
                </label>
              ))}
            </div>
            <div className="print-total" aria-live="polite">
              <span>{c.yourTotal}<small>{c.free}: {c.freeList} ({FREE_APPLIANCES.length})</small></span>
              <strong>{money.format(monthlyApplianceTotal(appliances))}</strong>
            </div>
            <p className="library-note">{c.laundry}: {c.wash} {money.format(LAUNDRY_FEES.wash)}, {c.dry} {money.format(LAUNDRY_FEES.dry)} / {LAUNDRY_FEES.dryMinutes} min</p>
            <p className="library-note">{c.priceListNote} <a href={APPLIANCE_PRICE_LIST_URL} target="_blank" rel="noopener noreferrer">{c.priceListLink}</a></p>
          </div>
          <a className="library-order" href={EMANY.login} target="_blank" rel="noopener noreferrer" style={{ marginTop: 14 }}>
            <AppIcon name="lock" size={22} />
            <span><strong>{c.payEmany}</strong><small>{c.payEmanyHint}</small></span>
            <AppIcon name="external-link" size={17} />
          </a>
          <div className="services-list">
            <a href={EMANY.cardTopUp} target="_blank" rel="noopener noreferrer" className="service-row"><span className="service-icon"><AppIcon name="send" size={20} /></span><span><strong>{c.topUp}</strong><small>{c.topUpHint}</small></span><AppIcon name="external-link" size={17} /></a>
          </div>
          <dl className="dorm-copy library-prices">
            <div className="print-calc-title">{c.topUpBank}</div>
            <CopyRow label={c.iban} value={EMANY.iban} copyValue={EMANY.iban.replace(/\s/g, "")} {...copyProps} />
            <CopyRow label={c.vs} value={c.vsPersonal} copyValue="" {...copyProps} />
            <CopyRow label={c.ks} value={EMANY.constantSymbol} {...copyProps} />
          </dl>
        </section>

        <section className="library-section" aria-labelledby="dorm-more">
          <h2 id="dorm-more" className="library-heading"><AppIcon name="building" size={18} />{c.more}</h2>
          <div className="services-list">
            <a href={DORM_LINKS.aivs} target="_blank" rel="noopener noreferrer" className="service-row"><span className="service-icon"><AppIcon name="book" size={20} /></span><span><strong>{c.aivs}</strong><small>vzdelavanie.uniza.sk</small></span><AppIcon name="external-link" size={17} /></a>
            <a href={DORM_LINKS.portal} target="_blank" rel="noopener noreferrer" className="service-row"><span className="service-icon"><AppIcon name="home" size={20} /></span><span><strong>{c.portal}</strong><small>iklub.sk</small></span><AppIcon name="external-link" size={17} /></a>
            <a href={DORM_LINKS.internet} target="_blank" rel="noopener noreferrer" className="service-row"><span className="service-icon"><AppIcon name="info" size={20} /></span><span><strong>{c.internet}</strong><small>iklub.sk</small></span><AppIcon name="external-link" size={17} /></a>
          </div>
        </section>

        <section className="library-section" aria-labelledby="dorm-contact">
          <h2 id="dorm-contact" className="library-heading"><AppIcon name="phone" size={18} />{c.contact} · {payment.name}</h2>
          <div className="library-contact">
            <a href={`mailto:${payment.contact.email}`}><AppIcon name="mail" size={17} />{payment.contact.name}</a>
            <a href={payment.contact.phoneHref}><AppIcon name="phone" size={17} />{payment.contact.phone}</a>
          </div>
        </section>
      </div>
    </div>
  );
}
