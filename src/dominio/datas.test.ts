import { describe, expect, it } from 'vitest';
import { formatarCarimbo, formatarData, formatarOcorrencia } from './datas';

describe('datas', () => {
  it('ocorrência é a data do registro, sem fuso', () => {
    expect(formatarOcorrencia('2026-09-30', '22:15:00')).toBe('30/09/2026 22:15');
  });

  it('carimbo do servidor (UTC) aparece no horário de Salvador', () => {
    expect(formatarCarimbo('2026-09-30 22:20:00.000000')).toBe('30/09/2026 19:20');
    // Virada de dia: 01:30 UTC ainda é a noite anterior na central.
    expect(formatarCarimbo('2026-10-01 01:30:00')).toBe('30/09/2026 22:30');
  });

  it('carimbo ilegível volta como veio, em vez de virar data errada', () => {
    expect(formatarCarimbo('ontem')).toBe('ontem');
  });

  it('data de calendário sem fuso, e texto que não é data volta como veio', () => {
    expect(formatarData('2026-09-01')).toBe('01/09/2026');
    expect(formatarData('ontem')).toBe('ontem');
  });
});
