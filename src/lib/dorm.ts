import type { DormCampus } from "@/lib/aivs-dorm";

/**
 * Official payment details and fees for the UNIZA dormitories.
 * Sources (check every September, when the new contracts are published):
 * - iklub.sk "Informácie k ubytovaniu študentov" for UZ Veľký Diel (26-27) and UZ Hliny V.
 * - iklub.sk Cenník č. 359 – Spotrebiče (UZ VD, valid from 1.9.2024)
 * - menza.uniza.sk/dobijaniestudenskejkarty (eMANY top-up)
 */
export const DORM_SOURCES_CHECKED = "2026-12-18";

export type DormPaymentDetails = {
  name: string;
  iban: string;
  variableSymbol: string;
  constantSymbol: string;
  swift: string;
  infoUrl: string;
  priceListUrl: string;
  contact: { name: string; phone: string; phoneHref: string; email: string };
};

export const DORM_PAYMENTS: Record<DormCampus, DormPaymentDetails> = {
  vd: {
    name: "UZ Veľký Diel",
    iban: "SK45 8180 0000 0070 0028 2855",
    variableSymbol: "01593",
    constantSymbol: "0308",
    swift: "SPSRSKBA",
    infoUrl: "https://iklub.iklub.sk/download/UZ%20VD/Inform%C3%A1cie%20k%20ubytovaniu%20%C5%A1tudentov%2026-27%20UZVD.pdf",
    priceListUrl: "https://iklub.iklub.sk/?q=ubytko&kam=266",
    contact: { name: "Renáta Šoková", phone: "+421 41 513 1471", phoneHref: "tel:+421415131471", email: "renata.sokova@uniza.sk" },
  },
  hliny: {
    name: "UZ Hliny V",
    iban: "SK67 8180 0000 0070 0028 2847",
    variableSymbol: "150001",
    constantSymbol: "0308",
    swift: "SPSRSKBA",
    infoUrl: "https://iklub.iklub.sk/download/UZ%20Hliny/Inform%C3%A1cie%20k%20ubytovaniu%20%C5%A1tudentov.pdf",
    priceListUrl: "https://iklub.iklub.sk/?q=ubytko&kam=182",
    contact: { name: "Anna Kačiaková", phone: "+421 41 513 1476", phoneHref: "tel:+421415131476", email: "anna.kaciakova@uniza.sk" },
  },
};

export type ApplianceFee = { id: string; monthly: number; note?: "no-kitchenette" };

/** Monthly fee per registered appliance, UZ Veľký Diel price list No. 359. */
export const APPLIANCE_FEES: ApplianceFee[] = [
  { id: "fridge", monthly: 3.4 },
  { id: "computer", monthly: 3.7 },
  { id: "coffee", monthly: 2.3 },
  { id: "tv", monthly: 2.0 },
  { id: "microwave", monthly: 2.0, note: "no-kitchenette" },
  { id: "multicooker", monthly: 2.0 },
  { id: "kettle", monthly: 1.5 },
  { id: "toaster", monthly: 1.5 },
  { id: "blender", monthly: 1.0 },
];

export const FREE_APPLIANCES = ["hairdryer", "shaver", "clock", "charger", "iron"] as const;

export const LAUNDRY_FEES = { wash: 3.0, dry: 1.0, dryMinutes: 15 } as const;

export const APPLIANCE_PRICE_LIST_URL =
  "https://iklub.iklub.sk//download/UZ%20VD/Cenn%C3%ADk%20%C4%8D.359%20-%20Spotrebi%C4%8De%20-%20NOV%C3%9D%20od%201.9.2024.pdf";

export const EMANY = {
  url: "https://emany.uniza.sk/",
  login: "https://emany.uniza.sk/login.php",
  cardTopUp: "https://emany.uniza.sk/viamo/",
  topUpInfo: "https://menza.uniza.sk/dobijaniestudenskejkarty",
  iban: "SK28 8180 0000 0070 0062 2370",
  constantSymbol: "0308",
} as const;

export const DORM_LINKS = {
  portal: "https://iklub.iklub.sk/",
  internet: "https://iklub.iklub.sk/?q=ik",
  aivs: "https://vzdelavanie.uniza.sk/vzdelavanie/ubytovanie.php",
} as const;

export function monthlyApplianceTotal(selected: Iterable<string>): number {
  const ids = new Set(selected);
  const cents = APPLIANCE_FEES.filter((fee) => ids.has(fee.id)).reduce((sum, fee) => sum + Math.round(fee.monthly * 100), 0);
  return cents / 100;
}
