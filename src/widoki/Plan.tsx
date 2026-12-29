import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { zmien, zmienUstawienia } from '../db/baza';
import { imie, useKto, useTabela, useUst } from '../db/hooki';
import { komunikat } from '../db/sesja';
import { dzis, fmtData, fmtIlosc } from '../lib/kwoty';
import {
  biezacyTydzien, dniPlanu, etykietaTygodnia, pewnoscZlecenia, PEWNOSCI, przesunTydzien, tydzienZDaty, tydzienZlecenia, ulozNaOsi,
  type Ciag, type Obciazenie, type Pewnosc, type Tydzien,
} from '../lib/plan';
import type { Zlecenie } from '../lib/typy';
import { kl, Naglowek, pasuje, Przycisk, Pusto, Segmenty, usePytanie, Wybor, Znaczek } from '../ui/komponenty';
import { FormularzPlanu } from './FormularzPlanu';

const BEZ = 'bez', ZALEGLE = 'zalegle';
const SZEROKOSC = 15; // rem
const ODSTEP = 0.75; // rem
const STYL: Record<Pewnosc, { ramka: string; ton: 'dobrze' | 'uwaga' | 'szary'; opis: string }> = {
  pewne: { ramka: 'border-l-dobrze', ton: 'dobrze', opis: 'Pewne' },
  prawdopodobne: { ramka: 'border-l-uwaga', ton: 'uwaga', opis: 'Prawdopodobne' },
  lead: { ramka: 'border-l-przygasz border-dashed', ton: 'szary', opis: 'Lead' },
};

function rozmiar(z: Zlecenie): string {
  return [z.stopnie ? `${fmtIlosc(z.stopnie)} stopni` : '', z.m2 ? `${fmtIlosc(z.m2)} m²` : ''].filter(Boolean).join(' · ');
}

function PasekObciazenia({ o, pojemnosc }: { o: Obciazenie; pojemnosc: number }) {
  const skala = Math.max(pojemnosc, o.razem, 1);
  const nadmiar = o.razem - pojemnosc;
  return (
    <div className="mt-1.5">
      <div role="img" aria-label={`Pewne ${o.pewne} dni, prawdopodobne ${o.prawdopodobne} dni, limit ${pojemnosc}`} className={kl('flex h-2 overflow-hidden rounded-full bg-linia', nadmiar > 0 && 'ring-1 ring-zle')}>
        <div className="bg-dobrze" style={{ width: `${(o.pewne / skala) * 100}%` }} />
        <div className="bg-uwaga/70" style={{ width: `${(o.prawdopodobne / skala) * 100}%` }} />
      </div>
      <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-xs text-przygasz">
        <span>{o.razem > 0 ? <>{fmtIlosc(o.pewne)} z {pojemnosc} d pewne{o.prawdopodobne > 0 && <> · +{fmtIlosc(o.prawdopodobne)} d możliwe</>}</> : `wolne ${pojemnosc} d`}</span>
        {nadmiar > 0 ? <span className="font-medium text-zle">ponad moce o {fmtIlosc(nadmiar)} d</span> : o.leady > 0 ? <span>leady {fmtIlosc(o.leady)} d</span> : null}
      </div>
    </div>
  );
}

function KartaPlanu({ z, edytuj, ruchomy, mysz, onOtworz, onPrzesun, onDragStart, onDragEnd, mozePrzed, ukryjKlienta }: {
  z: Zlecenie; edytuj: boolean; ruchomy: boolean; mysz: boolean; mozePrzed: boolean; ukryjKlienta?: boolean;
  onOtworz: () => void; onPrzesun: (kier: -1 | 1) => void; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void;
}) {
  const p = pewnoscZlecenia(z);
  const st = STYL[p];
  const dni = dniPlanu(z);
  const rozjazd = !!z.dataStart && tydzienZDaty(z.dataStart) !== tydzienZlecenia(z);
  return (
    <div draggable={ruchomy && mysz} onDragStart={onDragStart} onDragEnd={onDragEnd}
      className={kl('rounded-xl border border-l-4 border-linia bg-karta p-2.5 shadow-sm', st.ramka, ruchomy && mysz && 'cursor-grab active:cursor-grabbing')}>
      <button type="button" onClick={onOtworz} className="block w-full text-left">
        <Znaczek ton={st.ton}>{st.opis}</Znaczek>
        <div className="mt-1 break-words font-semibold leading-snug">{ukryjKlienta ? '•••' : z.klient || '(bez nazwy)'}</div>
        <div className="mt-0.5 text-sm text-przygasz">{[z.typPrac, rozmiar(z), dni ? `ok. ${fmtIlosc(dni)} d` : ''].filter(Boolean).join(' · ')}</div>
        {z.adres && <div className="truncate text-sm text-przygasz">{z.adres}</div>}
        {z.czekaNa && <div className="mt-1 rounded-md bg-uwaga/15 px-1.5 py-0.5 text-sm text-uwaga">Czeka na: {z.czekaNa}</div>}
        {z.status === 'W realizacji' && <div className="mt-1 text-xs font-medium text-przygasz">W realizacji</div>}
        {rozjazd && <div className="mt-1 text-xs text-uwaga">Data w zleceniu: {fmtData(z.dataStart)}</div>}
      </button>
      {edytuj && ruchomy && (
        <div className="mt-1.5 flex justify-between">
          <Przycisk maly className="min-w-11" aria-label={`Przesuń ${z.klient} o tydzień wcześniej`} disabled={!mozePrzed} onClick={() => onPrzesun(-1)}>‹</Przycisk>
          <Przycisk maly className="min-w-11" aria-label={`Przesuń ${z.klient} o tydzień później`} onClick={() => onPrzesun(1)}>›</Przycisk>
        </div>
      )}
    </div>
  );
}

function CiagDalszy({ c, onOtworz }: { c: Ciag; onOtworz: () => void }) {
  const st = STYL[pewnoscZlecenia(c.zlecenie)];
  return (
    <button type="button" onClick={onOtworz} className={kl('block w-full rounded-xl border border-l-4 border-dashed border-linia bg-karta/50 p-2 text-left', st.ramka)}>
      <div className="truncate text-sm font-medium">{c.zlecenie.klient}</div>
      <div className="text-xs text-przygasz">ciąg dalszy, tydzień {c.nr} z {c.z} · {fmtIlosc(c.dni)} d</div>
    </button>
  );
}

export default function Plan() {
  const ust = useUst();
  const kto = useKto();
  const nav = useNavigate();
  const pytaj = usePytanie();
  const zlecenia = useTabela('zlecenia');
  const wlasciciel = kto === 'wlasciciel';
  const pojemnosc = ust.planPojemnosc ?? 5;
  const teraz = biezacyTydzien(dzis());
  const [ile, setIle] = useState(16);
  const [filtr, setFiltr] = useState<'wszystko' | 'mozliwe' | 'pewne'>('wszystko');
  const [szukaj, setSzukaj] = useState('');
  const [okno, setOkno] = useState<{ z?: Zlecenie; tydzien?: string } | null>(null);
  const [przeciagany, setPrzeciagany] = useState<string | null>(null);
  const [nad, setNad] = useState<string | null>(null);
  const mysz = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

  const uklad = useMemo(() => ulozNaOsi(zlecenia, teraz, ile, pojemnosc), [zlecenia, teraz, ile, pojemnosc]);
  const widoczna = (z: Zlecenie) => {
    const p = pewnoscZlecenia(z);
    return (filtr === 'wszystko' || (filtr === 'mozliwe' && p !== 'lead') || (filtr === 'pewne' && p === 'pewne')) && pasuje(szukaj, z.klient, z.adres, z.telefon, z.typPrac, z.czekaNa, z.notatki);
  };
  const licz = (p: Pewnosc) => zlecenia.filter((z) => z.status !== 'Zakończone' && pewnoscZlecenia(z) === p).length;

  const otworz = (z: Zlecenie) => (wlasciciel ? setOkno({ z }) : nav(`/zlecenia/${z.id}`));
  const przenies = async (z: Zlecenie, cel: Tydzien | null) => {
    if (!wlasciciel || z.status === 'W realizacji') return;
    if ((tydzienZlecenia(z) ?? null) === cel) return;
    let zmiana: Partial<Zlecenie> = { planTydzien: cel ?? '' };
    if (z.dataStart && tydzienZDaty(z.dataStart) !== cel) {
      const odp = await pytaj({
        tytul: 'Przenieść też datę realizacji?', tresc: `To zlecenie ma ustaloną datę startu ${fmtData(z.dataStart)}. Zostawić ją (zmieni się tylko plan) czy usunąć z zlecenia?`,
        opcje: [{ w: 'plan', e: 'Tylko plan, datę zostaw', grozne: false }, { w: 'data', e: 'Usuń datę z zlecenia', grozne: true }],
      });
      if (!odp) return;
      if (odp === 'data') zmiana = { ...zmiana, dataStart: null, dataKoniec: null };
    }
    await zmien('zlecenia', z.id, zmiana, { etykieta: 'Przesunięto w planie' });
    komunikat(`${z.klient}: ${cel ? etykietaTygodnia(cel).pelna : 'bez terminu'}.`, 'ok', true);
  };
  const przesunStrzalka = (z: Zlecenie, kier: -1 | 1) => {
    const t = tydzienZlecenia(z);
    return przenies(z, t ? przesunTydzien(t, kier) : kier === 1 ? teraz : null);
  };
  const upusc = (e: React.DragEvent, cel: Tydzien | null) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || przeciagany;
    setNad(null); setPrzeciagany(null);
    const z = zlecenia.find((x) => x.id === id);
    if (z) void przenies(z, cel);
  };
  const cel = (klucz: string, t: Tydzien | null) => wlasciciel ? {
    onDragOver: (e: React.DragEvent) => { if (przeciagany) { e.preventDefault(); setNad(klucz); } },
    onDragLeave: () => setNad((n) => (n === klucz ? null : n)),
    onDrop: (e: React.DragEvent) => upusc(e, t),
  } : {};
  const karta = (z: Zlecenie, mozePrzed: boolean) => (
    <KartaPlanu key={z.id} z={z} edytuj={wlasciciel} ruchomy={wlasciciel && z.status !== 'W realizacji'} mysz={mysz} mozePrzed={mozePrzed} onOtworz={() => otworz(z)}
      onPrzesun={(k) => void przesunStrzalka(z, k)} onDragStart={(e) => { e.dataTransfer.setData('text/plain', z.id); e.dataTransfer.effectAllowed = 'move'; setPrzeciagany(z.id); }} onDragEnd={() => { setPrzeciagany(null); setNad(null); }} />
  );

  const kolumna = ({ klucz, tydzien, naglowek, podpis, dol, gora, dodaj, dzis: dziś, ostrzezenie, dzieci }: { klucz: string; tydzien: Tydzien | null; naglowek: string; podpis?: string; gora?: React.ReactNode; dol?: React.ReactNode; dodaj?: boolean; dzis?: boolean; ostrzezenie?: boolean; dzieci: React.ReactNode }) => (
    <section key={klucz} aria-label={naglowek} {...cel(klucz, tydzien)} style={{ width: `${SZEROKOSC}rem` }}
      className={kl('shrink-0 rounded-2xl border p-2 transition-colors', nad === klucz ? 'border-akcent bg-akcent-tlo/50' : 'border-linia bg-wglebienie/50', dziś && 'ring-2 ring-akcent/60', ostrzezenie && 'border-uwaga/60')}>
      <header className="px-1 pb-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-semibold">{naglowek}</h2>
          {dziś && <Znaczek ton="akcent">teraz</Znaczek>}
          {podpis && <span className="text-xs text-przygasz">{podpis}</span>}
        </div>
        {gora}
      </header>
      <div className="min-h-16 space-y-2">{dzieci}</div>
      {dol}
      {dodaj && wlasciciel && <Przycisk maly wariant="cichy" className="mt-2 w-full" onClick={() => setOkno({ tydzien: tydzien ?? '' })}>+ Dodaj tutaj</Przycisk>}
    </section>
  );

  // wiersz z nazwami miesięcy nad kolumnami (kolumny tego samego miesiąca są grupowane)
  const prefiks = 1 + (uklad.zalegle.length ? 1 : 0);
  const grupy = useMemo(() => {
    const g: { nazwa: string; n: number }[] = [];
    for (const k of uklad.kolumny) {
      const e = etykietaTygodnia(k.tydzien);
      if (g.length && g[g.length - 1].nazwa === e.miesiacNazwa) g[g.length - 1].n++; else g.push({ nazwa: e.miesiacNazwa, n: 1 });
    }
    return g;
  }, [uklad.kolumny]);
  const szer = (n: number) => `${n * SZEROKOSC + (n - 1) * ODSTEP}rem`;
  const pusty = zlecenia.every((z) => z.status === 'Zakończone');

  return (
    <>
      <Naglowek tytul="Plan" akcje={wlasciciel && <Przycisk wariant="glowny" onClick={() => setOkno({})}>+ Dodaj do planu</Przycisk>} />
      <p className="mb-3 text-sm text-przygasz">Kolumny to tygodnie. {wlasciciel ? (mysz ? 'Przeciągnij kafelek do innego tygodnia albo użyj strzałek ‹ ›.' : 'Przesuwaj kafelki strzałkami ‹ › albo dotknij, żeby edytować.') : 'Widzisz zlecenia, przy których pracujesz.'}</p>

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {PEWNOSCI.map((p) => (
          <span key={p.w} className="inline-flex items-center gap-1.5 text-sm" title={p.opis}>
            <span className={kl('h-4 w-1.5 rounded-sm', p.w === 'pewne' && 'bg-dobrze', p.w === 'prawdopodobne' && 'bg-uwaga', p.w === 'lead' && 'border border-dashed border-przygasz')} />
            <strong className="font-medium">{p.e}</strong> <span className="text-przygasz">({licz(p.w)})</span>
          </span>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div className="w-full max-w-full overflow-x-auto sm:w-auto"><Segmenty etykieta="Pokaż" value={filtr} onChange={setFiltr} opcje={[{ w: 'wszystko', e: 'Wszystko' }, { w: 'mozliwe', e: 'Bez leadów' }, { w: 'pewne', e: 'Tylko pewne' }]} /></div>
        <label className="min-w-[10rem] flex-1"><span className="sr-only">Szukaj</span>
          <input type="search" placeholder="Szukaj klienta…" value={szukaj} onChange={(e) => setSzukaj(e.target.value)} className="min-h-11 w-full rounded-xl border border-linia bg-karta px-3 py-2" /></label>
        {wlasciciel && <Wybor klasa="w-44" etykieta="Moce na tydzień" value={pojemnosc} opcje={[3, 4, 5, 6, 7].map((d) => ({ w: d, e: `${d} dni robocze` }))} onChange={(v) => void zmienUstawienia({ planPojemnosc: v })} />}
      </div>

      {pusty && <Pusto tytul="Plan jest pusty" opis="Dodaj klientów, którzy czekają na realizację, także tych, których termin dopiero się wyklaruje. Zacznij od kolumny „Bez terminu”." akcja={wlasciciel ? <Przycisk wariant="glowny" onClick={() => setOkno({})}>+ Dodaj do planu</Przycisk> : undefined} />}

      <div className="przewijanie-x -mx-4 px-4 pb-3 lg:mx-0 lg:px-0" style={{ scrollSnapType: 'x proximity' }}>
        <div className="w-max">
          <div className="mb-1.5 flex" style={{ gap: `${ODSTEP}rem` }} aria-hidden>
            <div style={{ width: szer(prefiks) }} />
            {grupy.map((g, i) => <div key={i} style={{ width: szer(g.n) }} className="border-b border-linia px-1 pb-0.5 text-xs font-semibold uppercase tracking-wide text-przygasz">{g.nazwa}</div>)}
          </div>
          <div className="flex items-start" style={{ gap: `${ODSTEP}rem` }}>
            {kolumna({ klucz: BEZ, tydzien: null, naglowek: 'Bez terminu', podpis: `${uklad.bez.filter(widoczna).length}`, dodaj: true,
              gora: <p className="text-xs text-przygasz">Leady i prace do zaplanowania</p>, dzieci: uklad.bez.filter(widoczna).map((z) => karta(z, false)) })}
            {uklad.zalegle.length > 0 && kolumna({ klucz: ZALEGLE, tydzien: null, ostrzezenie: true, naglowek: 'Zaległe', podpis: `${uklad.zalegle.filter(widoczna).length}`,
              gora: <p className="text-xs text-uwaga">Termin minął, a prace niezakończone</p>, dzieci: uklad.zalegle.filter(widoczna).map((z) => karta(z, false)) })}
            {uklad.kolumny.map((k, i) => {
              const e = etykietaTygodnia(k.tydzien);
              return kolumna({
                klucz: k.tydzien, tydzien: k.tydzien, naglowek: e.zakres, podpis: `tydz. ${e.numer}`, dodaj: true, dzis: k.tydzien === teraz,
                gora: <PasekObciazenia o={k.obciazenie} pojemnosc={pojemnosc} />,
                dzieci: <>
                  {k.zlecenia.filter(widoczna).map((z) => karta(z, i > 0))}
                  {k.ciagi.filter((c) => widoczna(c.zlecenie)).map((c) => <CiagDalszy key={c.zlecenie.id + c.nr} c={c} onOtworz={() => otworz(c.zlecenie)} />)}
                </>,
              });
            })}
            <div className="shrink-0 self-start pt-8"><Przycisk onClick={() => setIle(ile + 4)}>+ 4 tygodnie</Przycisk></div>
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-przygasz">Pasek pod datą pokazuje obłożenie tygodnia: zielone to prace pewne, żółte prawdopodobne. Leady nie liczą się do obłożenia. Praca dłuższa niż tydzień ma blady „ciąg dalszy” w kolejnych tygodniach. {imie(ust, 'wlasciciel')} i {imie(ust, 'wspolnik')} pracują razem, więc czas liczy się raz.</p>
      {okno && <FormularzPlanu z={okno.z} tydzien={okno.tydzien} onClose={() => setOkno(null)} />}
    </>
  );
}
