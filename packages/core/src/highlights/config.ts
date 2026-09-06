/** SDD-07 (RF-HL-21, RNF-HL-1) — limiares configuráveis: valor padrão e justificativa. */

interface Threshold {
  value: number;
  basis: string;
}

export const HIGHLIGHT_CONFIG = {
  visibilidadeReduzidaM: { value: 5000, basis: 'ICA 3.2.8.12/13' },
  visibilidadeMuitoBaixaM: { value: 1000, basis: 'ICA 3.2.8.14' },
  tetoBaixoFt: { value: 1500, basis: 'convenção do produto — comparável a mínimos de CAT I' },
  nuvemSignificativaFt: { value: 5000, basis: 'ICA 3.2.9.1.1.2 NOTA 1' },
  ventoCruzadoSignificativoKt: {
    value: 15,
    basis: 'convenção do produto — RF-HL-10, pensado para virar preferência do usuário em settings',
  },
  condicoesCombinadasMinimo: { value: 2, basis: 'composição — convenção do produto (RF-HL-14)' },
} satisfies Record<string, Threshold>;
