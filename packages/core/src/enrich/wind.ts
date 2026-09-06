/** SDD-06 §Componentes de vento — RF-ENR-12..20. */

import { isPresent } from '../types.ts';
import type { Wind } from '../types.ts';
import type { RunwayHeadingInput, RunwayWindComponent } from './types.ts';

function normalize180(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/** RF-ENR-12 — θ = normalizeTo180(dirVerdadeira − rumoVerdadeiro); >0 em `crosswind`-sign é direita. */
export function windComponents(
  windDirTrue: number,
  speed: number,
  runwayHeadingTrue: number,
): { headwind: number; crosswind: number; side: 'LEFT' | 'RIGHT' } {
  const theta = normalize180(windDirTrue - runwayHeadingTrue);
  const rad = (theta * Math.PI) / 180;
  const headwind = speed * Math.cos(rad);
  const signedCrosswind = speed * Math.sin(rad);
  return { headwind, crosswind: Math.abs(signedCrosswind), side: signedCrosswind > 0 ? 'RIGHT' : 'LEFT' };
}

/** RF-ENR-13 — o vento do METAR é sempre verdadeiro; converte o rumo da pista quando necessário. */
function trueHeadingOf(runway: RunwayHeadingInput, magneticDeclinationDeg: number | undefined): number | undefined {
  if (runway.headingRef === 'TRUE') return runway.heading;
  if (magneticDeclinationDeg === undefined) return undefined; // sem declinação, não dá para converter com segurança
  return normalize180(runway.heading + magneticDeclinationDeg + 360) % 360;
}

export function runwayComponentsFor(
  wind: Wind,
  runway: RunwayHeadingInput,
  magneticDeclinationDeg: number | undefined,
): RunwayWindComponent | undefined {
  const headingTrue = trueHeadingOf(runway, magneticDeclinationDeg);
  if (headingTrue === undefined) return undefined;

  const runwayHeadingRef = runway.headingRef === 'MAGNETIC' ? 'MAGNETIC_CONVERTED' : 'TRUE';

  // RF-ENR-18 — calmaria: todos os componentes são zero.
  if (wind.calm) {
    return { runwayIdent: runway.ident, runwayHeadingRef, headwind: 0, crosswind: 0, side: 'RIGHT' };
  }

  const speed = isPresent(wind.speed) ? wind.speed : undefined;
  if (speed === undefined) return undefined; // sensor inoperante — sem velocidade não há o que calcular

  // RF-ENR-14 — VRB: sem componente único, pior caso = velocidade inteira como cruzado.
  if (wind.variable) {
    return {
      runwayIdent: runway.ident,
      runwayHeadingRef,
      indeterminate: 'VRB',
      crosswind: speed,
      side: 'RIGHT',
      ...(wind.speedQualifier !== undefined ? { speedQualifier: wind.speedQualifier } : {}),
    };
  }

  const direction = isPresent(wind.direction) ? wind.direction : undefined;
  if (direction === undefined) return undefined;

  const base = windComponents(direction, speed, headingTrue);
  const result: RunwayWindComponent = {
    runwayIdent: runway.ident,
    runwayHeadingRef,
    headwind: base.headwind,
    crosswind: base.crosswind,
    side: base.side,
    ...(wind.speedQualifier !== undefined ? { speedQualifier: wind.speedQualifier } : {}),
  };

  // RF-ENR-15 — rajada: um segundo conjunto de componentes.
  if (wind.gust !== undefined) {
    const g = windComponents(direction, wind.gust, headingTrue);
    result.gust = g;
  }

  // RF-ENR-16 — dddVddd: componentes nos dois extremos, devolve a faixa de cruzado.
  if (wind.variation !== undefined) {
    const from = windComponents(wind.variation.from, speed, headingTrue);
    const to = windComponents(wind.variation.to, speed, headingTrue);
    const crosswinds = [from.crosswind, to.crosswind, base.crosswind];
    result.variationRange = { minCrosswindKt: Math.min(...crosswinds), maxCrosswindKt: Math.max(...crosswinds) };
  }

  return result;
}
