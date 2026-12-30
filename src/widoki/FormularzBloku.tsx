// Dodawanie i edycja bloku w planie: praca u klienta (zlecenie) albo pomiar / spotkanie / wolne (zadanie z terminem).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { dodaj, nowyId, usun, zmien } from '../db/baza';
import { useKto, useTabela, useUst } from '../db/hooki';
import { komunikat } from '../db/sesja';
import { dodajDni } from '../lib/kwoty';
import { dniPracy, KOLORY, kolorZId, koniecRobocze, PEWNOSCI, pewnoscZlecenia, podzielZakres, RODZAJE, roznicaDni, terminyZlecenia, wolnyKolor, zapisTerminow, zmianaPewnosci, type Pewnosc, type Zakres } from '../lib/plan';
import { SYSTEMY, TYPY_PRAC, type RodzajBloku, type Termin, type Zadanie, type Zlecenie } from '../lib/typy';
import { Etykieta, kl, Obszar, Okno, Pole, PoleLiczba, Przelacznik, Przycisk, Segmenty, useForm, useUsuwanie, Wybor } from '../ui/komponenty';

type Rodzaj = 'klient' | 'zadanie' | RodzajBloku;
const POLE = 'w-full min-h-11 rounded-xl border border-linia bg-karta px-3 py-2 focus:border-akcent focus:outline-none focus:ring-2 focus:ring-akcent/30';

export interface OknoBloku { zlecenie?: Zlecenie; zadanie?: Zadanie; zakres?: Zakres | null; /** termin, w który kliknięto */ terminId?: string }
/** To, co wkleja się w plan: kolejny termin tego samego zlecenia albo kopia pomiaru/spotkania. */
export interface Skopiowane { zrodlo: 'zlecenie' | 'zadanie'; rekId: string; tytul: string; kolor: string; opis?: string; dni: number }
type Wiersz = Termin & { opis: string };

export function FormularzBloku({ zlecenie: z, zadanie: t, zakres, terminId, bezTerminu, uzyteKolory, onWybierz, onKopiuj, onClose }: OknoBloku & {
  bezTerminu: Zlecenie[]; uzyteKolory: string[]; onWybierz: (z: Zlecenie, r: Zakres | null) => void; onKopiuj: (s: Skopiowane) => void; onClose: () => void;
}) {
  const ust = useUst();
  const kto = useKto();
  const wlasciciel = kto === 'wlasciciel';
  const klienci = useTabela('klienci');
  const zlecenia = useTabela('zlecenia');
  const koszty = useTabela('koszty');
  const godziny = useTabela('godziny');
  const usuwanie = useUsuwanie();
  const [terminy, setTerminy] = useState<Wiersz[]>(() => {
    const l: Termin[] = zakres ? [{ id: '1', ...zakres }] : zakres === null ? [] : z ? terminyZlecenia(z) : t?.termin ? [{ id: '1', od: t.termin, do: t.terminDo || t.termin }] : [];
    return (l.length ? l : [{ id: '1', od: '', do: '' }]).map((x) => ({ ...x, opis: x.opis ?? '' }));
  });
  const [s, ustaw, wiele] = useForm({
    rodzaj: (z ? 'klient' : t ? t.rodzaj ?? 'zadanie' : wlasciciel ? 'klient' : 'pomiar') as Rodzaj,
    nazwa: z?.klient ?? t?.tytul ?? '', klientId: z?.klientId ?? null as string | null,
    godzina: t?.godzina ?? '', zlecenieId: t?.zlecenieId ?? null as string | null, zrobione: t?.zrobione ?? false,
    kolor: (z ? z.kolor || kolorZId(z.id) : t?.kolor) || null as string | null,
    pewnosc: (z ? pewnoscZlecenia(z) : 'lead') as Pewnosc, czekaNa: z?.czekaNa ?? '',
    typPrac: z?.typPrac ?? 'Schody', system: z?.system ?? '', m2: z?.m2 ?? null as number | null, stopnie: z?.stopnie ?? null as number | null, planDni: z?.planDni ?? null as number | null,
    telefon: z?.telefon ?? '', adres: z?.adres ?? '', notatki: z?.notatki ?? t?.opis ?? '', kuba: !!z?.ekipa?.includes('wspolnik'),
  });
  const [blad, setBlad] = useState<string | null>(null);
  const [bladDat, setBladDat] = useState<string | null>(null);
  const klient = s.rodzaj === 'klient';
  const nowy = !z && !t;
  const domyslny = klient ? wolnyKolor(uzyteKolory) : RODZAJE.find((r) => r.w === s.rodzaj)?.kolor ?? 'brazowy';
  const kolor = s.kolor ?? domyslny;
  const maKoszty = !!z && (koszty.some((k) => k.zlecenieId === z.id) || godziny.some((g) => g.zlecenieId === z.id));
  const czas = dniPracy(s);

  const zDatami = terminy.filter((x) => x.od);
  const ustawTermin = (id: string, zm: Partial<Wiersz>) => setTerminy((l) => l.map((x) => (x.id === id ? { ...x, ...zm } : x)));
  const zmienOd = (x: Wiersz, v: string) => ustawTermin(x.id, { od: v, do: !v ? '' : x.od && x.do ? dodajDni(v, roznicaDni(x.od, x.do)) : klient ? koniecRobocze(v, czas) : v });
  const noweId = () => nowyId().slice(0, 8);
  const dodajTermin = () => setTerminy((l) => {
    const ost = l.reduce((a, x) => (x.do > a ? x.do : a), '');
    const od = ost ? koniecRobocze(ost, 2) : ''; // następny dzień roboczy
    return [...l, { id: noweId(), od, do: od, opis: '' }];
  });
  const podziel = (x: Wiersz) => {
    const p = podzielZakres(x, dodajDni(x.od, Math.ceil((roznicaDni(x.od, x.do) + 1) / 2)));
    if (p) setTerminy((l) => l.flatMap((y) => (y.id === x.id ? [{ ...x, ...p[0] }, { ...x, ...p[1], id: noweId(), opis: '' }] : [y])));
  };
  const wybierzKlienta = (nazwa: string) => {
    const k = klient ? klienci.find((x) => x.nazwa === nazwa) : undefined;
    wiele(k ? { nazwa, klientId: k.id, telefon: s.telefon || k.telefon, adres: s.adres || k.adres } : { nazwa, klientId: null });
  };

  const zapisz = async (cicho = false): Promise<boolean> => {
    const nazwa = s.nazwa.trim() || (klient || s.rodzaj === 'zadanie' ? '' : RODZAJE.find((r) => r.w === s.rodzaj)!.e);
    if (!nazwa) { setBlad(klient ? 'Podaj klienta albo skrót, np. „Kowalski – schody”.' : 'Podaj nazwę.'); return false; }
    if (!klient && !zDatami.length) { setBladDat('Wybierz dzień.'); return false; }
    if (zDatami.some((x) => x.do && x.do < x.od)) { setBladDat('Ostatni dzień nie może być przed pierwszym.'); return false; }
    const gotowe: Termin[] = zDatami.map((x) => ({ id: x.id, od: x.od, do: x.do || x.od, ...(x.opis.trim() ? { opis: x.opis.trim() } : {}) }));
    const etykieta = nowy ? 'Dodano do planu' : 'Zapisano w planie';
    if (klient) {
      const pola: Partial<Zlecenie> = {
        klient: nazwa, klientId: s.klientId, telefon: s.telefon, adres: s.adres, typPrac: s.typPrac, system: s.system, m2: s.m2, stopnie: s.stopnie, planDni: s.planDni, czekaNa: s.czekaNa.trim(),
        notatki: s.notatki, kolor, ekipa: s.kuba ? ['wlasciciel', 'wspolnik'] : ['wlasciciel'], ...zapisTerminow(gotowe),
      };
      if (z) await zmien('zlecenia', z.id, { ...pola, ...(s.pewnosc !== pewnoscZlecenia(z) ? zmianaPewnosci(z, s.pewnosc) : {}) }, { etykieta });
      else await dodaj('zlecenia', { opis: '', cenaM2: null, vat: ust.vatZlecen, netto: 0, brutto: 0, klientOd: kto, tryb: 'razem', udzial: null, stawka: null, ...pola, ...zmianaPewnosci({ status: 'Oferta' }, s.pewnosc) }, { etykieta });
    } else {
      const pola: Partial<Zadanie> = {
        tytul: nazwa, opis: s.notatki, termin: gotowe[0].od, terminDo: gotowe[0].do > gotowe[0].od ? gotowe[0].do : null, godzina: s.godzina || null, kolor, zlecenieId: s.zlecenieId, zrobione: s.zrobione,
        rodzaj: s.rodzaj === 'zadanie' ? null : (s.rodzaj as RodzajBloku),
      };
      if (t) await zmien('zadania', t.id, pola, { etykieta }); else await dodaj('zadania', { osoba: null, ...pola }, { etykieta });
    }
    if (!cicho) komunikat(`${etykieta}: ${nazwa}.`, 'ok', true);
    onClose();
    return true;
  };
  const doKopii = zDatami.find((x) => x.id === terminId) ?? zDatami[0];
  const kopiuj = async () => {
    if (!(await zapisz(true))) return;
    onKopiuj({ zrodlo: z ? 'zlecenie' : 'zadanie', rekId: (z ?? t)!.id, tytul: s.nazwa.trim(), kolor, opis: doKopii.opis.trim() || undefined, dni: roznicaDni(doKopii.od, doKopii.do || doKopii.od) + 1 });
  };
  const zdejmij = async () => {
    await zmien('zlecenia', z!.id, zapisTerminow([]), { etykieta: 'Zdjęto z kalendarza' });
    komunikat(`${z!.klient}: przeniesiono do „Bez terminu”.`, 'ok', true);
    onClose();
  };

  return (
    <Okno tytul={nowy ? 'Nowy blok' : 'Edycja bloku'} onClose={onClose} stopka={<>
      {!nowy && !maKoszty && <Przycisk wariant="grozny" className="mr-auto" onClick={async () => { if (await usuwanie(klient ? 'to zlecenie' : 'ten blok', () => usun(z ? 'zlecenia' : 'zadania', (z ?? t)!.id))) onClose(); }}>Usuń</Przycisk>}
      <Przycisk onClick={onClose}>Anuluj</Przycisk><Przycisk wariant="glowny" onClick={() => void zapisz()}>Zapisz</Przycisk></>}>
      {!z && <Segmenty etykieta="Rodzaj bloku" value={s.rodzaj} onChange={(v) => ustaw('rodzaj', v)}
        opcje={[...(nowy && wlasciciel ? [{ w: 'klient' as Rodzaj, e: 'Praca u klienta' }] : []), ...RODZAJE.map((r) => ({ w: r.w as Rodzaj, e: r.e })), ...(t && !t.rodzaj ? [{ w: 'zadanie' as Rodzaj, e: 'Zadanie' }] : [])]} />}
      {nowy && klient && bezTerminu.length > 0 && <Wybor etykieta="Klient z listy „Bez terminu”" value="" opcje={[{ w: '', e: '— albo wpisz nowego poniżej —' }, ...bezTerminu.map((x) => ({ w: x.id, e: x.klient }))]}
        onChange={(id) => { const x = bezTerminu.find((y) => y.id === id); const r = zDatami[0]; if (x) onWybierz(x, r ? { od: r.od, do: r.do > r.od ? r.do : koniecRobocze(r.od, dniPracy(x)) } : null); }} />}
      <Etykieta etykieta={klient ? 'Klient' : 'Nazwa'} blad={blad}>
        <input list={klient ? 'plan-klienci' : undefined} value={s.nazwa} onChange={(e) => wybierzKlienta(e.target.value)} placeholder={klient ? 'np. Kowalski – schody' : s.rodzaj === 'pomiar' ? 'np. Pomiar u Kowalskiego' : ''} className={POLE} />
        <datalist id="plan-klienci">{klienci.map((k) => <option key={k.id} value={k.nazwa} />)}</datalist>
      </Etykieta>
      <div className="space-y-2">
        {(klient ? terminy : terminy.slice(0, 1)).map((x, i) => (
          <div key={x.id} data-termin className={kl(klient && terminy.length > 1 && 'rounded-xl border p-2.5', x.id === terminId ? 'border-akcent' : 'border-linia')}>
            {klient && terminy.length > 1 && <div className="mb-1.5 flex items-center gap-2">
              <span className="shrink-0 text-sm font-semibold">Termin {i + 1}</span>
              <input aria-label={`Nazwa etapu, termin ${i + 1}`} value={x.opis} onChange={(e) => ustawTermin(x.id, { opis: e.target.value })} placeholder="etap, np. podkład" className="min-h-9 min-w-0 flex-1 rounded-lg border border-linia bg-karta px-2 text-sm" />
              <button type="button" aria-label={`Usuń termin ${i + 1}`} onClick={() => setTerminy((l) => l.filter((y) => y.id !== x.id))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-przygasz hover:bg-wglebienie">✕</button>
            </div>}
            <div className="grid grid-cols-2 gap-2">
              <Pole etykieta="Od" type="date" value={x.od} onChange={(v) => zmienOd(x, v)} />
              <Pole etykieta="Do (włącznie)" type="date" value={x.do} min={x.od || undefined} onChange={(v) => ustawTermin(x.id, { do: v })} />
            </div>
            {klient && x.od && x.do > x.od && <Przycisk maly wariant="cichy" className="mt-1" onClick={() => podziel(x)}>Podziel na dwa</Przycisk>}
          </div>
        ))}
        {bladDat && <p role="alert" className="text-sm text-zle">{bladDat}</p>}
        <div className="flex flex-wrap gap-2">
          {klient && zDatami.length > 0 && <Przycisk maly onClick={dodajTermin}>+ Kolejny termin</Przycisk>}
          {!nowy && zDatami.length > 0 && <Przycisk maly onClick={() => void kopiuj()}>Kopiuj i wklej w kalendarzu</Przycisk>}
        </div>
      </div>
      {klient && !zDatami.length && <p className="-mt-1 text-xs text-przygasz">Bez daty wpis trafi na listę „Bez terminu”.</p>}

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-przygasz">Kolor</legend>
        <div className="flex flex-wrap gap-1.5">
          {KOLORY.map((k) => <button key={k.w} type="button" aria-label={k.e} title={k.e} aria-pressed={kolor === k.w} onClick={() => ustaw('kolor', k.w)} style={{ background: k.tlo, color: k.tekst }}
            className={kl('grid h-10 w-10 place-items-center rounded-full text-lg', kolor === k.w && 'ring-2 ring-tekst ring-offset-2 ring-offset-tlo')}>{kolor === k.w ? '✓' : ''}</button>)}
        </div>
      </fieldset>

      {klient ? <>
        {z?.status !== 'W realizacji' && <div>
          <span className="mb-1 block text-sm font-medium text-przygasz">Jak pewne</span>
          <Segmenty etykieta="Pewność" value={s.pewnosc} onChange={(v) => wiele({ pewnosc: v, ...(v === 'pewne' ? { kuba: true } : {}) })} opcje={PEWNOSCI.map((p) => ({ w: p.w, e: p.e }))} />
          <p className="mt-1 text-xs text-przygasz">{PEWNOSCI.find((p) => p.w === s.pewnosc)!.opis}.{s.pewnosc === 'pewne' ? ' Zlecenie dostanie status „Zaakceptowane”.' : ''}</p>
        </div>}
        <Pole etykieta="Czeka na…" value={s.czekaNa} onChange={(v) => ustaw('czekaNa', v)} placeholder="np. wylewki, inna ekipa, decyzja klienta" />
        <div className="grid grid-cols-2 gap-2">
          <Pole etykieta="Telefon" type="tel" value={s.telefon} onChange={(v) => ustaw('telefon', v)} />
          <Pole etykieta="Adres / miejscowość" value={s.adres} onChange={(v) => ustaw('adres', v)} />
        </div>
        <Obszar etykieta="Notatki" value={s.notatki} onChange={(v) => ustaw('notatki', v)} wiersze={2} />
        <details className="rounded-xl border border-linia p-3">
          <summary className="font-medium">Zakres prac i ekipa</summary>
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Wybor etykieta="Rodzaj prac" value={s.typPrac} opcje={[...new Set([...TYPY_PRAC, s.typPrac])]} onChange={(v) => ustaw('typPrac', v)} />
              <Wybor etykieta="System Festfloor" value={s.system} opcje={[{ w: '', e: '— nie wiadomo —' }, ...[...new Set([...SYSTEMY, s.system])].filter(Boolean)]} onChange={(v) => ustaw('system', v)} />
              <PoleLiczba etykieta="Schody" jedn="stopni" min={0} value={s.stopnie} onChange={(v) => ustaw('stopnie', v)} />
              <PoleLiczba etykieta="Powierzchnia" jedn="m²" min={0} value={s.m2} onChange={(v) => ustaw('m2', v)} />
            </div>
            <PoleLiczba etykieta="Ile dni pracy" jedn="dni" min={0} value={s.planDni} placeholder={String(czas)} onChange={(v) => ustaw('planDni', v)} podpowiedz="Długość bloku przy wstawianiu z listy „Bez terminu”. Potem rozciągasz go w kalendarzu." />
            <Przelacznik etykieta={`${ust.ludzie.wspolnik.imie} pracuje przy tym`} opis="Tylko wtedy widzi to zlecenie." value={s.kuba} onChange={(v) => ustaw('kuba', v)} />
          </div>
        </details>
        {z && <div className="flex flex-wrap gap-2">
          {s.telefon && <a href={`tel:${s.telefon.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-11 items-center rounded-xl border border-linia bg-karta px-4 font-medium">Zadzwoń</a>}
          <Link to={`/zlecenia/${z.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-linia bg-karta px-4 font-medium">Karta zlecenia ›</Link>
          {zDatami.length > 0 && <Przycisk onClick={zdejmij}>Zdejmij z kalendarza</Przycisk>}
        </div>}
        {maKoszty && <p className="text-xs text-przygasz">To zlecenie ma koszty lub godziny, więc usuniesz je tylko w karcie zlecenia.</p>}
      </> : <>
        <div className="grid grid-cols-2 gap-2">
          <Pole etykieta="Godzina (opcjonalnie)" type="time" value={s.godzina} onChange={(v) => ustaw('godzina', v)} />
          <Wybor etykieta="Dotyczy zlecenia" value={s.zlecenieId ?? ''} opcje={[{ w: '', e: '— żadnego —' }, ...zlecenia.map((x) => ({ w: x.id, e: x.klient }))]} onChange={(v) => ustaw('zlecenieId', v || null)} />
        </div>
        <Obszar etykieta="Notatki" value={s.notatki} onChange={(v) => ustaw('notatki', v)} wiersze={2} />
        {t && <Przelacznik etykieta="Zrobione" value={s.zrobione} onChange={(v) => ustaw('zrobione', v)} />}
      </>}
    </Okno>
  );
}
