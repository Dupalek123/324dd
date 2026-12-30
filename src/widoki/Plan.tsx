// Plan: mały kalendarz na stałe + tygodnie po 7 dni z kolorowymi blokami (przeciąganie, rozciąganie, dodawanie).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { akcja, db, dodaj, nowyId, zmien } from '../db/baza';
import { useKto, useTabela } from '../db/hooki';
import { komunikat } from '../db/sesja';
import { dodajDni, dzis } from '../lib/kwoty';
import {
  bloki as zbudujBloki, podzielZakres, terminyZlecenia, zapisTerminow, dniPracy, kolorBloku, koloryDni, kolorZId, koniecRobocze, nazwaMiesiaca, numerTygodnia, opisZakresu, pewnoscZlecenia, poniedzialek, przesunMiesiac, przesunZakres,
  rozciagnij, roznicaDni, segmentyTygodnia, siatkaMiesiaca, tygodnieOd, zakresTygodnia, type Blok, type Pewnosc, type Segment, type Zakres,
} from '../lib/plan';
import type { Termin, Zlecenie } from '../lib/typy';
import { kl, Naglowek, Przycisk, useUsuwanie } from '../ui/komponenty';
import { FormularzBloku, type OknoBloku, type Skopiowane } from './FormularzBloku';

const DNI = ['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Nd'];
const PODGLAD = 'podglad';
const BEZ = 'bez';

/** Pełny kolor = pewne, paski = prawdopodobne, jasne z przerywaną ramką = lead. */
function stylBloku(kolor: string, p: Pewnosc): React.CSSProperties {
  const k = kolorBloku(kolor);
  if (p === 'pewne') return { background: k.tlo, color: k.tekst, border: `1.5px solid ${k.tlo}` };
  const jasny = `color-mix(in srgb, ${k.tlo} 20%, var(--karta))`, ciemniejszy = `color-mix(in srgb, ${k.tlo} 38%, var(--karta))`;
  return { background: p === 'lead' ? jasny : `repeating-linear-gradient(135deg, ${jasny} 0 7px, ${ciemniejszy} 7px 14px)`, color: 'var(--tekst)', border: `1.5px ${p === 'lead' ? 'dashed' : 'solid'} ${k.tlo}` };
}

function useSzeroki(): boolean {
  return useSyncExternalStore((f) => { const m = window.matchMedia('(min-width: 1024px)'); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, () => window.matchMedia('(min-width: 1024px)').matches);
}

// ---------- mały kalendarz ----------
function MalyMiesiac({ ym, lista, dzien, onDzien, onMiesiac, strzalki, cel }: { ym: string; lista: Blok[]; dzien: string; onDzien: (d: string) => void; onMiesiac?: (ile: number) => void; strzalki: boolean; cel: Zakres | null }) {
  const siatka = siatkaMiesiaca(ym);
  const kolory = koloryDni(lista, siatka[0][0], siatka[siatka.length - 1][6]);
  const teraz = dzis(), tydz = poniedzialek(dzien);
  return (
    <div>
      <div className="flex min-h-9 items-center justify-between">
        {strzalki ? <button type="button" data-miesiac="-1" aria-label="Poprzedni miesiąc" onClick={() => onMiesiac!(-1)} className="grid h-9 w-11 place-items-center rounded-lg text-xl text-przygasz hover:bg-wglebienie">‹</button> : <span />}
        <span className="text-sm font-semibold">{nazwaMiesiaca(ym)}</span>
        {strzalki ? <button type="button" data-miesiac="1" aria-label="Następny miesiąc" onClick={() => onMiesiac!(1)} className="grid h-9 w-11 place-items-center rounded-lg text-xl text-przygasz hover:bg-wglebienie">›</button> : <span />}
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] text-przygasz" aria-hidden>{DNI.map((d) => <span key={d}>{d}</span>)}</div>
      {siatka.map((t) => (
        <div key={t[0]} className={kl('grid grid-cols-7 rounded-lg', t[0] === tydz && 'bg-akcent-tlo')}>
          {t.map((d) => {
            const b = kolory.get(d) ?? [];
            return (
              <button key={d} type="button" data-dzien={d} onClick={() => onDzien(d)} aria-current={d === teraz ? 'date' : undefined}
                aria-label={`${opisZakresu(d, d)}${b.length ? `: ${b.map((x) => x.tytul).join(', ')}` : ''}`}
                className={kl('flex h-8 flex-col items-center justify-center gap-0.5 rounded-lg text-[13px] leading-none hover:bg-wglebienie', !d.startsWith(ym) && 'opacity-35', cel && d >= cel.od && d <= cel.do && 'bg-akcent/30')}>
                <span className={kl('liczby px-1', d === teraz && 'rounded-full bg-akcent py-0.5 font-semibold text-na-akcencie')}>{+d.slice(8)}</span>
                <span className="flex h-1.5 w-6 overflow-hidden rounded-full">{b.slice(0, 4).map((x) => <span key={x.id} className="flex-1" style={{ background: kolorBloku(x.kolor).tlo, opacity: x.gotowe ? 0.4 : x.pewnosc === 'pewne' ? 1 : 0.6 }} />)}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ---------- blok w tygodniu ----------
function BlokTygodnia({ s, ruchomy, wygaszony, przezroczysty, onStart, onMenu, onOtworz }: { s: Segment; ruchomy: boolean; wygaszony: boolean; /** w trybie wklejania kliknięcia trafiają w dzień pod blokiem */ przezroczysty: boolean; onMenu: (e: React.MouseEvent) => void; onStart: (e: React.PointerEvent, typ: 'przenies' | 'od' | 'do') => void; onOtworz: () => void }) {
  const b = s.blok, podglad = b.id === PODGLAD;
  const uchwyt = (typ: 'od' | 'do') => (
    <span aria-hidden data-uchwyt={typ} onPointerDown={(e) => { e.stopPropagation(); onStart(e, typ); }}
      className={kl('absolute inset-y-0 w-3 cursor-ew-resize touch-none after:absolute after:inset-y-1.5 after:w-0.5 after:rounded after:bg-current after:opacity-50', typ === 'do' ? 'right-0 after:right-1' : 'left-0 hidden after:left-1 [@media(pointer:fine)]:block')} />
  );
  return (
    <div style={{ gridColumn: `${s.kol + 1} / span ${s.dni}`, gridRow: s.tor + 1 }} className={kl('relative min-w-0 px-0.5', wygaszony && 'opacity-35', podglad || przezroczysty ? 'pointer-events-none' : 'pointer-events-auto')}>
      <button type="button" onClick={onOtworz} onPointerDown={(e) => ruchomy && onStart(e, 'przenies')} onContextMenu={onMenu}
        title={`${b.tytul}${b.etap ? ` (${b.etap})` : ''} · ${opisZakresu(b.od, b.do)}${b.czekaNa ? ` · czeka na: ${b.czekaNa}` : ''}`} aria-label={`${b.tytul}${b.etap ? ` ${b.etap}` : ''}, ${opisZakresu(b.od, b.do)}. Edytuj`}
        style={{ ...stylBloku(b.kolor, b.pewnosc), WebkitTouchCallout: 'none' }}
        className={kl('block h-7 w-full select-none truncate px-2 text-left text-xs font-medium leading-none sm:text-[13px]', s.poczatek ? 'rounded-l-lg' : 'rounded-l-none', s.koniec ? 'rounded-r-lg' : 'rounded-r-none', ruchomy && 'cursor-grab', b.gotowe && 'opacity-55', podglad && 'ring-2 ring-akcent')}>
        {!s.poczatek && '… '}{b.gotowe && '✓ '}{b.godzina && s.poczatek ? `${b.godzina} ` : ''}{b.tytul}{b.etap ? <span className="font-normal"> · {b.etap}</span> : null}{b.czekaNa ? <span className="font-normal"> · czeka: {b.czekaNa}</span> : null}
      </button>
      {ruchomy && s.poczatek && uchwyt('od')}
      {ruchomy && s.koniec && uchwyt('do')}
    </div>
  );
}

/** Menu bloku: prawy przycisk myszy albo przytrzymanie palcem. */
function MenuBloku({ m, pozycje, onZamknij }: { m: Menu; pozycje: { e: string; f: () => void }[]; onZamknij: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector('button')?.focus({ preventScroll: true }); }, []);
  const wys = pozycje.length * 44 + 60;
  const [otwarte] = useState(() => Date.now());
  return (
    <div className="fixed inset-0 z-50" onPointerDown={(e) => { if (e.target === e.currentTarget) onZamknij(); }} onContextMenu={(e) => { e.preventDefault(); onZamknij(); }}>
      <div ref={ref} role="menu" aria-label={m.blok.tytul} style={{ left: Math.max(8, Math.min(m.x, window.innerWidth - 248)), top: Math.max(8, Math.min(m.y + 6, window.innerHeight - wys)) }}
        className="absolute w-60 overflow-hidden rounded-2xl border border-linia bg-karta py-1.5 shadow-2xl"
        onKeyDown={(e) => { const l = [...e.currentTarget.querySelectorAll('button')], i = l.indexOf(document.activeElement as HTMLButtonElement); if (e.key === 'ArrowDown') { e.preventDefault(); l[(i + 1) % l.length].focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); l[(i + l.length - 1) % l.length].focus(); } }}>
        <div className="truncate px-4 pb-1 pt-1.5 text-xs text-przygasz">{m.blok.tytul} · {opisZakresu(m.blok.od, m.blok.do)}</div>
        {pozycje.map((p) => <button key={p.e} type="button" role="menuitem" onClick={(e) => { if (!m.dotyk || Date.now() - otwarte > 350) p.f(); /* klik z puszczenia palca po przytrzymaniu */ }} className="block min-h-11 w-full px-4 text-left text-[15px] hover:bg-wglebienie focus-visible:bg-wglebienie">{p.e}</button>)}
      </div>
    </div>
  );
}

type Gest = { typ: 'przenies' | 'od' | 'do' | 'nowy' | 'lista'; blok?: Blok; zlecenie?: Zlecenie; chwyt: string; zakres: Zakres | null; doListy: boolean; /** Ctrl/Alt przy przeciąganiu = kopia */ kopia: boolean; x: number; y: number };
interface Menu { blok: Blok; dzien: string; x: number; y: number; dotyk?: boolean }

/** Dzień (albo „bez”) pod wskaźnikiem; `data-stop` zasłania to, co jest pod spodem. */
function podWskaznikiem(x: number, y: number): { dzien: string | null; miesiac: number } {
  for (const el of document.elementsFromPoint(x, y) as HTMLElement[]) {
    if (el.dataset?.dzien) return { dzien: el.dataset.dzien, miesiac: 0 };
    if (el.dataset?.miesiac) return { dzien: null, miesiac: Number(el.dataset.miesiac) };
    if (el.dataset?.stop !== undefined) break;
  }
  return { dzien: null, miesiac: 0 };
}

export default function Plan() {
  const wlasciciel = useKto() === 'wlasciciel';
  const nav = useNavigate();
  const zlecenia = useTabela('zlecenia');
  const zadania = useTabela('zadania');
  const szeroki = useSzeroki();
  const teraz = dzis(), biezacy = poniedzialek(teraz);
  const [od, setOd] = useState(biezacy);
  const [ile, setIle] = useState(16);
  const [dzien, setDzien] = useState(teraz);
  const [ym, setYm] = useState(teraz.slice(0, 7));
  const [okno, setOkno] = useState<OknoBloku | null>(null);
  const [skok, setSkok] = useState<{ pon: string } | null>(null);
  const [zwiniety, setZwiniety] = useState(() => { try { return localStorage.getItem('bf-plan-zwiniety') === '1'; } catch { return false; } });
  const [gest, setGest] = useState<Gest | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [schowek, setSchowek] = useState<Skopiowane | null>(null);
  const usuwanie = useUsuwanie();
  const bok = useRef<HTMLElement>(null);
  const poPrzeciagnieciu = useRef(false);
  const sprzataj = useRef<(() => void) | null>(null);
  useEffect(() => () => sprzataj.current?.(), []);

  const lista = useMemo(() => zbudujBloki(zlecenia, zadania), [zlecenia, zadania]);
  const bezTerminu = useMemo(() => zlecenia.filter((z) => z.status !== 'Zakończone' && !terminyZlecenia(z).length).sort((a, b) => b.utworzono - a.utworzono), [zlecenia]);
  const poTerminie = zlecenia.filter((z) => z.status !== 'Zakończone').map((z) => ({ z, t: terminyZlecenia(z) })).filter(({ t }) => t.length > 0 && t.every((x) => x.do < teraz));
  const uzyteKolory = useMemo(() => lista.filter((b) => b.zrodlo === 'zlecenie' && b.do >= teraz).map((b) => b.kolor), [lista, teraz]);
  const ruchomy = (b: Blok) => !b.gotowe && (wlasciciel || b.zrodlo === 'zadanie');

  // oś sięga co najmniej do ostatniego zaplanowanego bloku
  const ostatni = lista.reduce((a, b) => (b.do > a ? b.do : a), biezacy);
  const liczba = Math.min(160, Math.max(ile, Math.floor(roznicaDni(od, ostatni) / 7) + 2));
  const tygodnie = tygodnieOd(od, liczba);
  const zPodgladem = useMemo(() => {
    if (!gest?.zakres || gest.doListy) return lista;
    const wzor: Blok = gest.blok ?? { id: '', rekId: '', zrodlo: 'zlecenie', tytul: gest.zlecenie?.klient ?? 'Nowy blok', kolor: gest.zlecenie ? gest.zlecenie.kolor || kolorZId(gest.zlecenie.id) : 'brazowy', pewnosc: gest.zlecenie ? pewnoscZlecenia(gest.zlecenie) : 'pewne', gotowe: false, od: '', do: '' };
    return [...lista, { ...wzor, ...gest.zakres, id: PODGLAD }];
  }, [lista, gest]);

  const idzDo = (d: string) => {
    const pon = poniedzialek(d);
    setDzien(d);
    setYm(d.slice(0, 7));
    if (pon < od) { setIle(liczba + roznicaDni(pon, od) / 7); setOd(pon); } else if (roznicaDni(od, pon) / 7 >= liczba) setIle(roznicaDni(od, pon) / 7 + 4);
    setSkok({ pon });
  };
  useLayoutEffect(() => {
    if (!skok) return;
    const el = document.getElementById('tydz-' + skok.pon);
    if (!el) return;
    const zaslona = szeroki ? 56 : (bok.current?.offsetHeight ?? 0) + 60;
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - zaslona, behavior: 'smooth' });
  }, [skok]); // eslint-disable-line
  const przelaczKalendarz = () => { setZwiniety(!zwiniety); try { localStorage.setItem('bf-plan-zwiniety', zwiniety ? '0' : '1'); } catch { /* bez pamięci */ } };

  // terminy czytamy zawsze świeżo z bazy, żeby kilka szybkich zmian pod rząd się nie nadpisało
  const terminyZ = async (id: string): Promise<Termin[]> => { const z = await db().tab('zlecenia').get(id); return z ? terminyZlecenia(z) : []; };
  const doSchowka = (b: Blok): Skopiowane => ({ zrodlo: b.zrodlo, rekId: b.rekId, tytul: b.tytul, kolor: b.kolor, dni: roznicaDni(b.od, b.do) + 1, opis: b.zrodlo === 'zlecenie' ? zlecenia.find((z) => z.id === b.rekId)?.terminy?.find((t) => t.id === b.terminId)?.opis : undefined });
  const kopiuj = (s: Skopiowane) => { setMenu(null); setSchowek(s); };
  const wklej = async (s: Skopiowane, d: string) => {
    const r = { od: d, do: dodajDni(d, s.dni - 1) };
    if (s.zrodlo === 'zadanie') {
      const t = await db().tab('zadania').get(s.rekId);
      if (!t) return;
      await dodaj('zadania', { tytul: t.tytul, opis: t.opis, osoba: t.osoba, zlecenieId: t.zlecenieId, rodzaj: t.rodzaj ?? null, godzina: t.godzina ?? null, kolor: t.kolor ?? null, zrobione: false, termin: r.od, terminDo: r.do > r.od ? r.do : null }, { etykieta: 'Wklejono blok' });
    } else {
      const t = await terminyZ(s.rekId);
      if (t.some((x) => x.od === r.od && x.do === r.do)) { komunikat('Ten blok już tu jest.', 'info'); return; }
      await zmien('zlecenia', s.rekId, zapisTerminow([...t, { id: nowyId().slice(0, 8), ...r, ...(s.opis ? { opis: s.opis } : {}) }]), { etykieta: 'Wklejono termin' });
    }
    komunikat(`Wklejono ${s.tytul}: ${opisZakresu(r.od, r.do)}.`, 'ok', true);
  };
  const podziel = async (b: Blok, odDnia: string) => {
    setMenu(null);
    const p = podzielZakres(b, odDnia);
    if (!p) return;
    if (b.zrodlo === 'zadanie') {
      const t = await db().tab('zadania').get(b.rekId);
      if (!t) return;
      const pola = (r: Zakres) => ({ termin: r.od, terminDo: r.do > r.od ? r.do : null });
      await akcja('Podzielono blok', async () => {
        await zmien('zadania', t.id, pola(p[0]));
        await dodaj('zadania', { tytul: t.tytul, opis: t.opis, osoba: t.osoba, zlecenieId: t.zlecenieId, rodzaj: t.rodzaj ?? null, godzina: t.godzina ?? null, kolor: t.kolor ?? null, zrobione: false, ...pola(p[1]) });
      });
    } else await zmien('zlecenia', b.rekId, zapisTerminow((await terminyZ(b.rekId)).flatMap((x) => (x.id === b.terminId ? [{ ...x, ...p[0] }, { ...x, ...p[1], id: nowyId().slice(0, 8) }] : [x]))), { etykieta: 'Podzielono termin' });
    komunikat(`Podzielono ${b.tytul}. Drugi kawałek możesz teraz przeciągnąć.`, 'ok', true);
  };
  /** Usuwa jeden termin; gdy był ostatni, zlecenie wraca na listę „Bez terminu”. */
  const zdejmijTermin = async (b: Blok) => {
    setMenu(null);
    const reszta = (await terminyZ(b.rekId)).filter((x) => x.id !== b.terminId);
    await zmien('zlecenia', b.rekId, zapisTerminow(reszta), { etykieta: 'Usunięto termin' });
    komunikat(reszta.length ? `Usunięto termin: ${b.tytul}, ${opisZakresu(b.od, b.do)}.` : `${b.tytul}: bez terminu.`, 'ok', true);
  };
  const zapiszZakres = async (g: Gest) => {
    if (g.typ === 'nowy') { if (g.zakres) setOkno({ zakres: g.zakres }); return; }
    const nazwa = g.blok?.tytul ?? g.zlecenie?.klient ?? '';
    const id = g.blok?.rekId ?? g.zlecenie!.id;
    if (g.doListy) {
      if (g.blok?.zrodlo !== 'zlecenie') return;
      await zdejmijTermin(g.blok);
      return;
    }
    const r = g.zakres;
    if (!r || (g.blok && g.blok.od === r.od && g.blok.do === r.do)) return;
    if (g.kopia && g.blok) { await wklej(doSchowka(g.blok), r.od); return; }
    if (g.blok?.zrodlo === 'zadanie') await zmien('zadania', id, { termin: r.od, terminDo: r.do > r.od ? r.do : null }, { etykieta: 'Przesunięto w planie' });
    else {
      const t = g.blok ? await terminyZ(id) : [];
      await zmien('zlecenia', id, zapisTerminow(g.blok ? t.map((x) => (x.id === g.blok!.terminId ? { ...x, ...r } : x)) : [{ id: '1', ...r }]), { etykieta: 'Przesunięto w planie' });
    }
    komunikat(`${nazwa}: ${opisZakresu(r.od, r.do)}.`, 'ok', true);
  };
  const zapiszRef = useRef(zapiszZakres);
  zapiszRef.current = zapiszZakres;

  /**
   * Wspólna obsługa przeciągania. Mysz: rusza po kilku pikselach. Dotyk: po przytrzymaniu (inaczej to zwykłe przewijanie strony).
   */
  useEffect(() => {
    if (!schowek && !menu) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSchowek(null); setMenu(null); } };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [schowek, menu]);

  const start = useCallback((e: React.PointerEvent, typ: Gest['typ'], co: { blok?: Blok; zlecenie?: Zlecenie; dzien?: string }) => {
    if (e.button !== 0 || sprzataj.current) return;
    poPrzeciagnieciu.current = false;
    const el = e.currentTarget as HTMLElement, id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
    const przytrzymaj = e.pointerType !== 'mouse' && typ !== 'od' && typ !== 'do';
    const chwyt = co.dzien ?? podWskaznikiem(x0, y0).dzien ?? co.blok?.od ?? '';
    let x = x0, y = y0, daleko = 0, kopia = false, aktywny = false, klatka = 0, zmianaMiesiaca = 0, g: Gest | null = null;

    const odswiez = () => {
      const p = podWskaznikiem(x, y);
      if (p.miesiac && Date.now() - zmianaMiesiaca > 700) { zmianaMiesiaca = Date.now(); setYm((m) => przesunMiesiac(m, p.miesiac)); }
      const d = p.dzien;
      let zakres = g!.zakres, doListy = false;
      if (d === BEZ) doListy = typ === 'przenies' && co.blok?.zrodlo === 'zlecenie';
      else if (d) {
        if (typ === 'nowy') zakres = d < chwyt ? { od: d, do: chwyt } : { od: chwyt, do: d };
        else if (typ === 'lista') zakres = { od: d, do: koniecRobocze(d, dniPracy(co.zlecenie!)) };
        else if (typ === 'przenies') zakres = przesunZakres(co.blok!, chwyt, d);
        else zakres = rozciagnij(co.blok!, typ, d);
      } else if (typ === 'lista') zakres = null;
      if (!g || g.x !== x || g.y !== y || g.doListy !== doListy || g.kopia !== kopia || g.zakres?.od !== zakres?.od || g.zakres?.do !== zakres?.do) { g = { ...g!, zakres, doListy, kopia, x, y }; setGest(g); }
    };
    const petla = () => {
      const gora = window.innerWidth >= 1024 ? 0 : bok.current?.getBoundingClientRect().bottom ?? 0, dol = window.innerHeight - (window.innerWidth >= 1024 ? 0 : 64);
      const nadTygodniami = !document.elementFromPoint(x, y)?.closest('[data-stop]');
      if (nadTygodniami && y > dol - 60) window.scrollBy(0, 10); else if (nadTygodniami && y < gora + 60 && y > gora) window.scrollBy(0, -10);
      odswiez();
      klatka = requestAnimationFrame(petla);
    };
    const aktywuj = () => {
      aktywny = true;
      if (przytrzymaj) navigator.vibrate?.(15);
      g = { typ, blok: co.blok, zlecenie: co.zlecenie, chwyt, zakres: co.blok ? { od: co.blok.od, do: co.blok.do } : null, doListy: false, kopia, x, y };
      setGest(g);
      klatka = requestAnimationFrame(petla);
    };
    const zegar = przytrzymaj ? setTimeout(aktywuj, 280) : undefined;
    const ruch = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      x = ev.clientX; y = ev.clientY;
      daleko = Math.max(daleko, Math.hypot(x - x0, y - y0));
      kopia = typ === 'przenies' && (ev.ctrlKey || ev.altKey || ev.metaKey);
      if (!aktywny && Math.hypot(x - x0, y - y0) > (przytrzymaj ? 10 : 5)) { if (przytrzymaj) koniec(false); else aktywuj(); }
    };
    const koniec = (zapisz: boolean) => {
      if (aktywny && zapisz) odswiez();
      clearTimeout(zegar); cancelAnimationFrame(klatka);
      document.removeEventListener('pointermove', ruch); document.removeEventListener('pointerup', puszczony); document.removeEventListener('pointercancel', przerwany);
      document.removeEventListener('keydown', klawisz, true); el.removeEventListener('touchmove', bezPrzewijania);
      sprzataj.current = null;
      if (!aktywny) return;
      setGest(null);
      poPrzeciagnieciu.current = true; // kliknięcie wywołane puszczeniem nie otwiera formularza
      setTimeout(() => { poPrzeciagnieciu.current = false; }, 60);
      // palec przytrzymany i puszczony w miejscu = menu bloku
      if (zapisz && przytrzymaj && typ === 'przenies' && daleko < 10) setMenu({ blok: co.blok!, dzien: chwyt, x, y, dotyk: true });
      else if (zapisz && g) void zapiszRef.current(g);
    };
    const puszczony = (ev: PointerEvent) => { if (ev.pointerId === id) { x = ev.clientX; y = ev.clientY; kopia = typ === 'przenies' && (ev.ctrlKey || ev.altKey || ev.metaKey); koniec(true); } };
    const przerwany = (ev: PointerEvent) => { if (ev.pointerId === id) koniec(false); };
    const klawisz = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); koniec(false); } };
    const bezPrzewijania = (ev: TouchEvent) => { if (aktywny) ev.preventDefault(); };
    document.addEventListener('pointermove', ruch); document.addEventListener('pointerup', puszczony); document.addEventListener('pointercancel', przerwany);
    document.addEventListener('keydown', klawisz, true); el.addEventListener('touchmove', bezPrzewijania, { passive: false });
    sprzataj.current = () => koniec(false);
  }, []);

  const klik = (f: () => void) => () => { if (!poPrzeciagnieciu.current) f(); };
  const otworz = (b: Blok) => {
    if (b.zrodlo === 'zadanie') { const t = zadania.find((x) => x.id === b.rekId); if (t) setOkno({ zadanie: t }); return; }
    const z = zlecenia.find((x) => x.id === b.rekId);
    if (!z) return;
    if (!wlasciciel || z.status === 'Zakończone') nav(`/zlecenia/${z.id}`); else setOkno({ zlecenie: z, terminId: b.terminId });
  };

  const listaBoczna = (
    <section data-dzien={BEZ} aria-label="Bez terminu" className={kl('rounded-2xl border p-2.5 transition-colors lg:min-h-0 lg:overflow-y-auto', gest?.doListy ? 'border-akcent bg-akcent-tlo' : 'border-linia bg-karta')}>
      <div className="mb-1.5 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Bez terminu ({bezTerminu.length})</h2>
        {wlasciciel && <button type="button" onClick={() => setOkno({ zakres: null })} className="min-h-9 rounded-lg px-2 text-sm font-medium text-akcent hover:bg-akcent-tlo">+ Klient</button>}</div>
      {bezTerminu.length === 0 ? <p className="pb-1 text-xs text-przygasz">Tu trafiają klienci, którzy czekają na datę.</p> : (
        <ul className="flex flex-wrap gap-1.5 lg:flex-col">
          {bezTerminu.map((z) => (
            <li key={z.id} className="max-w-full lg:w-full"><button type="button" onContextMenu={(e) => e.preventDefault()} onClick={klik(() => (wlasciciel ? setOkno({ zlecenie: z }) : nav(`/zlecenia/${z.id}`)))} onPointerDown={(e) => wlasciciel && start(e, 'lista', { zlecenie: z })}
              style={{ ...stylBloku(z.kolor || kolorZId(z.id), pewnoscZlecenia(z)), WebkitTouchCallout: 'none' }}
              className={kl('block min-h-9 w-full select-none truncate rounded-lg px-2.5 text-left text-[13px] font-medium', wlasciciel && 'cursor-grab', gest?.zlecenie?.id === z.id && 'opacity-35')}>
              {z.klient}{z.czekaNa && <span className="font-normal"> · czeka: {z.czekaNa}</span>}</button></li>
          ))}
        </ul>
      )}
      {poTerminie.length > 0 && <div className="mt-2 border-t border-linia pt-2">
        <h3 className="text-xs font-semibold text-uwaga">Termin minął, a niezakończone ({poTerminie.length})</h3>
        <ul>{poTerminie.map(({ z, t }) => <li key={z.id}><button type="button" onClick={klik(() => idzDo(t[t.length - 1].od))} className="min-h-9 w-full truncate text-left text-[13px] hover:text-akcent">{z.klient} · {opisZakresu(t[t.length - 1].od, t[t.length - 1].do)}</button></li>)}</ul>
      </div>}
    </section>
  );
  const pasekWklejania = schowek && (
    <div role="status" className="my-1 flex items-center gap-2.5 rounded-2xl border-2 border-akcent bg-karta p-2 lg:my-0 lg:p-3">
      <span className="w-2.5 shrink-0 self-stretch rounded" style={{ background: kolorBloku(schowek.kolor).tlo }} />
      <span className="min-w-0 flex-1 text-[13px] leading-snug"><strong className="block truncate">{schowek.tytul}{schowek.opis ? ` · ${schowek.opis}` : ''}</strong>{szeroki ? 'Kliknij' : 'Dotknij'} dnia, żeby wkleić ({schowek.dni} {schowek.dni === 1 ? 'dzień' : 'dni'}). Możesz kilka razy.</span>
      <Przycisk maly wariant="glowny" onClick={() => setSchowek(null)}>Gotowe</Przycisk>
    </div>
  );
  const naglowekDni = <div className="grid grid-cols-7 text-center text-xs font-semibold uppercase tracking-wide text-przygasz" aria-hidden>{DNI.map((d) => <span key={d} className="py-1.5">{d}</span>)}</div>;
  const celMini = gest && !gest.doListy ? gest.zakres : null;

  return (
    <>
      <Naglowek tytul="Plan" akcje={<>
        <Przycisk onClick={() => idzDo(teraz)}>Dziś</Przycisk>
        <Przycisk wariant="glowny" onClick={() => setOkno({ zakres: { od: dzien, do: dzien } })}>+ Dodaj blok</Przycisk>
      </>} />
      <div className="lg:flex lg:items-start lg:gap-6">
        <aside ref={bok} data-stop className="sticky top-12 z-20 -mx-4 border-b border-linia bg-tlo px-4 pb-1 lg:top-4 lg:mx-0 lg:flex lg:max-h-[calc(100vh-2rem)] lg:w-64 lg:shrink-0 lg:flex-col lg:gap-3 lg:border-0 lg:px-0 lg:pb-0">
          {szeroki && pasekWklejania}
          {(szeroki || !zwiniety) && <div className="lg:rounded-2xl lg:border lg:border-linia lg:bg-karta lg:p-2">
            <MalyMiesiac ym={ym} lista={lista} dzien={dzien} onDzien={(d) => klik(() => idzDo(d))()} onMiesiac={(n) => setYm(przesunMiesiac(ym, n))} strzalki cel={celMini} />
            {szeroki && <div className="mt-1 border-t border-linia pt-1"><MalyMiesiac ym={przesunMiesiac(ym, 1)} lista={lista} dzien={dzien} onDzien={(d) => klik(() => idzDo(d))()} strzalki={false} cel={celMini} /></div>}
          </div>}
          {szeroki ? listaBoczna : <>
            <button type="button" aria-expanded={!zwiniety} onClick={przelaczKalendarz} className="min-h-9 w-full text-xs font-medium text-przygasz">{zwiniety ? `Pokaż kalendarz – ${nazwaMiesiaca(ym)} ▾` : 'Zwiń kalendarz ▴'}</button>
            {pasekWklejania}
            {naglowekDni}
          </>}
        </aside>

        <div className="min-w-0 flex-1">
          {!szeroki && <div className="my-3">{listaBoczna}</div>}
          <div className="mb-1 flex items-center justify-between gap-2">
            <Przycisk maly wariant="cichy" onClick={() => { setOd(dodajDni(od, -28)); setIle(liczba + 4); }}>↑ Wcześniejsze tygodnie</Przycisk>
            <span className="hidden items-center gap-3 text-xs text-przygasz sm:flex">{([['pewne', 'Pewne'], ['prawdopodobne', 'Prawdopodobne'], ['lead', 'Lead']] as [Pewnosc, string][]).map(([p, e]) => <span key={p} className="inline-flex items-center gap-1.5"><span className="h-3.5 w-7 rounded" style={stylBloku('niebieski', p)} />{e}</span>)}</span>
          </div>
          {szeroki && <div className="sticky top-0 z-10 border-b border-linia bg-tlo pl-24">{naglowekDni}</div>}
          <div className="select-none">
            {tygodnie.map((pon, i) => {
              const miesiac = dodajDni(pon, 3).slice(0, 7);
              const nowyMiesiac = i === 0 || dodajDni(tygodnie[i - 1], 3).slice(0, 7) !== miesiac;
              const segmenty = segmentyTygodnia(zPodgladem, pon);
              return (
                <div key={pon}>
                  {nowyMiesiac && <h2 className="pb-1 pt-4 text-lg font-semibold">{nazwaMiesiaca(miesiac)}</h2>}
                  <section id={'tydz-' + pon} aria-label={`Tydzień ${zakresTygodnia(pon)}`} className="border-b border-linia lg:flex">
                    <div className={kl('flex items-baseline gap-2 pt-1.5 text-sm lg:w-24 lg:shrink-0 lg:flex-col lg:gap-0', pon === biezacy ? 'font-semibold text-akcent-mocny' : 'font-medium')}>
                      <span>{zakresTygodnia(pon)}</span><span className="text-xs font-normal text-przygasz">{pon === biezacy ? 'ten tydzień' : `tydz. ${numerTygodnia(pon)}`}</span></div>
                    <div className="relative min-w-0 flex-1">
                      <div className="absolute inset-0 grid grid-cols-7">
                        {DNI.map((_, k) => {
                          const d = dodajDni(pon, k);
                          return (
                            <button key={d} type="button" data-dzien={d} aria-label={`${schowek ? 'Wklej' : 'Dodaj blok'}: ${opisZakresu(d, d)}`} onClick={klik(() => { setDzien(d); if (schowek) void wklej(schowek, d); else setOkno({ zakres: { od: d, do: d } }); })} onPointerDown={(e) => !schowek && start(e, 'nowy', { dzien: d })} onContextMenu={(e) => e.preventDefault()}
                              className={kl('flex items-start border-l border-linia/70 px-1 pt-1 text-xs last:border-r hover:bg-akcent-tlo/60', k > 4 && 'bg-wglebienie/60', d < teraz && 'text-przygasz/70', d === dzien && 'bg-akcent-tlo', schowek && 'cursor-copy')}>
                              <span className={kl('liczby', d === teraz && 'rounded-full bg-akcent px-1.5 font-semibold text-na-akcencie')}>{+d.slice(8)}</span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="pointer-events-none relative grid min-h-20 auto-rows-[1.75rem] grid-cols-[repeat(7,minmax(0,1fr))] gap-y-1 pb-5 pt-6">
                        {segmenty.map((s) => <BlokTygodnia key={s.blok.id} s={s} ruchomy={ruchomy(s.blok)} przezroczysty={!!schowek} wygaszony={gest?.blok?.id === s.blok.id && !gest.kopia}
                          onMenu={(e) => { e.preventDefault(); if (ruchomy(s.blok) && !sprzataj.current) setMenu({ blok: s.blok, dzien: podWskaznikiem(e.clientX, e.clientY).dzien ?? s.blok.od, x: e.clientX, y: e.clientY }); }} onOtworz={klik(() => otworz(s.blok))} onStart={(e, typ) => start(e, typ, { blok: s.blok })} />)}
                      </div>
                    </div>
                  </section>
                </div>
              );
            })}
          </div>
          <div className="mt-4 text-center"><Przycisk onClick={() => setIle(liczba + 8)}>Kolejne tygodnie ↓</Przycisk></div>
          <p className="mt-4 text-xs text-przygasz">{szeroki ? 'Kliknij dzień albo przeciągnij po kilku dniach, żeby dodać blok. Blok złap i przeciągnij na inny dzień lub tydzień (także na mały kalendarz), a za krawędź rozciągnij. Prawy przycisk myszy otwiera menu: kopiuj, podziel, usuń. Przeciąganie z wciśniętym Ctrl robi kopię.' : 'Dotknij dnia, żeby dodać blok. Przytrzymaj blok i przeciągnij go na inny dzień (także na mały kalendarz). Prawą krawędź pociągnij, żeby wydłużyć. Przytrzymaj blok i puść, żeby go skopiować albo podzielić.'}</p>
        </div>
      </div>
      {gest && <div aria-hidden className="pointer-events-none fixed z-50 max-w-56 -translate-x-1/2 -translate-y-full rounded-lg bg-tekst px-2.5 py-1.5 text-xs font-medium text-tlo shadow-lg" style={{ left: Math.min(Math.max(gest.x, 90), window.innerWidth - 90), top: Math.max(gest.y - 18, 40) }}>
        {gest.blok?.tytul ?? gest.zlecenie?.klient ?? 'Nowy blok'}<br /><span className="font-normal">{gest.kopia && 'kopia: '}{gest.doListy ? (gest.blok?.etap ? 'usuń ten termin' : 'bez terminu') : gest.zakres ? opisZakresu(gest.zakres.od, gest.zakres.do) : 'upuść na dniu'}</span></div>}
      {menu && <MenuBloku m={menu} onZamknij={() => setMenu(null)} pozycje={[
        { e: 'Edytuj', f: () => { setMenu(null); otworz(menu.blok); } },
        { e: 'Kopiuj', f: () => kopiuj(doSchowka(menu.blok)) },
        ...(menu.blok.do > menu.blok.od ? (() => { const d = menu.dzien > menu.blok.od && menu.dzien <= menu.blok.do ? menu.dzien : dodajDni(menu.blok.od, 1); return [{ e: `Podziel od ${opisZakresu(d, d)}`, f: () => void podziel(menu.blok, d) }]; })() : []),
        menu.blok.zrodlo === 'zlecenie' ? { e: lista.filter((b) => b.rekId === menu.blok.rekId).length > 1 ? 'Usuń ten termin' : 'Zdejmij z kalendarza', f: () => void zdejmijTermin(menu.blok) }
          : { e: 'Usuń', f: () => { const id = menu.blok.rekId; setMenu(null); void usuwanie('ten blok', () => zmien('zadania', id, { usuniety: true })); } },
      ]} />}
      {okno && <FormularzBloku key={okno.zlecenie?.id ?? okno.zadanie?.id ?? 'nowy'} {...okno} bezTerminu={bezTerminu} uzyteKolory={uzyteKolory} onKopiuj={kopiuj} onWybierz={(z, zakres) => setOkno({ zlecenie: z, zakres })} onClose={() => setOkno(null)} />}
    </>
  );
}

