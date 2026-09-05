/** SDD-03 — Ponto de entrada do parser. */

import { runReaders } from './engine.ts';
import { normalizeRaw } from './normalize.ts';
import { CANONICAL_READERS } from './readers/index.ts';
import {
  emptyDiagnostics,
  emptyObservation,
  finalize,
  type ParseContext,
} from './reader.ts';
import { TokenCursor, tokenize } from './tokenizer.ts';
import type { NormalizedObservation, ParseMode } from './types.ts';
import { validate } from './validate.ts';

export interface ParseOptions {
  /** RF-ENG-7 / RF-ENG-8. Padrão: LENIENT. */
  mode?: ParseMode;
  /** RNF-GEN-1 — o core não lê o relógio. Padrão: `new Date()`. */
  now?: Date;
  /** Instante absoluto fornecido pelo provedor (RF-GW-6). */
  observedAt?: Date;
}

/** Lançado apenas em modo STRICT (RF-ENG-8). */
export class MetarParseError extends Error {
  readonly observation: NormalizedObservation;

  constructor(message: string, observation: NormalizedObservation) {
    super(message);
    this.name = 'MetarParseError';
    this.observation = observation;
  }
}

/**
 * Converte um informe METAR/SPECI bruto em observação normalizada.
 *
 * Em modo LENIENT (padrão) **nunca lança**, qualquer que seja a entrada
 * (RNF-GEN-2). Tokens não reconhecidos e violações da norma ficam em
 * `diagnostics`.
 */
export function parseMetar(raw: string, options: ParseOptions = {}): NormalizedObservation {
  const mode: ParseMode = options.mode ?? 'LENIENT';
  const { text, original } = normalizeRaw(raw);

  const ctx: ParseContext = {
    mode,
    now: options.now ?? new Date(),
    obs: emptyObservation(),
    diagnostics: emptyDiagnostics(),
    ...(options.observedAt !== undefined ? { observedAtHint: options.observedAt } : {}),
  };

  runReaders(CANONICAL_READERS, new TokenCursor(tokenize(text)), ctx);
  validate(ctx);

  const observation = finalize(original, ctx.obs, ctx.diagnostics);

  if (mode === 'STRICT' && observation.diagnostics.strictModeWouldFail) {
    const first =
      observation.diagnostics.unrecognized[0]?.token ??
      observation.diagnostics.warnings[0]?.code ??
      'desconhecido';
    throw new MetarParseError(`Informe rejeitado em modo STRICT: ${first}`, observation);
  }

  return observation;
}
