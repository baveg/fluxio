import { afterEach, beforeEach, describe, expect, it, test, vi } from 'vitest';
import * as d from '.';
import { getISOWeek, getISOYear, isoWeekToDate, startOfWeek } from './date';

// Fuseau fixé à Europe/Paris par vitest.config.ts. Dimanche 9 février 2025, 15:04:05.123, heure locale.
const NOW = new Date(2025, 1, 9, 15, 4, 5, 123);
const now = () => new Date(NOW);
const day = (y: number, m: number, dd: number) => new Date(y, m - 1, dd);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  d.timeOffset$.set(0);
  vi.useRealTimers();
});

describe('date', () => {
  it('constantes de durée', () => {
    expect(d.DATE0.getTime()).toBe(0);
    expect([d.SECOND, d.MINUTE, d.HOUR, d.DAY]).toEqual([1000, 60000, 3600000, 86400000]);
    expect([d.WEEK, d.MONTH, d.YEAR].map((v) => v / d.DAY)).toEqual([7, 30, 365]);
    expect(
      [d.TWO_MINUTES, d.FIVE_MINUTES, d.TEN_MINUTES, d.QUARTER_HOUR, d.HALF_HOUR].map((v) => v / d.MINUTE),
    ).toEqual([2, 5, 10, 15, 30]);
  });

  it('syncServerTime règle le décalage de serverTime et serverDate', async () => {
    expect(d.serverTime()).toBe(Date.now());
    d.syncServerTime(async () => Date.now() + 5000);
    await vi.advanceTimersByTimeAsync(0);
    expect(d.timeOffset$.get()).toBe(5000);
    expect(d.serverTime()).toBe(Date.now() + 5000);
    expect(d.serverDate()).toEqual(new Date(Date.now() + 5000));
    d.syncServerTime(() => Promise.reject(new Error('hors ligne')));
    await vi.advanceTimersByTimeAsync(0);
    expect(d.timeOffset$.get()).toBe(5000);
  });

  it('lecture des composantes', () => {
    expect(d.getMs(now())).toBe(123);
    expect(d.getSeconds(now())).toBe(5);
    expect(d.getMinutes(now())).toBe(4);
    expect(d.getHours(now())).toBe(15);
    expect(d.getMonthDay(now())).toBe(9);
    expect(d.getWeekDay(now())).toBe(0);
    expect(d.getISODay(now())).toBe(7);
    expect(d.getMonth(now())).toBe(1);
    expect(d.getYear(now())).toBe(2025);
    expect(d.getYear()).toBe(2025);
    expect(d.getDaySeconds(now())).toBe(15 * 3600 + 4 * 60 + 5);
    expect(d.getTime(now())).toBe(NOW.getTime());
    expect(d.getDayTime(now())).toBe((15 * 3600 + 4 * 60 + 5) * 1000 + 123);
  });

  it('écriture des composantes', () => {
    expect(d.setMs(now(), 500).getMilliseconds()).toBe(500);
    expect(d.setSeconds(now(), 45).getSeconds()).toBe(45);
    expect(d.setMinutes(now(), 45).getMinutes()).toBe(45);
    expect(d.setHours(now(), 8).getHours()).toBe(8);
    expect(d.setMonthDay(now(), 15).getDate()).toBe(15);
    expect(d.setWeekDay(day(2025, 2, 10), 5)).toEqual(day(2025, 2, 14));
    expect(d.setMonth(now(), 5).getMonth()).toBe(5);
    expect(d.setYear(now(), 2026).getFullYear()).toBe(2026);
    expect(d.setDaySeconds(now(), 3661)).toEqual(new Date(2025, 1, 9, 1, 1, 1));
  });

  it('différences', () => {
    expect(d.diffInYears('1990-02-09', '2025-02-09')).toBe(35);
    expect(d.diffInYears('1990-02-10', '2025-02-09')).toBe(34);
    expect(d.getAge('1990-02-09')).toBe(35);
    expect(d.diffInMonths('2020-01-15', '2025-02-09')).toBe(60);
    expect(d.diffInDays('2025-02-01', '2025-02-09')).toBe(8);
    expect(d.diffInHours('2025-02-09T10:00Z', '2025-02-09T15:59Z')).toBe(5);
    expect(d.diffInMinutes('2025-02-09T10:00Z', '2025-02-09T10:30Z')).toBe(30);
    expect(d.diffInSeconds('2025-02-09T10:00:00Z', '2025-02-09T10:00:45Z')).toBe(45);
    expect(d.diffInMs(5, 12)).toBe(7);
  });

  it('diffInDays compte tous les jours au passage à l’heure d’été', () => {
    expect(d.diffInDays(day(2025, 3, 29), day(2025, 3, 31))).toBe(2);
  });

  it('ajouts', () => {
    expect(d.addMs(0, 5)).toEqual(new Date(5));
    expect(d.addSecond(0, 2)).toEqual(new Date(2000));
    expect(d.addMinute(0)).toEqual(new Date(d.MINUTE));
    expect(d.addHour(0, 3)).toEqual(new Date(3 * d.HOUR));
    expect(d.addDay(day(2025, 2, 9), 5)).toEqual(day(2025, 2, 14));
    expect(d.addWeek(day(2025, 2, 9), 2)).toEqual(day(2025, 2, 23));
    expect(d.addMonth(day(2025, 2, 9), 3)).toEqual(day(2025, 5, 9));
    expect(d.addYear(day(2025, 2, 9), 2)).toEqual(day(2027, 2, 9));
  });

  it('noms des jours', () => {
    expect(d.DAY_NAMES).toHaveLength(7);
    expect(d.DAY_SHORTS).toHaveLength(7);
    expect([d.dayIndexToName(1), d.dayIndexToName(7), d.dayIndexToName(null)]).toEqual(['Lundi', '', '']);
    expect([d.dayIndexToShort(1), d.dayIndexToShort(-1)]).toEqual(['Lun', '']);
    expect([d.dayToIndex('Dim'), d.dayToIndex('lundi'), d.dayToIndex('MarDi'), d.dayToIndex('x')]).toEqual([
      0,
      1,
      2,
      undefined,
    ]);
    expect(d.formatDay(now())).toBe('Dimanche');
    expect(d.formatDayShort(now())).toBe('Dim');
  });

  it('noms des mois', () => {
    expect(d.MONTH_NAMES).toHaveLength(12);
    expect(d.MONTH_SHORTS).toHaveLength(12);
    expect([d.monthIndexToName(1), d.monthIndexToName(12)]).toEqual(['Février', '']);
    expect([d.monthIndexToShort(1), d.monthIndexToShort(undefined)]).toEqual(['Fév', '']);
    expect([d.monthToIndex('jan'), d.monthToIndex('février'), d.monthToIndex('MarS')]).toEqual([0, 1, 2]);
    expect(d.formatMonth(now())).toBe('Février');
    expect(d.formatShortMonth(now())).toBe('Fév');
  });

  it('formats', () => {
    expect(d.formatDate(now())).toBe('Dimanche, 9 Février 2025');
    expect(d.formatDate(null)).toBe('');
    expect(d.formatShortDate(now())).toBe('9 Fév 2025');
    expect(d.formatTime(now())).toBe('15:04');
    expect(d.formatTime(now(), true)).toBe('15:04:05');
    expect(d.formatTime(90 * d.MINUTE)).toBe('01:30');
    expect(d.formatTime(null)).toBe('00:00');
    expect(d.formatDateTime(now())).toBe('Dimanche, 9 Février 2025 15:04');
    expect(d.formatShortDateTime(now())).toBe('9 Fév 2025 15:04');
    expect(d.toDateISO(0)).toBe('1970-01-01T00:00:00.000Z');
    expect(d.formatISO).toBe(d.toDateISO);
  });

  it('formatDuration', () => {
    const ms = 5 * d.HOUR + 3 * d.MINUTE + 2 * d.SECOND;
    expect(d.formatDuration(ms)).toBe('5h 3min');
    expect(d.formatDuration(ms, true)).toBe('5h 3min 2s');
    expect(d.formatDuration(0, true)).toBe('0s');
    expect(d.formatDuration(0)).toBe('');
  });

  it('parseTime', () => {
    expect(d.parseTime('15:30')).toBe(55800000);
    expect(d.parseTime('15:30:45')).toBe(55845000);
    expect(d.parseTime('x')).toBeUndefined();
  });

  it('comparaisons', () => {
    expect(d.isSameYear(day(2025, 2, 9), day(2025, 12, 31))).toBe(true);
    expect(d.isSameYear(day(2025, 2, 9), day(2024, 2, 9))).toBe(false);
    expect(d.isSameMonth(day(2025, 2, 9), day(2025, 2, 28))).toBe(true);
    expect(d.isSameMonth(day(2025, 2, 9), day(2024, 2, 9))).toBe(false);
    expect(d.isSameDay(day(2025, 2, 9), now())).toBe(true);
    expect(d.isSameDay(day(2025, 2, 9), day(2025, 2, 10))).toBe(false);
  });

  it('position par rapport à maintenant', () => {
    expect([d.isToday(day(2025, 2, 9)), d.isToday(day(2025, 2, 8))]).toEqual([true, false]);
    expect([d.isTomorrow(day(2025, 2, 10)), d.isTomorrow(day(2025, 2, 9))]).toEqual([true, false]);
    expect([d.isYesterday(day(2025, 2, 8)), d.isYesterday(day(2025, 2, 9))]).toEqual([true, false]);
    expect([d.isPast('2020-01-01'), d.isPast('2030-01-01')]).toEqual([true, false]);
    expect([d.isFuture('2030-01-01'), d.isFuture('2020-01-01')]).toEqual([true, false]);
    expect([d.isExpired(10, 5, 16), d.isExpired(10, 5, 15)]).toEqual([true, false]);
  });

  it('cloneDate et updateDate', () => {
    const date = now();
    expect(d.cloneDate(date)).toEqual(date);
    expect(d.cloneDate(date)).not.toBe(date);
    expect(d.updateDate(date, (v) => v.setDate(15)).getDate()).toBe(15);
  });

  it('début et fin de période', () => {
    expect(d.startOfDay(now())).toEqual(day(2025, 2, 9));
    expect(d.endOfDay(now())).toEqual(new Date(2025, 1, 9, 23, 59, 59, 999));
    expect(d.startOfWeek(now())).toEqual(day(2025, 2, 3));
    expect(d.startOfWeek(day(2025, 2, 12))).toEqual(day(2025, 2, 10));
    expect(d.isSameDay(d.endOfWeek(day(2025, 2, 12)), day(2025, 2, 16))).toBe(true);
    expect(d.startOfMonth(now())).toEqual(day(2025, 2, 1));
    expect(d.endOfMonth(now())).toEqual(new Date(2025, 1, 28, 23, 59, 59, 999));
    expect(d.startOfYear(now())).toEqual(day(2025, 1, 1));
    expect(d.endOfYear(now())).toEqual(new Date(2025, 11, 31, 23, 59, 59, 999));
  });

  it('startOfWeek : un lundi se renvoie lui-même, y compris autour du changement d’heure', () => {
    expect(d.startOfWeek(day(2025, 2, 10))).toEqual(day(2025, 2, 10));
    expect(d.startOfWeek(day(2025, 3, 31))).toEqual(day(2025, 3, 31));
    expect(d.startOfWeek(day(2025, 3, 30))).toEqual(day(2025, 3, 24));
    expect(d.startOfWeek(day(2025, 2, 12), 0)).toEqual(day(2025, 2, 9));
  });

  it('endOfWeek renvoie 23:59:59.999', () => {
    expect(d.endOfWeek(day(2025, 2, 12))).toEqual(new Date(2025, 1, 16, 23, 59, 59, 999));
  });

  it('startOfDay ne modifie pas la date reçue', () => {
    const date = now();
    d.startOfDay(date);
    expect(date).toEqual(NOW);
  });

  it('formatTime ne modifie pas la date reçue', () => {
    const date = now();
    d.formatTime(date);
    expect(date).toEqual(NOW);
  });

  it('getISOWeek, getISOYear et isoWeekToDate sont cohérents chaque jour, à toute heure', () => {
    for (let i = 0; i < 366 * 12; i++) {
      const date = new Date(2020, 0, 1 + i, i % 24);
      const monday = d.isoWeekToDate(d.getISOWeek(date), d.getISOYear(date));
      if (monday.getTime() !== d.startOfWeek(date).getTime()) expect.fail(String(date));
    }
  });

  it('semaines ISO', () => {
    expect(d.getISOWeek(day(2025, 2, 9))).toBe(6);
    expect(d.getISOWeek(day(2025, 7, 7))).toBe(28);
    expect(d.getISOWeek(day(2020, 12, 31))).toBe(53);
    expect(d.getISOWeek(day(2024, 12, 30))).toBe(1);
    expect(d.getISOYear(day(2027, 1, 1))).toBe(2026);
    expect(d.getISOYear(day(2024, 12, 30))).toBe(2025);
    expect(d.isoWeekToDate(6, 2025)).toEqual(day(2025, 2, 3));
    expect(d.isoWeekToDate(1, 2025)).toEqual(day(2024, 12, 30));
    expect(d.isoWeekToDate(6)).toEqual(day(2025, 2, 3));
  });
});

// Dates locales : les semaines ISO de fluxio se calculent en heure locale
const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()];

describe('semaines ISO', () => {
  test.each([
    [new Date(2025, 11, 29), 2026, 1],
    [new Date(2026, 11, 27, 23), 2026, 52],
    [new Date(2026, 11, 28), 2026, 53],
    [new Date(2027, 0, 1), 2026, 53],
    [new Date(2027, 0, 3, 23), 2026, 53],
    [new Date(2027, 0, 4), 2027, 1],
  ])('getISOYear / getISOWeek %s', (date, year, week) => {
    const time = date.getTime();
    expect([getISOYear(date), getISOWeek(date)]).toEqual([year, week]);
    expect(date.getTime()).toBe(time);
  });

  test('isoWeekToDate : la semaine après la 53 est la semaine 1 suivante', () => {
    expect(ymd(isoWeekToDate(1, 2027))).toEqual([2027, 1, 4, 0]);
    expect(isoWeekToDate(54, 2026)).toEqual(isoWeekToDate(1, 2027));
  });
});

describe('startOfWeek', () => {
  test.each([
    ['lundi', new Date(2027, 0, 4, 15), [2027, 1, 4, 0]],
    ['mardi', new Date(2027, 0, 5), [2027, 1, 4, 0]],
    ['dimanche', new Date(2027, 0, 10, 23), [2027, 1, 4, 0]],
    ["dimanche du passage à l'heure d'hiver", new Date(2026, 9, 25, 12), [2026, 10, 19, 0]],
  ])('%s', (_name, date, expected) => {
    expect(ymd(startOfWeek(date))).toEqual(expected);
  });

  test('semaine commençant le dimanche', () => {
    expect(ymd(startOfWeek(new Date(2027, 0, 4), 0))).toEqual([2027, 1, 3, 0]);
  });
});
