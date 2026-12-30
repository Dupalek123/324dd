// Plan: tygodnie podzielone na dni, a w nich kolorowe bloki. Czyste funkcje, pokryte testami.
// Blok to zlecenie (realizacja u klienta; daty = dataStart/dataKoniec) albo zadanie z terminem (pomiar, spotkanie, wolne…).
import { dodajDni } from './kwoty';
import { podpowiedzDni } from './obliczenia';
import type { RodzajBloku, Termin, Zadanie, Zlecenie } from './typy';

export type Pewnosc = 'pewne' | 'prawdopodobne' | 'lead';
export const PEWNOSCI: { w: Pewnosc; e: string; opis: string }[] = [
  { w: 'pewne', e: 'Pewne', opis: 'Klepnięte, zaakceptowane' },
  { w: 'prawdopodobne', e: 'Prawdopodobne', opis: 'Ustalone orientacyjnie, czekamy na coś' },
  { w: 'lead', e: 'Lead', opis: 'Wisi w powietrzu, bez decyzji' },
];
export const RODZAJE: { w: RodzajBloku; e: string; kolor: string }[] = [
  { w: 'pomiar', e: 'Pomiar', kolor: 'zielony' },
  { w: 'spotkanie', e: 'Spotkanie', kolor: 'fioletowy' },
  { w: 'wolne', e: 'Wolne', kolor: 'szary' },
  { w: 'inne', e: 'Inne', kolor: 'turkusowy' },
];

/** Kolory bloków; `tekst` dobrany tak, by był czytelny na pełnym tle. */
export const KOLORY: { w: string; e: string; tlo: string; tekst: string }[] = [
  { w: 'czerwony', e: 'Czerwony', tlo: '#c93a32', tekst: '#ffffff' },
  { w: 'niebieski', e: 'Niebieski', tlo: '#1f73c4', tekst: '#ffffff' },
  { w: 'zolty', e: 'Żółty', tlo: '#f2c230', tekst: '#2b2622' },
  { w: 'zielony', e: 'Zielony', tlo: '#2b8043', tekst: '#ffffff' },
  { w: 'pomaranczowy', e: 'Pomarańczowy', tlo: '#ee8a34', tekst: '#2b2622' },
  { w: 'fioletowy', e: 'Fioletowy', tlo: '#7a4fb8', tekst: '#ffffff' },
  { w: 'turkusowy', e: 'Turkusowy', tlo: '#147d83', tekst: '#ffffff' },
  { w: 'rozowy', e: 'Różowy', tlo: '#c43d83', tekst: '#ffffff' },
  { w: 'brazowy', e: 'Brązowy', tlo: '#7a5a3c', tekst: '#ffffff' },
  { w: 'szary', e: 'Szary', tlo: '#6b6b70', tekst: '#ffffff' },
];
export const kolorBloku = (w: string) => KOLORY.find((k) => k.w === w) ?? KOLORY[1];
/** Kolory przydzielane kolejnym klientom (zielony i szary zostają dla pomiarów i wolnego). */
const KOLORY_KLIENTOW = KOLORY.filter((k) => k.w !== 'zielony' && k.w !== 'szary').map((k) => k.w);

/** Stały kolor z identyfikatora – dla wpisów, którym nikt koloru nie wybrał. */
export function kolorZId(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return KOLORY_KLIENTOW[h % KOLORY_KLIENTOW.length];
}
/** Najrzadziej używany kolor – żeby kolejni klienci różnili się od siebie. */
export function wolnyKolor(uzyte: string[]): string {
  const n = (k: string) => uzyte.filter((x) => x === k).length;
  return KOLORY_KLIENTOW.reduce((a, b) => (n(b) < n(a) ? b : a));
}

// ---------- daty ----------
const MIES_DOP = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const MIES_MIAN = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień'];
const MIES_KR = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const DOBA = 86400000;

/** Poprawna data „RRRR-MM-DD” albo null (odrzuca np. 2027-02-30). */
export function data(iso: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  if (!m) return null;
  const t = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return t.getUTCFullYear() === +m[1] && t.getUTCMonth() === +m[2] - 1 && t.getUTCDate() === +m[3] ? m[0] : null;
}
const utc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
/** 0 = poniedziałek … 6 = niedziela. */
export const dzienTygodnia = (iso: string): number => (new Date(utc(iso)).getUTCDay() + 6) % 7;
export const roznicaDni = (od: string, doo: string): number => Math.round((utc(doo) - utc(od)) / DOBA);
export const poniedzialek = (iso: string): string => dodajDni(iso, -dzienTygodnia(iso));
export const tygodnieOd = (pon: string, ile: number): string[] => Array.from({ length: Math.max(0, ile) }, (_, i) => dodajDni(pon, 7 * i));

/** Numer tygodnia ISO. */
export function numerTygodnia(pon: string): number {
  const czw = utc(pon) + 3 * DOBA;
  return Math.floor((czw - Date.UTC(new Date(czw).getUTCFullYear(), 0, 1)) / DOBA / 7) + 1;
}
export function zakresTygodnia(pon: string): string {
  const k = dodajDni(pon, 6), m1 = +pon.slice(5, 7), m2 = +k.slice(5, 7);
  return m1 === m2 ? `${+pon.slice(8)}–${+k.slice(8)} ${MIES_KR[m1 - 1]}` : `${+pon.slice(8)} ${MIES_KR[m1 - 1]} – ${+k.slice(8)} ${MIES_KR[m2 - 1]}`;
}
export const nazwaMiesiaca = (ym: string): string => `${MIES_MIAN[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
/** „5 stycznia” albo „5–9 stycznia”, „29 stycznia – 3 lutego”. */
export function opisZakresu(od: string, doo: string): string {
  const d = (x: string) => +x.slice(8), m = (x: string) => MIES_DOP[+x.slice(5, 7) - 1];
  if (od === doo) return `${d(od)} ${m(od)}`;
  return od.slice(0, 7) === doo.slice(0, 7) ? `${d(od)}–${d(doo)} ${m(od)}` : `${d(od)} ${m(od)} – ${d(doo)} ${m(doo)}`;
}
export function przesunMiesiac(ym: string, ile: number): string {
  const n = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + ile;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
}
/** Pełne tygodnie (po 7 dni) obejmujące miesiąc. */
export function siatkaMiesiaca(ym: string): string[][] {
  const pierwszy = `${ym}-01`, nast = `${przesunMiesiac(ym, 1)}-01`;
  const w: string[][] = [];
  for (let p = poniedzialek(pierwszy); p < nast; p = dodajDni(p, 7)) w.push(Array.from({ length: 7 }, (_, i) => dodajDni(p, i)));
  return w;
}
/** Ostatni dzień pracy trwającej `dni` dni roboczych od `od` (weekendy pomijane; dzień startu liczy się zawsze). */
export function koniecRobocze(od: string, dni: number): string {
  let d = od;
  for (let zostalo = Math.min(365, Math.ceil(dni)) - 1; zostalo > 0;) { d = dodajDni(d, 1); if (dzienTygodnia(d) < 5) zostalo--; }
  return d;
}

// ---------- pewność ----------
export function pewnoscZlecenia(z: Pick<Zlecenie, 'status' | 'pewnosc'>): Pewnosc {
  if (z.status !== 'Oferta') return 'pewne';
  return z.pewnosc === 'prawdopodobne' ? 'prawdopodobne' : 'lead';
}
/** Zmiana pewności: „pewne” = zaakceptowane, niższa pewność cofa zaakceptowane do oferty. */
export function zmianaPewnosci(z: Pick<Zlecenie, 'status'>, p: Pewnosc): Partial<Zlecenie> {
  if (z.status === 'W realizacji' || z.status === 'Zakończone') return {};
  return p === 'pewne' ? { status: 'Zaakceptowane', pewnosc: null } : { status: 'Oferta', pewnosc: p };
}

// ---------- bloki ----------
/** Szacowany czas pracy w dniach roboczych (co najmniej 1). */
export function dniPracy(z: Pick<Zlecenie, 'planDni' | 'm2' | 'stopnie'>): number {
  if (z.planDni != null && z.planDni > 0) return Math.ceil(z.planDni);
  return Math.max(1, z.m2 || z.stopnie ? podpowiedzDni(z.m2 ?? 0, z.stopnie ?? 0) : 1);
}

export interface Zakres { od: string; do: string }
/**
 * Dni zajęte przez zlecenie albo null (bez terminu).
 * Wpisy z pierwszej wersji planu miały tylko tydzień (planTydzien) – dostają pierwsze dni robocze tego tygodnia.
 */
export function zakresZlecenia(z: Pick<Zlecenie, 'planTydzien' | 'dataStart' | 'dataKoniec' | 'planDni' | 'm2' | 'stopnie'>): Zakres | null {
  if (z.planTydzien === '') return null;
  const start = data(z.dataStart), tydz = data(z.planTydzien);
  if (tydz && (!start || poniedzialek(start) !== poniedzialek(tydz))) return { od: poniedzialek(tydz), do: koniecRobocze(poniedzialek(tydz), dniPracy(z)) };
  if (!start) return null;
  const koniec = data(z.dataKoniec);
  return { od: start, do: koniec && koniec >= start ? koniec : koniecRobocze(start, dniPracy(z)) };
}

const porzadekTerminow = (a: Termin, b: Termin) => a.od.localeCompare(b.od) || a.do.localeCompare(b.do) || a.id.localeCompare(b.id);
const ostatniDzien = (l: Zakres[]) => l.reduce((a, t) => (t.do > a ? t.do : a), '');
/**
 * Wszystkie terminy zlecenia, od najwcześniejszego. Lista `terminy` liczy się tylko wtedy, gdy zgadza się z datą startu i końca –
 * jeśli ktoś zmienił daty gdzie indziej, wygrywają daty zlecenia.
 */
export function terminyZlecenia(z: Parameters<typeof zakresZlecenia>[0] & Pick<Zlecenie, 'terminy'>): Termin[] {
  const l = (Array.isArray(z.terminy) ? z.terminy : []).filter((t) => t && data(t.od) && data(t.do) && t.do >= t.od).sort(porzadekTerminow);
  if (l.length && !z.planTydzien && z.planTydzien !== '' && l[0].od === z.dataStart && ostatniDzien(l) === z.dataKoniec) return l;
  const r = zakresZlecenia(z);
  return r ? [{ id: '1', ...r }] : [];
}
/** Zapis terminów: daty zlecenia obejmują całość, a lista jest zapisywana tylko, gdy coś wnosi. Pusta lista = bez terminu. */
export function zapisTerminow(terminy: Termin[]): Partial<Zlecenie> {
  const l = [...terminy].sort(porzadekTerminow);
  return { dataStart: l[0]?.od ?? null, dataKoniec: l.length ? ostatniDzien(l) : null, planTydzien: null, terminy: l.length > 1 || l[0]?.opis ? l : null };
}
/** Podział na dwa kawałki; drugi zaczyna się w dniu `odDnia` (dzień spoza środka → null). */
export function podzielZakres(r: Zakres, odDnia: string): [Zakres, Zakres] | null {
  return odDnia > r.od && odDnia <= r.do ? [{ od: r.od, do: dodajDni(odDnia, -1) }, { od: odDnia, do: r.do }] : null;
}

export interface Blok extends Zakres {
  /** Unikalny w planie (zlecenie z trzema terminami to trzy bloki). */
  id: string;
  /** Id zlecenia albo zadania. */
  rekId: string;
  /** Który termin zlecenia. */
  terminId?: string;
  /** Nazwa etapu albo „2/3”, gdy terminów jest kilka. */
  etap?: string;
  zrodlo: 'zlecenie' | 'zadanie';
  tytul: string;
  kolor: string;
  pewnosc: Pewnosc;
  /** Zakończone zlecenie / odhaczone zadanie. */
  gotowe: boolean;
  godzina?: string | null;
  czekaNa?: string;
}

export function blokiZlecenia(z: Zlecenie): Blok[] {
  const l = terminyZlecenia(z);
  return l.map((t, i) => ({ od: t.od, do: t.do, id: `${z.id}:${t.id}`, rekId: z.id, terminId: t.id, etap: t.opis || (l.length > 1 ? `${i + 1}/${l.length}` : ''), zrodlo: 'zlecenie', tytul: z.klient || '(bez nazwy)', kolor: z.kolor || kolorZId(z.id), pewnosc: pewnoscZlecenia(z), gotowe: z.status === 'Zakończone', czekaNa: z.czekaNa }));
}
export function blokZadania(t: Zadanie): Blok | null {
  const od = data(t.termin);
  if (!od || (t.zrobione && !t.rodzaj)) return null; // zwykłe odhaczone zadania nie zaśmiecają planu
  const koniec = data(t.terminDo);
  return {
    id: t.id, rekId: t.id, zrodlo: 'zadanie', od, do: koniec && koniec >= od ? koniec : od, tytul: t.tytul || '(bez nazwy)',
    kolor: t.kolor || RODZAJE.find((r) => r.w === t.rodzaj)?.kolor || 'brazowy', pewnosc: 'pewne', gotowe: t.zrobione, godzina: t.godzina,
  };
}
export const bloki = (zlecenia: Zlecenie[], zadania: Zadanie[]): Blok[] =>
  [...zlecenia.filter((z) => !z.usuniety).flatMap(blokiZlecenia), ...zadania.filter((t) => !t.usuniety).map(blokZadania)].filter((b): b is Blok => !!b);

/** Nowy zakres po przeciągnięciu: blok zachowuje długość, a dzień `chwyt` trafia pod `cel`. */
export function przesunZakres(r: Zakres, chwyt: string, cel: string): Zakres {
  const o = roznicaDni(chwyt, cel);
  return { od: dodajDni(r.od, o), do: dodajDni(r.do, o) };
}
/** Rozciąganie za krawędź; blok ma zawsze co najmniej jeden dzień. */
export function rozciagnij(r: Zakres, krawedz: 'od' | 'do', cel: string): Zakres {
  return krawedz === 'do' ? { od: r.od, do: cel < r.od ? r.od : cel } : { od: cel > r.do ? r.do : cel, do: r.do };
}

export interface Segment<B extends Zakres = Blok> { blok: B; /** 0–6 */ kol: number; dni: number; tor: number; poczatek: boolean; koniec: boolean }
/** Kawałki bloków widoczne w tygodniu, ułożone w tory tak, żeby się nie zasłaniały. */
export function segmentyTygodnia<B extends Blok>(lista: B[], pon: string): Segment<B>[] {
  const nd = dodajDni(pon, 6);
  const w = lista.filter((b) => b.od <= nd && b.do >= pon)
    .sort((a, b) => a.od.localeCompare(b.od) || b.do.localeCompare(a.do) || (a.godzina ?? '').localeCompare(b.godzina ?? '') || a.tytul.localeCompare(b.tytul, 'pl') || a.id.localeCompare(b.id));
  const zajete: number[] = []; // ostatnia zajęta kolumna w torze
  return w.map((blok) => {
    const kol = blok.od < pon ? 0 : roznicaDni(pon, blok.od);
    const ost = blok.do > nd ? 6 : roznicaDni(pon, blok.do);
    let tor = zajete.findIndex((k) => k < kol);
    if (tor < 0) tor = zajete.length;
    zajete[tor] = ost;
    return { blok, kol, dni: ost - kol + 1, tor, poczatek: blok.od >= pon, koniec: blok.do <= nd };
  });
}

/** Kolory zajmujące poszczególne dni (do małego kalendarza). */
export function koloryDni(lista: Blok[], od: string, doo: string): Map<string, Blok[]> {
  const m = new Map<string, Blok[]>();
  for (const b of lista) for (let d = b.od < od ? od : b.od; d <= b.do && d <= doo; d = dodajDni(d, 1)) m.set(d, [...(m.get(d) ?? []), b]);
  return m;
}
