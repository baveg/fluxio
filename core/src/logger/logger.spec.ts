import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log, logFun, logger, logLevelMap, logToConsole, rawLog, setLog } from '.';

const out = vi.fn();

beforeEach(() => {
  out.mockReset();
  setLog(out);
});
afterEach(() => setLog(logToConsole));

describe('logger', () => {
  it('logToConsole appelle la méthode de console du niveau', () => {
    for (const level of ['d', 'i', 'w', 'e'] as const) {
      const spy = vi.spyOn(console, logLevelMap[level]).mockImplementation(() => {});
      logToConsole('tag', level, 1, 2);
      expect(spy).toHaveBeenCalledWith('tag', 1, 2);
    }
  });

  it('logger transmet le tag et le niveau à la sortie choisie par setLog', () => {
    const l = logger('tag');
    l('a');
    l.d('b');
    l.i('c');
    l.w('d');
    l.e('e', 1);
    expect(out.mock.calls).toEqual([
      ['tag', 'd', 'a'],
      ['tag', 'd', 'b'],
      ['tag', 'i', 'c'],
      ['tag', 'w', 'd'],
      ['tag', 'e', 'e', 1],
    ]);
  });

  it('log est un logger sans tag, rawLog écrit directement', () => {
    log.i('a');
    rawLog('t', 'w', 'b');
    expect(out.mock.calls).toEqual([
      ['', 'i', 'a'],
      ['t', 'w', 'b'],
    ]);
  });

  it('logFun journalise l’appel et le retour', () => {
    const add = logFun((a: number, b: number) => a + b, logger('t'), 'add');
    expect(add(1, 2)).toBe(3);
    expect(out.mock.calls).toEqual([
      ['t', 'd', 'add', 1, 2],
      ['t', 'd', 'add', 1, 2, '-> return', 3],
    ]);
  });

  it('logFun journalise et relaie les erreurs et les promesses', async () => {
    const e = new Error('ko');
    const fail = logFun(
      () => {
        throw e;
      },
      logger('t'),
      'fail',
    );
    expect(fail).toThrow(e);
    expect(out).toHaveBeenLastCalledWith('t', 'e', 'fail', '-> error', e);

    expect(await logFun(async () => 5, logger('t'), 'ok')()).toBe(5);
    expect(out).toHaveBeenLastCalledWith('t', 'd', 'ok', '-> resolve', 5);

    await expect(logFun(() => Promise.reject(e), logger('t'), 'ko')()).rejects.toThrow(e);
    expect(out).toHaveBeenLastCalledWith('t', 'e', 'ko', '-> reject', e);
  });
});
