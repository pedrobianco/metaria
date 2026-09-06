import { en } from './en.ts';
import { es } from './es.ts';
import { ptBR, type Strings } from './pt-BR.ts';
import { ptPT } from './pt-PT.ts';

export type Locale = 'en' | 'es' | 'pt-PT' | 'pt-BR';

export const DEFAULT_LOCALE: Locale = 'pt-BR';

export const LOCALES: Record<Locale, Strings> = {
  en,
  es,
  'pt-PT': ptPT,
  'pt-BR': ptBR,
};

/** Nome do idioma no próprio idioma — para o seletor em Configurações. */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  es: 'Español',
  'pt-PT': 'Português (Portugal)',
  'pt-BR': 'Português (Brasil)',
};

export function stringsFor(locale: string | undefined): Strings {
  return LOCALES[(locale as Locale) in LOCALES ? (locale as Locale) : DEFAULT_LOCALE];
}

export type { Strings } from './pt-BR.ts';
