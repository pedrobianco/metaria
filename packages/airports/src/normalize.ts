/** SDD-08 (RF-APT-10) — normalização da consulta: minúsculas, sem diacríticos, sem pontuação. */
const COMBINING_MARKS = new RegExp(String.fromCharCode(0x005b) + '\\u0300-\\u036f' + String.fromCharCode(0x005d), 'g');

export function normalizeQuery(input: string): string {
  return input
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
