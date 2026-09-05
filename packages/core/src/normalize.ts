/** SDD-02 — Normalização do texto bruto. */

/** Cabeçalho de boletim WMO: `SAxx CCCC ddhhmm [CCA]`. RF-NRM-2 */
const WMO_HEADER = /^S[A-Z]{3}\s+[A-Z]{4}\s+\d{6}(?:\s+(?:CC|RR|AA)[A-Z])?\s*/;

/** Caracteres de controle, exceto CR/LF/tab que viram espaço. RF-NRM-6 */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export interface NormalizedText {
  /** Texto pronto para tokenizar, em maiúsculas. */
  text: string;
  /** RF-NRM-1 / RNF-GEN-5 — intacto. */
  original: string;
}

/**
 * Prepara o texto para o tokenizer sem jamais alterar `original`.
 * Nunca lança, nem para entrada vazia (RF-NRM-7).
 */
export function normalizeRaw(input: string): NormalizedText {
  const original = input;

  // CR/LF/tab viram espaço; os demais controles somem (RF-NRM-4, RF-NRM-6)
  let text = input.replace(/[\r\n\t]+/g, ' ').replace(CONTROL_CHARS, '');

  // RF-NRM-5 — só o texto de trabalho vai a maiúsculas
  text = text.toUpperCase().replace(/\s+/g, ' ').trim();

  // RF-NRM-2 — remove o cabeçalho de boletim, se houver
  text = text.replace(WMO_HEADER, '');

  // RF-NRM-3 — terminador de boletim
  text = text.replace(/\s*=\s*$/, '');

  text = text.replace(/\s+/g, ' ').trim();

  return { text, original };
}
