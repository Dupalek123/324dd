import { describe, expect, it } from 'vitest';
import {
  biezacyTydzien, dniPlanu, rozkladZDat, dniRobocze, etykietaTygodnia, numerTygodnia, parsujTydzien, pewnoscZlecenia, przesunTydzien, rozlozDni, tydzienZDaty, tydzienZlecenia,
  tygodnieOd, ulozNaOsi, zmianaPewnosci,
} from '../src/lib/plan';
import type { Zlecenie } from '../src/lib/typy';

let n = 0;
const zl = (p: Partial<Zlecenie> = {}): Zlecenie => ({
  id: 'z' + ++n, _ts: {}, _zm: 0, utworzono: 0, utworzyl: 'wlasciciel', klient: 'Klient ' + n, telefon: '', adres: '', opis: '', system: '', typPrac: 'Schody', m2: null, cenaM2: null, vat: 8,
  netto: 0, brutto: 0, status: 'Oferta', dataStart: null, dataKoniec: null, klientOd: 'wlasciciel', tryb: 'razem', udzial: null, stawka: null, ekipa: ['wlasciciel'], notatki: '', ...p,
});

describe('tygodnie', () => {
  it('data → poniedziałek tygodnia (także niedziela i granica roku)', () => {
    expect(tydzienZDaty('2027-01-04')).toBe('2027-01-04'); // poniedziałek
    expect(tydzienZDaty('2027-01-10')).toBe('2027-01-04'); // niedziela
    expect(tydzienZDaty('2027-01-01')).toBe('2026-12-28'); // piątek, tydzień z poprzedniego roku
    expect(tydzienZDaty('2026-12-29')).toBe('2026-12-28');
    expect(tydzienZDaty('2027-03-01')).toBe('2027-03-01');
    expect(tydzienZDaty('2027-01-15T10:00:00Z')).toBe('2027-01-11');
  });
  it('zła data → null (nie zgadujemy)', () => {
    for (const x of ['', null, undefined, '2027-13-01', '2027-02-30', 'lipiec', '01.02.2027']) expect(tydzienZDaty(x as string)).toBeNull();
  });
  it('poprawny tydzień to poniedziałek', () => {
    expect(parsujTydzien('2027-01-04')).toBe('2027-01-04');
    expect(parsujTydzien('2027-01-05')).toBeNull();
    expect(parsujTydzien('2027-02-30')).toBeNull();
    expect(parsujTydzien('')).toBeNull();
  });
  it('przesuwanie, także przez zmianę czasu i granicę roku', () => {
    expect(przesunTydzien('2026-12-28', 1)).toBe('2027-01-04');
    expect(przesunTydzien('2027-01-04', -1)).toBe('2026-12-28');
    expect(przesunTydzien('2027-03-22', 1)).toBe('2027-03-29'); // zmiana czasu w nocy 27/28 III
    expect(przesunTydzien('2027-10-25', 1)).toBe('2027-11-01');
    expect(przesunTydzien('zepsute', 3)).toBe('zepsute');
    expect(tygodnieOd('2026-12-28', 3)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']);
    expect(tygodnieOd('2026-12-28', 0)).toEqual([]);
  });
  it('numer tygodnia ISO', () => {
    expect(numerTygodnia('2027-01-04')).toBe(1);
    expect(numerTygodnia('2026-12-28')).toBe(53);
    expect(numerTygodnia('2027-12-27')).toBe(52);
    expect(numerTygodnia('2028-01-03')).toBe(1);
    expect(numerTygodnia('2027-03-01')).toBe(9);
  });
  it('etykiety: w jednym miesiącu, na styku miesięcy i lat', () => {
    expect(etykietaTygodnia('2027-01-11')).toMatchObject({ zakres: '11–17 sty', pelna: '11–17 stycznia 2027', numer: 2, miesiac: '2027-01', miesiacNazwa: 'Styczeń 2027' });
    expect(etykietaTygodnia('2027-01-25')).toMatchObject({ zakres: '25–31 sty', miesiac: '2027-01' });
    expect(etykietaTygodnia('2027-01-26'.replace('26', '25'))).toBeTruthy();
    const styk = etykietaTygodnia('2026-12-28');
    expect(styk).toMatchObject({ zakres: '28 gru – 3 sty', pelna: '28 grudnia 2026 – 3 stycznia 2027', miesiac: '2026-12', miesiacNazwa: 'Grudzień 2026' });
    expect(etykietaTygodnia('2027-03-29')).toMatchObject({ zakres: '29 mar – 4 kwi', miesiac: '2027-04' }); // czwartek 1 kwietnia
    expect(etykietaTygodnia('xx').zakres).toBe('');
  });
  it('bieżący tydzień', () => {
    expect(biezacyTydzien('2026-12-29')).toBe('2026-12-28');
    expect(biezacyTydzien('2026-12-28')).toBe('2026-12-28');
  });
  it('dni robocze', () => {
    expect(dniRobocze('2027-01-04', '2027-01-08')).toBe(5);
    expect(dniRobocze('2027-01-04', '2027-01-10')).toBe(5);
    expect(dniRobocze('2027-01-08', '2027-01-11')).toBe(2); // pt i pon
    expect(dniRobocze('2027-01-09', '2027-01-10')).toBe(0); // weekend
    expect(dniRobocze('2027-01-04', '2027-01-04')).toBe(1);
    expect(dniRobocze('2027-01-08', '2027-01-04')).toBe(0);
    expect(dniRobocze(null, '2027-01-04')).toBe(0);
  });
});

describe('położenie zlecenia na osi', () => {
  it('wybrany tydzień ma pierwszeństwo przed datą startu', () => {
    expect(tydzienZlecenia({ planTydzien: '2027-03-01', dataStart: '2027-01-20' })).toBe('2027-03-01');
  });
  it('bez wybranego tygodnia liczy się data startu', () => {
    expect(tydzienZlecenia({ planTydzien: null, dataStart: '2027-01-20' })).toBe('2027-01-18');
    expect(tydzienZlecenia({ dataStart: '2027-01-05' })).toBe('2027-01-04');
  });
  it('pusty tekst = świadomie bez terminu, nawet z datą startu', () => {
    expect(tydzienZlecenia({ planTydzien: '', dataStart: '2027-01-20' })).toBeNull();
  });
  it('brak wszystkiego = bez terminu; zepsuty tydzień jest ignorowany', () => {
    expect(tydzienZlecenia({ planTydzien: null, dataStart: null })).toBeNull();
    expect(tydzienZlecenia({ planTydzien: '2027-01-05', dataStart: '2027-02-10' })).toBe('2027-02-08'); // 5 stycznia to wtorek
  });
});

describe('pewność', () => {
  it('status decyduje: wszystko poza Ofertą jest pewne', () => {
    expect(pewnoscZlecenia({ status: 'Zaakceptowane', pewnosc: 'lead' })).toBe('pewne');
    expect(pewnoscZlecenia({ status: 'W realizacji' })).toBe('pewne');
    expect(pewnoscZlecenia({ status: 'Oferta', pewnosc: 'prawdopodobne' })).toBe('prawdopodobne');
    expect(pewnoscZlecenia({ status: 'Oferta', pewnosc: null })).toBe('lead');
  });
  it('„pewne” akceptuje zlecenie i dodaje wspólnika do ekipy', () => {
    expect(zmianaPewnosci(zl({ ekipa: ['wlasciciel'] }), 'pewne')).toEqual({ status: 'Zaakceptowane', pewnosc: null, ekipa: ['wlasciciel', 'wspolnik'] });
    expect(zmianaPewnosci(zl({ ekipa: ['wlasciciel', 'wspolnik'] }), 'pewne').ekipa).toEqual(['wlasciciel', 'wspolnik']);
  });
  it('niższa pewność cofa zaakceptowane do oferty', () => {
    expect(zmianaPewnosci(zl({ status: 'Zaakceptowane' }), 'prawdopodobne')).toEqual({ status: 'Oferta', pewnosc: 'prawdopodobne' });
  });
  it('zlecenia w realizacji i zakończone są zablokowane', () => {
    expect(zmianaPewnosci(zl({ status: 'W realizacji' }), 'lead')).toEqual({});
    expect(zmianaPewnosci(zl({ status: 'Zakończone' }), 'lead')).toEqual({});
  });
});

describe('czas pracy i rozkład na tygodnie', () => {
  it('czas: ręczny, z dat zlecenia albo podpowiedź z powierzchni i schodów', () => {
    const baza = { planDni: null, m2: null, stopnie: null, dataStart: null, dataKoniec: null };
    expect(dniPlanu({ ...baza, planDni: 3, m2: 100 })).toBe(3);
    expect(dniPlanu({ ...baza, planDni: 0, m2: 100 })).toBe(0);
    expect(dniPlanu({ ...baza, dataStart: '2027-01-04', dataKoniec: '2027-01-12' })).toBe(7);
    expect(dniPlanu({ ...baza, m2: 50 })).toBe(6);
    expect(dniPlanu({ ...baza, stopnie: 14 })).toBe(6);
    expect(dniPlanu(baza)).toBe(0);
  });
  it('praca dłuższa niż tydzień dzieli się na kolejne tygodnie', () => {
    expect(rozlozDni(12, 5)).toEqual([5, 5, 2]);
    expect(rozlozDni(5, 5)).toEqual([5]);
    expect(rozlozDni(2.5, 5)).toEqual([2.5]);
    expect(rozlozDni(6, 5)).toEqual([5, 1]);
    expect(rozlozDni(0, 5)).toEqual([0]);
    expect(rozlozDni(7, 0)).toEqual([7]);
  });
});

describe('układanie na osi', () => {
  const od = '2026-12-28';
  const T = (o: Partial<Zlecenie>) => zl({ planDni: 3, ...o });
  it('rozdziela: bez terminu, zaległe, kolumny; pomija zakończone i usunięte', () => {
    const a = T({ planTydzien: '2027-01-04' }), b = T({ planTydzien: '' }), c = T({ dataStart: '2027-02-17' }), d = T({ planTydzien: '2026-11-02' });
    const e = T({ status: 'Zakończone', planTydzien: '2027-01-04' }), f = T({ usuniety: true, planTydzien: '2027-01-04' }), g = T({});
    const u = ulozNaOsi([a, b, c, d, e, f, g], od, 8, 5);
    expect(u.bez.map((x) => x.id).sort()).toEqual([b.id, g.id].sort());
    expect(u.zalegle.map((x) => x.id)).toEqual([d.id]);
    expect(u.kolumny.map((k) => k.tydzien)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15']);
    expect(u.kolumny[1].zlecenia.map((x) => x.id)).toEqual([a.id]);
    expect(u.kolumny[7].zlecenia.map((x) => x.id)).toEqual([c.id]);
  });
  it('oś rozszerza się, żeby nic w przyszłości nie zginęło', () => {
    const daleko = T({ planTydzien: '2027-09-13' });
    const u = ulozNaOsi([daleko], od, 4, 5);
    expect(u.kolumny.at(-1)!.tydzien).toBe('2027-09-13');
    expect(u.kolumny.at(-1)!.zlecenia).toHaveLength(1);
  });
  it('w kolumnie: najpierw pewne, potem prawdopodobne, na końcu leady', () => {
    const lead = T({ planTydzien: '2027-01-04', klient: 'A' });
    const prob = T({ planTydzien: '2027-01-04', pewnosc: 'prawdopodobne', klient: 'B' });
    const pewne = T({ planTydzien: '2027-01-04', status: 'Zaakceptowane', klient: 'C' });
    expect(ulozNaOsi([lead, prob, pewne], od, 3, 5).kolumny[1].zlecenia.map((x) => x.klient)).toEqual(['C', 'B', 'A']);
  });
  it('praca na 12 dni zajmuje trzy tygodnie i obciąża je po kolei', () => {
    const duza = zl({ planTydzien: '2027-01-11', status: 'Zaakceptowane', planDni: 12 });
    const u = ulozNaOsi([duza], od, 8, 5);
    expect(u.kolumny[2].zlecenia).toEqual([duza]);
    expect(u.kolumny[3].ciagi.map((c) => [c.dni, c.nr, c.z])).toEqual([[5, 2, 3]]);
    expect(u.kolumny[4].ciagi.map((c) => [c.dni, c.nr, c.z])).toEqual([[2, 3, 3]]);
    expect(u.kolumny.map((k) => k.obciazenie.pewne)).toEqual([0, 0, 5, 5, 2, 0, 0, 0]);
    expect(u.kolumny[2].obciazenie).toEqual({ pewne: 5, prawdopodobne: 0, leady: 0, razem: 5 });
  });
  it('obciążenie rozdziela pewne, prawdopodobne i leady; kilka prac w jednym tygodniu sumuje się', () => {
    const l = [T({ planTydzien: '2027-01-04', status: 'Zaakceptowane' }), T({ planTydzien: '2027-01-04', status: 'W realizacji', planDni: 4 }),
      T({ planTydzien: '2027-01-04', pewnosc: 'prawdopodobne', planDni: 2 }), T({ planTydzien: '2027-01-04' })];
    expect(ulozNaOsi(l, od, 3, 5).kolumny[1].obciazenie).toEqual({ pewne: 7, prawdopodobne: 2, leady: 3, razem: 9 });
  });
  it('praca zaczęta w poprzednim tygodniu pokazuje się jako ciąg w bieżącym, a nie jako zaległa', () => {
    const wToku = zl({ planTydzien: '2026-12-21', status: 'W realizacji', planDni: 8 });
    const u = ulozNaOsi([wToku], od, 3, 5);
    expect(u.zalegle).toEqual([]);
    expect(u.kolumny[0].ciagi.map((c) => [c.dni, c.nr, c.z])).toEqual([[3, 2, 2]]);
    expect(u.kolumny[0].obciazenie.pewne).toBe(3);
  });
  it('praca z prawdziwymi datami rozkłada się wg nich (trwająca realizacja nie jest zaległa)', () => {
    // start w sobotę poprzedniego tygodnia, koniec w sobotę bieżącego: robocze dni tylko w bieżącym
    const marta = zl({ status: 'W realizacji', dataStart: '2026-12-26', dataKoniec: '2027-01-02' });
    const u = ulozNaOsi([marta], od, 3, 5);
    expect(u.zalegle).toEqual([]);
    expect(u.kolumny[0].ciagi.map((c) => [c.dni, c.nr, c.z])).toEqual([[5, 2, 2]]);
    expect(u.kolumny[0].obciazenie.pewne).toBe(5);
  });
  it('rozkład z dat: dni robocze w każdym tygodniu', () => {
    expect(rozkladZDat({ dataStart: '2027-01-06', dataKoniec: '2027-01-13' })).toEqual([3, 3]); 
    expect(rozkladZDat({ dataStart: '2027-01-04', dataKoniec: '2027-01-08' })).toEqual([5]);
    expect(rozkladZDat({ dataStart: '2027-01-09', dataKoniec: '2027-01-10' })).toBeNull();
    expect(rozkladZDat({ dataStart: '2027-01-08', dataKoniec: '2027-01-04' })).toBeNull();
    expect(rozkladZDat({ dataStart: null, dataKoniec: '2027-01-04' })).toBeNull();
  });
  it('przesunięta na planie praca ignoruje stare daty i liczy się od nowego tygodnia', () => {
    const z = zl({ status: 'Zaakceptowane', dataStart: '2027-01-06', dataKoniec: '2027-01-13', planTydzien: '2027-02-01', planDni: 3 });
    const k = ulozNaOsi([z], od, 8, 5).kolumny;
    expect(k[5].zlecenia).toEqual([z]);
    expect(k.map((x) => x.obciazenie.pewne)).toEqual([0, 0, 0, 0, 0, 3, 0, 0]);
  });
  it('praca, której termin w całości minął, trafia do zaległych', () => {
    expect(ulozNaOsi([zl({ planTydzien: '2026-12-14', planDni: 5 })], od, 3, 5).zalegle).toHaveLength(1);
  });
  it('praca bez znanego czasu nie obciąża tygodnia, ale jest widoczna', () => {
    const x = zl({ planTydzien: '2027-01-04', typPrac: 'Inne' });
    const u = ulozNaOsi([x], od, 3, 5);
    expect(u.kolumny[1].zlecenia).toEqual([x]);
    expect(u.kolumny[1].obciazenie.razem).toBe(0);
  });
  it('pusta lista i ile = 0 nie wywracają układu', () => {
    expect(ulozNaOsi([], od, 0, 5).kolumny).toHaveLength(1);
    expect(ulozNaOsi([], od, 3, 5)).toMatchObject({ bez: [], zalegle: [] });
  });
});
