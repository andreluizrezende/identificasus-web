import { describe, expect, it } from 'vitest';
import { cnsValido, cpfValido, formatarCns, formatarCpf } from './documentos';

describe('CPF e CNS', () => {
  it('confere os dígitos verificadores', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('529.982.247-24')).toBe(false);
    expect(cpfValido('000.000.000-00')).toBe(false);
    expect(cnsValido('700 0000 0000 0005')).toBe(true);
    expect(cnsValido('700000000000006')).toBe(false);
  });

  it('formata para leitura; o que não tiver o tamanho volta como veio', () => {
    expect(formatarCpf('52998224725')).toBe('529.982.247-25');
    expect(formatarCns('700000000000005')).toBe('700 0000 0000 0005');
    expect(formatarCpf('123')).toBe('123');
  });
});
