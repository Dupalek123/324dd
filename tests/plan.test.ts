import { describe, expect, it } from 'vitest';
import {
  blokZadania, bloki, data, dniPracy, dzienTygodnia, KOLORY, koloryDni, kolorZId, koniecRobocze, numerTygodnia, opisZakresu, pewnoscZlecenia, poniedzialek, przesunMiesiac, przesunZakres,
  roznicaDni, rozciagnij, segmentyTygodnia, siatkaMiesiaca, tygodnieOd, wolnyKolor, zakresTygodnia, zakresZlecenia, podzielZakres, terminyZlecenia, zapisTerminow, zmianaPewnosci, type Blok,
} from '../src/lib/plan';
import type { Zadanie, Zlecenie } from '../src/lib/typy';

let n = 0;
const zl = (p: Partial<Zlecenie> = {}): Zlecenie => ({
  id: 'z' + ++n, _ts: {}, _zm: 0, utworzono: 0, utworzyl: 'wlasciciel', klient: 'Klient ' + n, telefon: '', adres: '', opis: '', system: '', typPrac: 'Schody', m2: null, cenaM2: null, vat: 8,
  netto: 0, brutto: 0, status: 'Oferta', dataStart: null, dataKoniec: null, klientOd: 'wlasciciel', tryb: 'razem', udzial: null, stawka: null, ekipa: ['wlasciciel'], notatki: '', ...p,
});
const zad = (p: Partial<Zadanie> = {}): Zadanie => ({ id: 't' + ++n, _ts: {}, _zm: 0, utworzono: 0, utworzyl: 'wlasciciel', tytul: 'Zadanie', opis: '', termin: null, osoba: null, zlecenieId: null, zrobione: false, ...p });
const b = (id: string, od: string, doo: string): Blok => ({ id, rekId: id, od, do: doo, zrodlo: 'zlecenie', tytul: id, kolor: 'czerwony', pewnosc: 'pewne', gotowe: false });

describe('daty', () => {
  it('odrzuca niepoprawne daty', () => {
    expect(data('2027-01-05')).toBe('2027-01-05');
    for (const x of ['', null, undefined, '2027-02-30', '2027-13-01', 'śmieci']) expect(data(x)).toBeNull();
  });
  it('poniedziałek, dzień tygodnia, różnica (także zmiana czasu i roku)', () => {
    expect(poniedzialek('2027-01-01')).toBe('2026-12-28');
    expect(poniedzialek('2027-01-04')).toBe('2027-01-04');
    expect(dzienTygodnia('2027-01-10')).toBe(6);
    expect(roznicaDni('2027-03-27', '2027-03-29')).toBe(2);
    expect(roznicaDni('2027-01-02', '2026-12-31')).toBe(-2);
    expect(tygodnieOd('2027-03-22', 3)).toEqual(['2027-03-22', '2027-03-29', '2027-04-05']);
  });
  it('opisy i numery', () => {
    expect(numerTygodnia('2026-12-28')).toBe(53);
    expect(numerTygodnia('2027-01-04')).toBe(1);
    expect(zakresTygodnia('2027-01-04')).toBe('4–10 sty');
    expect(zakresTygodnia('2026-12-28')).toBe('28 gru – 3 sty');
    expect(opisZakresu('2027-01-05', '2027-01-05')).toBe('5 stycznia');
    expect(opisZakresu('2027-01-05', '2027-01-09')).toBe('5–9 stycznia');
    expect(opisZakresu('2027-01-29', '2027-02-03')).toBe('29 stycznia – 3 lutego');
    expect(przesunMiesiac('2026-12', 1)).toBe('2027-01');
    expect(przesunMiesiac('2027-01', -1)).toBe('2026-12');
  });
  it('siatka miesiąca to pełne tygodnie obejmujące cały miesiąc', () => {
    const s = siatkaMiesiaca('2027-01');
    expect(s[0][0]).toBe('2026-12-28');
    expect(s.at(-1)![6]).toBe('2027-01-31');
    expect(s).toHaveLength(5);
    expect(siatkaMiesiaca('2027-02')).toHaveLength(4); // luty 2027 zaczyna się w poniedziałek
    expect(siatkaMiesiaca('2027-05')).toHaveLength(6);
  });
  it('koniec pracy liczony w dniach roboczych omija weekend', () => {
    expect(koniecRobocze('2027-01-04', 1)).toBe('2027-01-04');
    expect(koniecRobocze('2027-01-04', 5)).toBe('2027-01-08');
    expect(koniecRobocze('2027-01-04', 7)).toBe('2027-01-12');
    expect(koniecRobocze('2027-01-07', 3)).toBe('2027-01-11');
    expect(koniecRobocze('2027-01-09', 1)).toBe('2027-01-09'); // świadomie w sobotę
    expect(koniecRobocze('2027-01-04', 0)).toBe('2027-01-04');
  });
});

describe('zakres zlecenia', () => {
  it('z dat zlecenia; brak lub zły koniec → z czasu pracy', () => {
    expect(zakresZlecenia(zl({ dataStart: '2027-01-05', dataKoniec: '2027-01-09' }))).toEqual({ od: '2027-01-05', do: '2027-01-09' });
    expect(zakresZlecenia(zl({ dataStart: '2027-01-04', planDni: 3 }))).toEqual({ od: '2027-01-04', do: '2027-01-06' });
    expect(zakresZlecenia(zl({ dataStart: '2027-01-04', dataKoniec: '2026-01-01' }))).toEqual({ od: '2027-01-04', do: '2027-01-04' });
    expect(zakresZlecenia(zl())).toBeNull();
  });
  it('wpisy z pierwszej wersji planu (sam tydzień) trafiają na właściwe dni', () => {
    expect(zakresZlecenia(zl({ planTydzien: '2027-01-18', planDni: 7 }))).toEqual({ od: '2027-01-18', do: '2027-01-26' });
    expect(zakresZlecenia(zl({ planTydzien: '2027-01-18' }))).toEqual({ od: '2027-01-18', do: '2027-01-18' });
    expect(zakresZlecenia(zl({ planTydzien: '' }))).toBeNull();
    // przesunięte w starym planie na inny tydzień niż data zlecenia – wygrywa plan
    expect(zakresZlecenia(zl({ planTydzien: '2027-02-01', dataStart: '2027-01-06', dataKoniec: '2027-01-08', planDni: 2 }))).toEqual({ od: '2027-02-01', do: '2027-02-02' });
    // ten sam tydzień – zostają dokładne daty
    expect(zakresZlecenia(zl({ planTydzien: '2027-01-04', dataStart: '2027-01-06', dataKoniec: '2027-01-08' }))).toEqual({ od: '2027-01-06', do: '2027-01-08' });
  });
  it('jeden termin bez nazwy zapisuje się w samych datach zlecenia', () => {
    expect(zapisTerminow([{ id: '1', od: '2027-01-05', do: '2027-01-06' }])).toEqual({ dataStart: '2027-01-05', dataKoniec: '2027-01-06', planTydzien: null, terminy: null });
    expect(zapisTerminow([])).toEqual({ dataStart: null, dataKoniec: null, planTydzien: null, terminy: null });
    expect(zapisTerminow([{ id: '1', od: '2027-01-05', do: '2027-01-06', opis: 'podkład' }]).terminy).toHaveLength(1);
  });
  it('czas pracy: ręczny albo z metrów i stopni, minimum jeden dzień', () => {
    expect(dniPracy({ planDni: 3, m2: 100, stopnie: null })).toBe(3);
    expect(dniPracy({ planDni: null, m2: null, stopnie: 14 })).toBe(6);
    expect(dniPracy({ planDni: null, m2: null, stopnie: null })).toBe(1);
  });
});

describe('kilka terminów jednego zlecenia', () => {
  const podklad = { id: 'a', od: '2027-01-05', do: '2027-01-07', opis: 'podkład' }, lakier = { id: 'b', od: '2027-01-18', do: '2027-01-19' };
  it('zapis i odczyt: daty zlecenia obejmują całość, każdy termin to osobny blok', () => {
    const p = zapisTerminow([lakier, podklad]);
    expect(p).toMatchObject({ dataStart: '2027-01-05', dataKoniec: '2027-01-19' });
    const z = zl(p);
    expect(terminyZlecenia(z)).toEqual([podklad, lakier]);
    const l = bloki([z], []);
    expect(l.map((x) => [x.rekId, x.terminId, x.od, x.do, x.etap])).toEqual([[z.id, 'a', '2027-01-05', '2027-01-07', 'podkład'], [z.id, 'b', '2027-01-18', '2027-01-19', '2/2']]);
    expect(new Set(l.map((x) => x.id)).size).toBe(2);
  });
  it('koniec całości to najpóźniejszy dzień, także gdy krótszy termin zaczyna się później', () => {
    expect(zapisTerminow([{ id: 'a', od: '2027-01-01', do: '2027-01-20' }, { id: 'b', od: '2027-01-05', do: '2027-01-06' }]).dataKoniec).toBe('2027-01-20');
  });
  it('zmiana dat zlecenia poza planem ma pierwszeństwo przed starą listą terminów', () => {
    expect(terminyZlecenia(zl({ ...zapisTerminow([podklad, lakier]), dataStart: '2027-02-01', dataKoniec: '2027-02-03' }))).toEqual([{ id: '1', od: '2027-02-01', do: '2027-02-03' }]);
  });
  it('uszkodzona lista nie wywraca planu', () => {
    expect(terminyZlecenia(zl({ dataStart: '2027-01-05', dataKoniec: '2027-01-06', terminy: [null, { id: 'x', od: 'zle', do: '' }] as never }))).toEqual([{ id: '1', od: '2027-01-05', do: '2027-01-06' }]);
    expect(terminyZlecenia(zl({ terminy: 'x' as never }))).toEqual([]);
  });
  it('podział: oba kawałki razem to te same dni', () => {
    expect(podzielZakres({ od: '2027-01-05', do: '2027-01-09' }, '2027-01-08')).toEqual([{ od: '2027-01-05', do: '2027-01-07' }, { od: '2027-01-08', do: '2027-01-09' }]);
    expect(podzielZakres({ od: '2027-01-05', do: '2027-01-09' }, '2027-01-05')).toBeNull();
    expect(podzielZakres({ od: '2027-01-05', do: '2027-01-05' }, '2027-01-06')).toBeNull();
  });
});

describe('bloki', () => {
  it('łączy zlecenia i zadania z terminem; bez terminu nie ma bloku', () => {
    const l = bloki([zl({ dataStart: '2027-01-05' }), zl(), zl({ dataStart: '2027-01-05', usuniety: true })], [zad({ termin: '2027-01-10', rodzaj: 'pomiar' }), zad()]);
    expect(l.map((x) => [x.zrodlo, x.od])).toEqual([['zlecenie', '2027-01-05'], ['zadanie', '2027-01-10']]);
    expect(l[1].kolor).toBe('zielony');
  });
  it('odhaczone zwykłe zadanie znika, odhaczony pomiar zostaje jako gotowy', () => {
    expect(blokZadania(zad({ termin: '2027-01-10', zrobione: true }))).toBeNull();
    expect(blokZadania(zad({ termin: '2027-01-10', zrobione: true, rodzaj: 'pomiar' }))!.gotowe).toBe(true);
    expect(blokZadania(zad({ termin: '2027-01-10', terminDo: '2027-01-12', rodzaj: 'wolne' }))).toMatchObject({ od: '2027-01-10', do: '2027-01-12' });
  });
  it('przeciąganie zachowuje długość i chwycony dzień', () => {
    const r = { od: '2027-01-05', do: '2027-01-09' };
    expect(przesunZakres(r, '2027-01-07', '2027-01-08')).toEqual({ od: '2027-01-06', do: '2027-01-10' });
    expect(przesunZakres(r, '2027-01-05', '2027-02-01')).toEqual({ od: '2027-02-01', do: '2027-02-05' });
    expect(przesunZakres(r, '2027-01-09', '2026-12-31')).toEqual({ od: '2026-12-27', do: '2026-12-31' });
  });
  it('rozciąganie nie odwraca bloku', () => {
    const r = { od: '2027-01-05', do: '2027-01-07' };
    expect(rozciagnij(r, 'do', '2027-01-13')).toEqual({ od: '2027-01-05', do: '2027-01-13' });
    expect(rozciagnij(r, 'do', '2027-01-01')).toEqual({ od: '2027-01-05', do: '2027-01-05' });
    expect(rozciagnij(r, 'od', '2027-01-20')).toEqual({ od: '2027-01-07', do: '2027-01-07' });
  });
});

describe('układ tygodnia', () => {
  const pon = '2027-01-04';
  it('szkic: czerwony pon–śr, niebieski wt–sob na osobnych torach, kropka w niedzielę', () => {
    const s = segmentyTygodnia([b('niebieski', '2027-01-05', '2027-01-09'), b('czerwony', '2027-01-04', '2027-01-06'), b('pomiar', '2027-01-10', '2027-01-10')], pon);
    expect(s.map((x) => [x.blok.id, x.kol, x.dni, x.tor])).toEqual([['czerwony', 0, 3, 0], ['niebieski', 1, 5, 1], ['pomiar', 6, 1, 0]]);
  });
  it('blok przez dwa tygodnie dzieli się na segmenty z oznaczonym początkiem i końcem', () => {
    const x = [b('x', '2027-01-08', '2027-01-12')];
    expect(segmentyTygodnia(x, pon)[0]).toMatchObject({ kol: 4, dni: 3, poczatek: true, koniec: false });
    expect(segmentyTygodnia(x, '2027-01-11')[0]).toMatchObject({ kol: 0, dni: 2, poczatek: false, koniec: true });
    expect(segmentyTygodnia(x, '2027-01-18')).toEqual([]);
  });
  it('bloki w jednym torze nigdy się nie nakładają', () => {
    const l = Array.from({ length: 40 }, (_, i) => { const od = 4 + ((i * 7) % 7), d = 1 + ((i * 5) % 4); return b('b' + i, `2027-01-${String(od).padStart(2, '0')}`, `2027-01-${String(od + d).padStart(2, '0')}`); });
    const s = segmentyTygodnia(l, pon), pola = new Set<string>();
    for (const x of s) for (let k = x.kol; k < x.kol + x.dni; k++) { const p = `${x.tor}:${k}`; expect(pola.has(p)).toBe(false); pola.add(p); }
  });
  it('mały kalendarz: bloki w poszczególnych dniach', () => {
    const m = koloryDni([b('a', '2027-01-04', '2027-01-06'), b('c', '2027-01-06', '2027-03-01')], '2027-01-01', '2027-01-07');
    expect(m.get('2027-01-06')!.map((x) => x.id)).toEqual(['a', 'c']);
    expect(m.get('2027-01-03')).toBeUndefined();
    expect([...m.keys()].at(-1)).toBe('2027-01-07');
  });
});

describe('pewność i kolory', () => {
  it('status decyduje o pewności, a zmiana pewności o statusie', () => {
    expect(pewnoscZlecenia({ status: 'Zaakceptowane', pewnosc: 'lead' })).toBe('pewne');
    expect(pewnoscZlecenia({ status: 'Oferta', pewnosc: null })).toBe('lead');
    expect(zmianaPewnosci(zl(), 'pewne')).toEqual({ status: 'Zaakceptowane', pewnosc: null });
    expect(zmianaPewnosci(zl({ status: 'Zaakceptowane' }), 'lead')).toEqual({ status: 'Oferta', pewnosc: 'lead' });
    expect(zmianaPewnosci(zl({ status: 'W realizacji' }), 'lead')).toEqual({});
  });
  it('kolor z id jest stały, a nowy klient dostaje najrzadziej używany', () => {
    expect(kolorZId('abc')).toBe(kolorZId('abc'));
    expect(wolnyKolor([])).toBe('czerwony');
    expect(wolnyKolor(['czerwony', 'niebieski'])).toBe('zolty');
  });
  it('tekst na każdym kolorze jest czytelny (kontrast co najmniej 4,5)', () => {
    const l = (h: string) => { const [r, g, bl] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
    for (const k of KOLORY) { const [x, y] = [l(k.tlo), l(k.tekst)].sort((a, c) => c - a); expect((x + 0.05) / (y + 0.05), k.e).toBeGreaterThanOrEqual(4.5); }
  });
});
