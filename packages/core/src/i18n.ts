/**
 * RNF-GEN-7 — idioma das strings de interface. Vive no `core` porque as mensagens de destaque
 * (SDD-07) e o ViewModel (SDD-11) precisam do mesmo tipo, e `core` é a base de ambos —
 * `desktop/src/shared` reexporta a partir daqui, nunca define o seu próprio.
 */

export type Locale = 'pt-BR' | 'pt-PT' | 'en' | 'es';

export const DEFAULT_LOCALE: Locale = 'pt-BR';

export const LOCALES: readonly Locale[] = ['pt-BR', 'pt-PT', 'en', 'es'];

/** Idioma desconhecido cai no padrão em vez de lançar ou devolver texto vazio. */
export function resolveLocale(locale: string | undefined): Locale {
  return LOCALES.includes(locale as Locale) ? (locale as Locale) : DEFAULT_LOCALE;
}
