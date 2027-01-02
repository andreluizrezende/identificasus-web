import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/**
 * Os cabeçalhos do vercel.json são a defesa do navegador contra script
 * injetado, página embutida e vazamento de endereço. Ninguém os vê no dia a
 * dia: sem este teste, uma linha afrouxada para "fazer funcionar" passaria.
 */
const vercel = z.object({
  rewrites: z.array(z.object({ source: z.string(), destination: z.string() })),
  headers: z.array(z.object({ source: z.string(), headers: z.array(z.object({ key: z.string(), value: z.string() })) })),
}).parse(JSON.parse(readFileSync('vercel.json', 'utf8')));

const global = vercel.headers.find((h) => h.source === '/(.*)');
const cabecalho = (chave: string): string => global?.headers.find((h) => h.key === chave)?.value ?? '';
const csp = new Map(cabecalho('Content-Security-Policy').split(';').map((d) => {
  const [diretiva = '', ...fontes] = d.trim().split(/\s+/);
  return [diretiva, fontes];
}));

describe('cabeçalhos de segurança do console', () => {
  it('(!) script só do próprio site, sem inline nem eval', () => {
    expect(csp.get('default-src')).toEqual(["'self'"]);
    expect(csp.get('script-src')).toEqual(["'self'"]);
    expect(cabecalho('Content-Security-Policy')).not.toMatch(/unsafe-|\sdata:.*script|(^|\s)\*(\s|;|$)/);
  });

  it('(!) dados só saem para a própria API e o armazenamento', () => {
    expect(csp.get('connect-src')).toEqual(["'self'", 'https://vercel.com', 'https://*.blob.vercel-storage.com']);
    expect(csp.get('form-action')).toEqual(["'self'"]);
    expect(csp.get('base-uri')).toEqual(["'self'"]);
    expect(csp.get('object-src')).toEqual(["'none'"]);
  });

  it('ninguém embute o console numa página', () => {
    expect(csp.get('frame-ancestors')).toEqual(["'none'"]);
    expect(cabecalho('X-Frame-Options')).toBe('DENY');
  });

  it('o código do caso não vai no Referer, e câmera, microfone e localização ficam desligados', () => {
    expect(cabecalho('Referrer-Policy')).toBe('no-referrer');
    expect(cabecalho('X-Content-Type-Options')).toBe('nosniff');
    for (const r of ['camera', 'microphone', 'geolocation']) expect(cabecalho('Permissions-Policy')).toContain(`${r}=()`);
  });

  it('/api só é repassado para o backend do projeto, por https', () => {
    const externos = vercel.rewrites.filter((r) => /^\w+:/.test(r.destination));
    expect(externos).toEqual([{ source: '/api/:caminho*', destination: 'https://identificasus-backend.vercel.app/api/:caminho*' }]);
  });

  it('nenhum script embutido nas páginas: a CSP os recusaria', () => {
    for (const p of ['index.html', 'public/privacidade.html']) {
      expect(readFileSync(p, 'utf8'), p).not.toMatch(/<script(?![^>]*\ssrc=)|\son\w+=|<style|\sstyle=/i);
    }
  });
});
