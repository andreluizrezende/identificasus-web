/**
 * CPF e CNS: conferência dos dígitos verificadores antes de mandar, para o
 * erro aparecer no campo. O servidor confere de novo (desaparecidos.esquemas).
 */

export const soDigitos = (v: string): string => v.replace(/\D/g, '');

export function cpfValido(v: string): boolean {
  const d = soDigitos(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i += 1) soma += Number(d[i]) * (n + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

export function cnsValido(v: string): boolean {
  const d = soDigitos(v);
  if (!/^[12789]\d{14}$/.test(d)) return false;
  let soma = 0;
  for (let i = 0; i < 15; i += 1) soma += Number(d[i]) * (15 - i);
  return soma % 11 === 0;
}

/** "52998224725" → "529.982.247-25". */
export function formatarCpf(v: string): string {
  const d = soDigitos(v);
  return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : v;
}

/** "700000000000005" → "700 0000 0000 0005". */
export function formatarCns(v: string): string {
  const d = soDigitos(v);
  return d.length === 15 ? `${d.slice(0, 3)} ${d.slice(3, 7)} ${d.slice(7, 11)} ${d.slice(11)}` : v;
}
