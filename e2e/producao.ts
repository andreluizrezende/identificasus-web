import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import type { Page } from '@playwright/test';
import { build } from 'vite';

/**
 * A versão compilada, servida com os cabeçalhos do vercel.json.
 *
 * (!) O `npm run dev` NÃO PROVA A CSP: o Vite injeta script na página e não
 *     manda os cabeçalhos da Vercel. Uma CSP apertada demais só apareceria em
 *     produção, como tela em branco. Aqui o endereço é fictício e https: cada
 *     pedido é atendido pelo teste, nada sai da máquina.
 */
export const ORIGEM = 'https://identificasus.test';

const TIPOS: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json',
};

export async function compilar(): Promise<string> {
  const pasta = await mkdtemp(join(tmpdir(), 'identificasus-e2e-'));
  await build({ logLevel: 'error', build: { outDir: pasta, emptyOutDir: true } });
  return pasta;
}

export const apagar = (pasta: string): Promise<void> => rm(pasta, { recursive: true, force: true });

/** Chame antes de simular a API: no Playwright, a rota registrada por último responde primeiro. */
export async function servir(page: Page, pasta: string): Promise<string[]> {
  const vercel = JSON.parse(await readFile('vercel.json', 'utf8')) as {
    headers: Array<{ headers: Array<{ key: string; value: string }> }>;
  };
  const cabecalhos = Object.fromEntries(vercel.headers.flatMap((h) => h.headers).map((h) => [h.key, h.value]));
  await page.route(`${ORIGEM}/**`, async (r) => {
    const caminho = new URL(r.request().url()).pathname;
    const arquivo = extname(caminho) ? caminho : '/index.html';
    const body = await readFile(join(pasta, arquivo)).catch(() => null);
    if (!body) return r.fulfill({ status: 404, headers: cabecalhos });
    return r.fulfill({ body, headers: { ...cabecalhos, 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream' } });
  });
  const violacoes: string[] = [];
  await page.exposeFunction('anotarViolacao', (v: string) => { violacoes.push(v); });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      void (window as unknown as { anotarViolacao: (v: string) => Promise<void> })
        .anotarViolacao(`${e.effectiveDirective}: ${e.blockedURI} ${e.sourceFile}:${e.lineNumber}`);
    });
  });
  return violacoes;
}

/** Tenta rodar um script embutido, como faria uma injeção. Devolve se ele rodou. */
export function scriptEmbutidoRoda(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const s = document.createElement('script');
    s.textContent = 'window.__injetado = true';
    document.body.append(s);
    return '__injetado' in window;
  });
}
