import { describe, expect, it, vi } from 'vitest';
import { envBoolean, envFloat, envInt, envJson, envString, processEnv } from '.';

const KEY = 'FLUXIO_TEST';

describe('env', () => {
  it('processEnv renvoie process.env', () => {
    vi.stubEnv(KEY, 'a');
    expect(processEnv()[KEY]).toBe('a');
  });

  it('envString', () => {
    vi.stubEnv(KEY, 'a');
    expect(envString(KEY)).toBe('a');
    vi.stubEnv(KEY, '  ');
    expect(envString(KEY, 'défaut')).toBe('défaut');
    expect(() => envString(KEY)).toThrow(`no env ${KEY}`);
  });

  it('envInt', () => {
    vi.stubEnv(KEY, '12.7');
    expect(envInt(KEY)).toBe(12);
    vi.stubEnv(KEY, 'x');
    expect(envInt(KEY, 0)).toBe(0);
    expect(() => envInt(KEY)).toThrow(`env not int ${KEY}`);
  });

  it('envFloat', () => {
    vi.stubEnv(KEY, '12.7');
    expect(envFloat(KEY)).toBe(12.7);
    vi.stubEnv(KEY, 'x');
    expect(envFloat(KEY, 0)).toBe(0);
    expect(() => envFloat(KEY)).toThrow(`env not float ${KEY}`);
  });

  it('envBoolean', () => {
    vi.stubEnv(KEY, 'on');
    expect(envBoolean(KEY)).toBe(true);
    vi.stubEnv(KEY, 'false');
    expect(envBoolean(KEY, true)).toBe(false);
    vi.stubEnv(KEY, 'x');
    expect(envBoolean(KEY, false)).toBe(false);
    expect(() => envBoolean(KEY)).toThrow(`env not boolean ${KEY}`);
  });

  it('envJson', () => {
    vi.stubEnv(KEY, '{"a":1}');
    expect(envJson(KEY)).toEqual({ a: 1 });
    vi.stubEnv(KEY, '{');
    expect(envJson(KEY, [])).toEqual([]);
    expect(() => envJson(KEY)).toThrow(`env not json ${KEY}`);
  });
});
