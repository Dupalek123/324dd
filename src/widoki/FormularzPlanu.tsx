// Dodawanie i edycja wpisu na tablicy planowania (wpis to zlecenie w statusie „Oferta” albo „Zaakceptowane”).
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { dodaj, usun, zmien } from '../db/baza';
import { useKto, useTabela, useUst } from '../db/hooki';
import { komunikat } from '../db/sesja';
import { dzis, fmtData } from '../lib/kwoty';
import {
  biezacyTydzien, dniPlanu, etykietaTygodnia, PEWNOSCI, pewnoscZlecenia, tydzienZlecenia, tygodnieOd, zmianaPewnosci, type Pewnosc,
} from '../lib/plan';
import { SYSTEMY, TYPY_PRAC, type Zlecenie } from '../lib/typy';
import { Etykieta, Obszar, Okno, Pole, PoleLiczba, Przelacznik, Przycisk, Segmenty, useForm, useUsuwanie, Wybor, Znaczek } from '../ui/komponenty';

interface Szkic {
  klient: string; klientId: string | null; telefon: string; adres: string; typPrac: string; system: string;
  m2: number | null; stopnie: number | null; planDni: number | null; tydzien: string; pewnosc: Pewnosc; czekaNa: string; notatki: string; kuba: boolean;
}

export function FormularzPlanu({ z, tydzien, onClose }: { z?: Zlecenie; tydzien?: string; onClose: () => void }) {
  const ust = useUst();
  const kto = useKto();
  const klienci = useTabela('klienci');
  const koszty = useTabela('koszty');
  const godziny = useTabela('godziny');
  const usuwanie = useUsuwanie();
  const pojemnosc = ust.planPojemnosc ?? 5;
  const zablokowane = z?.status === 'W realizacji';
  const [s, ustaw, wiele] = useForm<Szkic>({
    klient: z?.klient ?? '', klientId: z?.klientId ?? null, telefon: z?.telefon ?? '', adres: z?.adres ?? '', typPrac: z?.typPrac ?? 'Schody', system: z?.system ?? '',
    m2: z?.m2 ?? null, stopnie: z?.stopnie ?? null, planDni: z?.planDni ?? null, tydzien: (z ? tydzienZlecenia(z) : tydzien) ?? '',
    pewnosc: z ? pewnoscZlecenia(z) : 'lead', czekaNa: z?.czekaNa ?? '', notatki: z?.notatki ?? '', kuba: z ? !!z.ekipa?.includes('wspolnik') : false,
  });
  const [blad, setBlad] = useState<string | null>(null);

  const tygodnie = useMemo(() => {
    const lista = tygodnieOd(biezacyTydzien(dzis()), 40);
    if (s.tydzien && !lista.includes(s.tydzien)) lista.unshift(s.tydzien);
    return lista.sort();
  }, [s.tydzien]);
  const podpowiedz = dniPlanu({ planDni: null, m2: s.m2, stopnie: s.stopnie, dataStart: z?.dataStart ?? null, dataKoniec: z?.dataKoniec ?? null });
  const maKoszty = !!z && (koszty.some((k) => k.zlecenieId === z.id) || godziny.some((g) => g.zlecenieId === z.id));
  const wybierzKlienta = (nazwa: string) => {
    const k = klienci.find((x) => x.nazwa === nazwa);
    if (k) wiele({ klient: nazwa, klientId: k.id, telefon: s.telefon || k.telefon, adres: s.adres || k.adres }); else wiele({ klient: nazwa, klientId: null });
  };

  const zapisz = async () => {
    if (!s.klient.trim()) { setBlad('Podaj nazwę klienta albo skrót, np. „Schody – Kowalski”.'); return; }
    const wspolne: Partial<Zlecenie> = {
      klient: s.klient.trim(), klientId: s.klientId, telefon: s.telefon, adres: s.adres, typPrac: s.typPrac, system: s.system, m2: s.m2, stopnie: s.stopnie, planDni: s.planDni,
      czekaNa: s.czekaNa.trim(), notatki: s.notatki, ekipa: s.kuba ? ['wlasciciel', 'wspolnik'] : ['wlasciciel'],
      ...(zablokowane ? {} : { planTydzien: s.tydzien }),
    };
    if (z) {
      const pewnosc = !zablokowane && s.pewnosc !== pewnoscZlecenia(z) ? zmianaPewnosci(z, s.pewnosc) : {};
      await zmien('zlecenia', z.id, { ...pewnosc, ...wspolne }, { etykieta: 'Zapisano wpis planu' });
    } else {
      const baza: Partial<Zlecenie> = {
        opis: '', cenaM2: null, vat: ust.vatZlecen, netto: 0, brutto: 0, status: 'Oferta', dataStart: null, dataKoniec: null, klientOd: kto, tryb: 'razem', udzial: null, stawka: null,
      };
      await dodaj('zlecenia', { ...baza, ...zmianaPewnosci({ status: 'Oferta', pewnosc: null, ekipa: ['wlasciciel'] }, s.pewnosc), ...wspolne }, { etykieta: 'Dodano do planu' });
    }
    komunikat(z ? 'Zapisano wpis planu.' : 'Dodano do planu.', 'ok', true);
    onClose();
  };

  return (
    <Okno tytul={z ? 'Wpis w planie' : 'Dodaj do planu'} onClose={onClose} stopka={<>
      {z && !maKoszty && !zablokowane && <Przycisk wariant="grozny" className="mr-auto" onClick={async () => { if (await usuwanie('wpis z planu', () => usun('zlecenia', z.id))) onClose(); }}>Usuń</Przycisk>}
      <Przycisk onClick={onClose}>Anuluj</Przycisk><Przycisk wariant="glowny" onClick={zapisz}>Zapisz</Przycisk></>}>
      <Etykieta etykieta="Klient" blad={blad}>
        <input list="plan-klienci" value={s.klient} onChange={(e) => wybierzKlienta(e.target.value)} autoFocus={!z} placeholder="np. Kowalski – schody"
          className="w-full min-h-11 rounded-xl border border-linia bg-karta px-3 py-2 focus:border-akcent focus:outline-none focus:ring-2 focus:ring-akcent/30" />
        <datalist id="plan-klienci">{klienci.map((k) => <option key={k.id} value={k.nazwa} />)}</datalist>
      </Etykieta>
      <div className="grid grid-cols-3 gap-2">
        <Wybor etykieta="Rodzaj prac" value={s.typPrac} opcje={[...TYPY_PRAC, ...(s.typPrac && !(TYPY_PRAC as readonly string[]).includes(s.typPrac) ? [s.typPrac] : [])]} onChange={(v) => ustaw('typPrac', v)} />
        <PoleLiczba etykieta="Schody" jedn="stopni" min={0} value={s.stopnie} onChange={(v) => ustaw('stopnie', v)} />
        <PoleLiczba etykieta="Powierzchnia" jedn="m²" min={0} value={s.m2} onChange={(v) => ustaw('m2', v)} />
      </div>

      {zablokowane
        ? <p className="rounded-xl bg-wglebienie px-3 py-2 text-sm">To zlecenie jest w realizacji, więc termin i pewność są zablokowane. Zmienisz je w karcie zlecenia.</p>
        : <>
          <Wybor etykieta="Kiedy (tydzień)" value={s.tydzien} opcje={[{ w: '', e: 'Bez terminu' }, ...tygodnie.map((t) => ({ w: t, e: `${etykietaTygodnia(t).pelna} (tydz. ${etykietaTygodnia(t).numer})` }))]} onChange={(v) => ustaw('tydzien', v)} />
          <div>
            <span className="mb-1 block text-sm font-medium text-przygasz">Jak pewne</span>
            <Segmenty etykieta="Pewność" value={s.pewnosc} onChange={(v) => wiele({ pewnosc: v, ...(v === 'pewne' ? { kuba: true } : {}) })} opcje={PEWNOSCI.map((p) => ({ w: p.w, e: p.e }))} />
            <p className="mt-1 text-xs text-przygasz">{PEWNOSCI.find((p) => p.w === s.pewnosc)?.opis}. {s.pewnosc === 'pewne' ? 'Wpis zostanie zleceniem ze statusem „Zaakceptowane”.' : 'Nie liczy się jeszcze do przychodów ani do „zleceń w toku”.'}</p>
          </div>
        </>}
      <Pole etykieta="Czeka na…" value={s.czekaNa} onChange={(v) => ustaw('czekaNa', v)} placeholder="np. wylewki, inna ekipa, decyzja klienta" podpowiedz="Krótka notatka widoczna na kafelku" />
      <PoleLiczba etykieta="Czas pracy" jedn="dni rob." min={0} value={s.planDni} placeholder={podpowiedz ? String(podpowiedz) : ''} onChange={(v) => ustaw('planDni', v)}
        podpowiedz={`${podpowiedz && s.planDni == null ? `Bez wpisu przyjmę ok. ${podpowiedz} dni. ` : ''}Tydzień mieści ${pojemnosc} dni, dłuższa praca rozciągnie się na kolejne tygodnie.`} />
      <div className="grid grid-cols-2 gap-2">
        <Pole etykieta="Telefon" type="tel" value={s.telefon} onChange={(v) => ustaw('telefon', v)} />
        <Pole etykieta="Adres / miejscowość" value={s.adres} onChange={(v) => ustaw('adres', v)} />
      </div>
      <Wybor etykieta="System Festfloor" value={s.system} opcje={[{ w: '', e: '— jeszcze nie wiadomo —' }, ...SYSTEMY.map((x) => ({ w: x as string, e: x as string }))]} onChange={(v) => ustaw('system', v)} />
      <Przelacznik etykieta={`${ust.ludzie.wspolnik.imie} pracuje przy tym`} opis="Wspólnik widzi tylko zlecenia, w których jest w ekipie." value={s.kuba} onChange={(v) => ustaw('kuba', v)} />
      <Obszar etykieta="Notatki" value={s.notatki} onChange={(v) => ustaw('notatki', v)} wiersze={2} />
      {z && <div className="flex flex-wrap items-center gap-3 text-sm">
        <Link to={`/zlecenia/${z.id}`} className="text-akcent underline-offset-2 hover:underline">Otwórz kartę zlecenia ›</Link>
        {z.dataStart && <Znaczek ton="akcent">Data startu: {fmtData(z.dataStart)}</Znaczek>}
        {maKoszty && <span className="text-przygasz">Ma koszty lub godziny – usuniesz je w karcie zlecenia.</span>}
      </div>}
    </Okno>
  );
}
