// Tablica planowania: zlecenia i leady ułożone w tygodniach. Czyste funkcje, pokryte testami.
import { dodajDni } from './kwoty';
import { podpowiedzDni } from './obliczenia';
import type { Zlecenie } from './typy';

/** Tydzień = jego poniedziałek w formacie „RRRR-MM-DD”. Porządek tekstowy jest chronologiczny. */
export type Tydzien = string;
export type Pewnosc = 'pewne' | 'prawdopodobne' | 'lead';

export const PEWNOSCI: { w: Pewnosc; e: string; opis: string }[] = [
  { w: 'pewne', e: 'Pewne', opis: 'Klepnięte, zaakceptowane' },
  { w: 'prawdopodobne', e: 'Prawdopodobne', opis: 'Ustalone orientacyjnie, czekamy na coś' },
  { w: 'lead', e: 'Lead', opis: 'Wisi w powietrzu, bez decyzji' },
];

const MIES_DOP = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const MIES_MIAN = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const MIES_KR = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];

interface Dzien { r: number; m: number; d: number }
/** Poprawna data kalendarzowa „RRRR-MM-DD” (odrzuca np. 2027-02-30). */
function dzien(iso: string | null | undefined): Dzien | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return null;
  const r = Number(m[1]), mm = Number(m[2]), d = Number(m[3]);
  const t = new Date(Date.UTC(r, mm - 1, d));
  return t.getUTCFullYear() === r && t.getUTCMonth() === mm - 1 && t.getUTCDate() === d ? { r, m: mm, d } : null;
}
const utc = (x: Dzien) => Date.UTC(x.r, x.m - 1, x.d);
const dzienTygodnia = (x: Dzien) => (new Date(utc(x)).getUTCDay() + 6) % 7; // 0 = poniedziałek

/** Poniedziałek tygodnia, w którym leży data (zła data → null). */
export function tydzienZDaty(iso: string | null | undefined): Tydzien | null {
  const x = dzien(iso);
  return x ? dodajDni(`${iso!.slice(0, 10)}`, -dzienTygodnia(x)) : null;
}
export const biezacyTydzien = (dzisIso: string): Tydzien => tydzienZDaty(dzisIso) ?? '1970-01-05';
/** Poprawny tydzień (data, która jest poniedziałkiem) albo null. */
export function parsujTydzien(t: string | null | undefined): Tydzien | null {
  const x = dzien(t);
  return x && dzienTygodnia(x) === 0 ? t!.slice(0, 10) : null;
}
export const przesunTydzien = (t: Tydzien, ile: number): Tydzien => (parsujTydzien(t) ? dodajDni(t, 7 * ile) : t);
export const tygodnieOd = (od: Tydzien, ile: number): Tydzien[] => Array.from({ length: Math.max(0, ile) }, (_, i) => przesunTydzien(od, i));

/** Numer tygodnia ISO (tydzień z 4 stycznia to tydzień 1). */
export function numerTygodnia(t: Tydzien): number {
  const x = dzien(t);
  if (!x) return 0;
  const czwartek = utc(x) + 3 * 86400000;
  const rok = new Date(czwartek).getUTCFullYear();
  const pierwszy = Date.UTC(rok, 0, 1);
  return Math.floor((czwartek - pierwszy) / 86400000 / 7) + 1;
}

export interface EtykietaTygodnia { zakres: string; pelna: string; numer: number; /** „RRRR-MM” miesiąca, w którym leży czwartek (do grupowania kolumn). */ miesiac: string; miesiacNazwa: string }
export function etykietaTygodnia(t: Tydzien): EtykietaTygodnia {
  const a = dzien(t);
  if (!a) return { zakres: '', pelna: '', numer: 0, miesiac: '', miesiacNazwa: '' };
  const koniec = dzien(dodajDni(t, 6))!;
  const czw = dzien(dodajDni(t, 3))!;
  const ten = a.m === koniec.m;
  return {
    zakres: ten ? `${a.d}–${koniec.d} ${MIES_KR[a.m - 1]}` : `${a.d} ${MIES_KR[a.m - 1]} – ${koniec.d} ${MIES_KR[koniec.m - 1]}`,
    pelna: ten ? `${a.d}–${koniec.d} ${MIES_DOP[a.m - 1]} ${koniec.r}` : `${a.d} ${MIES_DOP[a.m - 1]}${a.r !== koniec.r ? ' ' + a.r : ''} – ${koniec.d} ${MIES_DOP[koniec.m - 1]} ${koniec.r}`,
    numer: numerTygodnia(t),
    miesiac: `${czw.r}-${String(czw.m).padStart(2, '0')}`, miesiacNazwa: `${MIES_MIAN[czw.m - 1]} ${czw.r}`,
  };
}

/** Dni robocze (pon–pt) od–do włącznie. */
export function dniRobocze(od: string | null | undefined, doo: string | null | undefined): number {
  const a = dzien(od), b = dzien(doo);
  if (!a || !b || utc(b) < utc(a)) return 0;
  let n = 0;
  for (let t = utc(a), i = 0; t <= utc(b) && i < 800; t += 86400000, i++) { const dt = new Date(t).getUTCDay(); if (dt !== 0 && dt !== 6) n++; }
  return n;
}

/** Gdzie leży zlecenie na osi: wybrany tydzień → tydzień daty startu → bez terminu (null). Pusty tekst = świadomie bez terminu. */
export function tydzienZlecenia(z: Pick<Zlecenie, 'planTydzien' | 'dataStart'>): Tydzien | null {
  if (z.planTydzien === '') return null;
  return parsujTydzien(z.planTydzien) ?? tydzienZDaty(z.dataStart);
}

export function pewnoscZlecenia(z: Pick<Zlecenie, 'status' | 'pewnosc'>): Pewnosc {
  if (z.status !== 'Oferta') return 'pewne';
  return z.pewnosc === 'prawdopodobne' ? 'prawdopodobne' : 'lead';
}

/** Zmiana pewności: „pewne” = zaakceptowane (i wspólnik w ekipie), niższa pewność cofa zaakceptowane do oferty. */
export function zmianaPewnosci(z: Pick<Zlecenie, 'status' | 'pewnosc' | 'ekipa'>, p: Pewnosc): Partial<Zlecenie> {
  if (z.status === 'W realizacji' || z.status === 'Zakończone') return {};
  if (p === 'pewne') {
    const ekipa = z.ekipa?.includes('wspolnik') ? z.ekipa : ['wlasciciel' as const, 'wspolnik' as const];
    return { status: 'Zaakceptowane', pewnosc: null, ekipa };
  }
  return { status: 'Oferta', pewnosc: p };
}

/** Czas pracy w dniach roboczych: wpisany ręcznie, potem z dat zlecenia, a bez tego podpowiedź z powierzchni i schodów. */
export function dniPlanu(z: Pick<Zlecenie, 'planDni' | 'm2' | 'stopnie' | 'dataStart' | 'dataKoniec'>): number {
  if (z.planDni != null && z.planDni >= 0) return z.planDni;
  const zDat = dniRobocze(z.dataStart, z.dataKoniec);
  if (zDat > 0) return zDat;
  return z.m2 || z.stopnie ? podpowiedzDni(z.m2 ?? 0, z.stopnie ?? 0) : 0;
}

/**
 * Gdy zlecenie ma datę startu i końca, praca rozkłada się wg tych dat (dni robocze w każdym tygodniu).
 * Zwraca null, jeśli dat brak, są odwrócone albo nie obejmują dnia roboczego.
 */
export function rozkladZDat(z: Pick<Zlecenie, 'dataStart' | 'dataKoniec'>): number[] | null {
  const a = dzien(z.dataStart) ? z.dataStart!.slice(0, 10) : null, b = dzien(z.dataKoniec) ? z.dataKoniec!.slice(0, 10) : null;
  if (!a || !b || b < a) return null;
  const poczatek = tydzienZDaty(a)!, koniec = tydzienZDaty(b)!;
  const wynik: number[] = [];
  for (let t = poczatek, i = 0; t <= koniec && i < 80; t = przesunTydzien(t, 1), i++) {
    const niedziela = dodajDni(t, 6);
    wynik.push(dniRobocze(a > t ? a : t, b < niedziela ? b : niedziela));
  }
  return wynik.some((x) => x > 0) ? wynik : null;
}

/** Rozkłada pracę na kolejne tygodnie: 12 dni przy 5 dniach w tygodniu → [5, 5, 2]. */
export function rozlozDni(dni: number, pojemnosc: number): number[] {
  if (!(dni > 0)) return [0];
  if (!(pojemnosc > 0)) return [dni];
  const wynik: number[] = [];
  for (let zostalo = dni; zostalo > 1e-9; zostalo -= pojemnosc) wynik.push(Math.round(Math.min(pojemnosc, zostalo) * 100) / 100);
  return wynik;
}

export interface Obciazenie { pewne: number; prawdopodobne: number; leady: number; razem: number }
const puste = (): Obciazenie => ({ pewne: 0, prawdopodobne: 0, leady: 0, razem: 0 });

export interface Ciag { zlecenie: Zlecenie; /** dni pracy w tym tygodniu */ dni: number; /** który to tydzień pracy (2 = drugi) */ nr: number; z: number }
export interface Kolumna { tydzien: Tydzien; zlecenia: Zlecenie[]; ciagi: Ciag[]; obciazenie: Obciazenie }
export interface UlozeniePlanu {
  /** Zlecenia bez terminu (leady i niezaplanowane). */
  bez: Zlecenie[];
  /** Zlecenia, których termin w całości minął, a nie są zakończone. */
  zalegle: Zlecenie[];
  kolumny: Kolumna[];
}

const WAGA: Record<Pewnosc, number> = { pewne: 0, prawdopodobne: 1, lead: 2 };
function porzadek(a: Zlecenie, b: Zlecenie): number {
  return WAGA[pewnoscZlecenia(a)] - WAGA[pewnoscZlecenia(b)]
    || (a.dataStart ?? '9999').localeCompare(b.dataStart ?? '9999')
    || (a.klient || '').localeCompare(b.klient || '', 'pl')
    || a.id.localeCompare(b.id);
}

/**
 * Układa zlecenia na osi od tygodnia `od`, `ile` kolumn (oś rozszerza się, żeby nic w przyszłości nie zginęło).
 * Praca dłuższa niż `pojemnosc` dni zajmuje kolejne tygodnie (ciągi) i obciąża je odpowiednio.
 * Zakończone i usunięte nie biorą udziału w planie.
 */
export function ulozNaOsi(zlecenia: Zlecenie[], od: Tydzien, ile: number, pojemnosc: number): UlozeniePlanu {
  const aktywne = zlecenia.filter((z) => !z.usuniety && z.status !== 'Zakończone');
  const wynik: UlozeniePlanu = { bez: [], zalegle: [], kolumny: [] };
  const prace = aktywne.map((z) => {
    const start = tydzienZlecenia(z);
    // praca z prawdziwymi datami rozkłada się wg nich, chyba że ktoś przesunął ją na planie w inny tydzień
    const zDat = start && start === tydzienZDaty(z.dataStart) ? rozkladZDat(z) : null;
    const kawalki = zDat ?? rozlozDni(dniPlanu(z), pojemnosc);
    return { z, start, kawalki, koniec: start ? przesunTydzien(start, kawalki.length - 1) : null };
  });
  let ostatni = przesunTydzien(od, Math.max(1, ile) - 1);
  for (const p of prace) if (p.koniec && p.koniec > ostatni) ostatni = p.koniec;
  const mapa = new Map<Tydzien, Kolumna>();
  for (let t = od; t <= ostatni; t = przesunTydzien(t, 1)) mapa.set(t, { tydzien: t, zlecenia: [], ciagi: [], obciazenie: puste() });
  for (const { z, start, kawalki, koniec } of prace) {
    if (!start || !koniec) { wynik.bez.push(z); continue; }
    if (koniec < od) { wynik.zalegle.push(z); continue; }
    const pewnosc = pewnoscZlecenia(z);
    kawalki.forEach((dni, i) => {
      const k = mapa.get(przesunTydzien(start, i));
      if (!k) return; // tydzień sprzed osi
      if (i === 0) k.zlecenia.push(z); else k.ciagi.push({ zlecenie: z, dni, nr: i + 1, z: kawalki.length });
      if (pewnosc === 'lead') k.obciazenie.leady += dni; else k.obciazenie[pewnosc] += dni;
    });
  }
  wynik.bez.sort(porzadek); wynik.zalegle.sort(porzadek);
  wynik.kolumny = [...mapa.values()].map((k) => {
    k.zlecenia.sort(porzadek); k.ciagi.sort((a, b) => porzadek(a.zlecenie, b.zlecenie));
    k.obciazenie.razem = k.obciazenie.pewne + k.obciazenie.prawdopodobne;
    return k;
  });
  return wynik;
}
