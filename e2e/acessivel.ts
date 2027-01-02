import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Conferência automática de acessibilidade, sem biblioteca: nome em todo
 * controle, contraste do texto (WCAG 2.1 AA: 4,5:1, ou 3:1 em letra grande) e
 * um título principal por tela.
 *
 * (!) NÃO SUBSTITUI LEITOR DE TELA NEM GENTE. Pega regressão mecânica; o resto
 *     da avaliação continua sendo manual.
 */
export async function conferirAcessibilidade(page: Page, tela: string): Promise<void> {
  const arvore = await page.locator('body').ariaSnapshot();
  const semNome = arvore.split('\n')
    .filter((l) => /^\s*- (button|link|textbox|combobox|checkbox|radio|spinbutton|searchbox|img)(:|$| \[)/.test(l));
  expect(semNome, `${tela}: controle sem nome acessível`).toEqual([]);

  await expect(page.locator('h1'), `${tela}: um título principal`).toHaveCount(1);

  const baixos = await page.evaluate(() => {
    type Cor = [number, number, number, number];
    const ler = (c: string): Cor => {
      const n = (c.match(/[\d.]+/g) ?? []).map(Number);
      return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0, n[3] ?? 1];
    };
    const sobre = (a: Cor, b: Cor): Cor => [0, 1, 2].map((i) => a[i]! * a[3] + b[i]! * (1 - a[3])).concat(1) as Cor;
    const luz = (c: Cor): number => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const fundo = (e: Element | null): Cor => {
      if (!e) return [255, 255, 255, 1];
      const c = ler(getComputedStyle(e).backgroundColor);
      return c[3] === 1 ? c : sobre(c, fundo(e.parentElement));
    };
    const achados = new Set<string>();
    const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (textos.nextNode()) {
      const e = textos.currentNode.parentElement;
      const texto = textos.currentNode.textContent?.trim();
      // Controle desabilitado não entra no critério 1.4.3.
      if (!e || !texto || !e.checkVisibility({ visibilityProperty: true }) || e.closest(':disabled, [aria-disabled="true"], script, style')) continue;
      const s = getComputedStyle(e);
      const f = fundo(e);
      const [a, b] = [luz(sobre(ler(s.color), f)), luz(f)].sort((x, y) => y - x) as [number, number];
      const razao = (a + 0.05) / (b + 0.05);
      const px = parseFloat(s.fontSize);
      const grande = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700);
      if (razao < (grande ? 3 : 4.5)) achados.add(`${razao.toFixed(2)}:1 "${texto.slice(0, 40)}" ${s.color} em rgb(${f.slice(0, 3).map(Math.round).join(',')})`);
    }
    return [...achados];
  });
  expect(baixos, `${tela}: texto com pouco contraste`).toEqual([]);
}
