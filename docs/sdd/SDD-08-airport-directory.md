# SDD-08 — Diretório e resolver de aeroportos

Pacote `@metar/airports`. Dados do **OurAirports** (domínio público, atualização noturna).

## Modelo

```ts
export interface ResolvedAirport {
  icao: string; iata?: string; name: string; city?: string; country: string;
  lat: number; lon: number; elevationFt?: number;
  confidence: number;                       // 0..1
  matchedOn: 'icao'|'iata'|'name'|'municipality'|'keywords'|'fuzzy';
}
export interface Runway {
  ident: string;                            // "15"
  heading: number;
  headingRef: 'TRUE' | 'MAGNETIC';
  lengthFt?: number; widthFt?: number; surface?: string; closed: boolean;
}
```

## Ingestão

- `RF-APT-1` Script `scripts/build-airport-index.ts` baixa `airports.csv` e `runways.csv` e gera um índice compacto versionado (`data/airports.index.json`), sem depender da rede em tempo de execução.
- `RF-APT-2` Só entram aeroportos com `type` em `{large_airport, medium_airport, small_airport}` e `ident` de 4 caracteres alfanuméricos.
- `RF-APT-3` As pistas usam `le_heading_degT` / `he_heading_degT` com `headingRef='TRUE'`. Cada extremidade vira uma `Runway`. `RF-ENR-13`
- `RF-APT-4` Pistas com `closed=1` são carregadas mas marcadas; a interface as separa.
- `RNF-APT-1` O índice declara a data de geração e a origem, exibidas na interface como atribuição.

## Resolver

```ts
export function resolveAirport(query: string, opts?: { country?: string; limit?: number }): ResolvedAirport[];
```

Ordem das estratégias, com a confiança atribuída:

| ID | Estratégia | Confiança |
|---|---|---|
| `RF-APT-5` | ICAO exato (4 letras) | 1.00 |
| `RF-APT-6` | IATA exato (3 letras) | 0.95 |
| `RF-APT-7` | Igualdade de nome ou de município (normalizado) | 0.90 |
| `RF-APT-8` | Prefixo de nome, município ou `keywords` | 0.75 |
| `RF-APT-9` | Similaridade por trigramas | 0.40 – 0.70 |

- `RF-APT-10` **Normalização da consulta:** minúsculas, remoção de acentos (NFD + remoção de diacríticos), remoção de pontuação, colapso de espaços. `"São Paulo"` e `"sao paulo"` casam igual.
- `RF-APT-11` O campo `keywords` **entra no índice** — é o que faz `"Cumbica"` resolver para `SBGR`.
- `RF-APT-12` Desempate: `scheduled_service = yes` primeiro, depois `type` (large > medium > small), depois ordem alfabética do ICAO.
- `RF-APT-13` Quando os dois primeiros candidatos ficam a menos de 0,15 de confiança um do outro, a API sinaliza `ambiguous: true` e a interface pede desambiguação.
- `RNF-APT-2` Busca em memória, sem rede, com resposta p95 < 5 ms.

## Critérios de aceitação

- `CA-APT-1` `"SBKP"` → 1 resultado, confiança 1.00, `matchedOn:'icao'`.
- `CA-APT-2` `"Viracopos"` → SBKP no topo, `matchedOn:'name'`.
- `CA-APT-3` `"Campinas"` → SBKP no topo, `matchedOn:'municipality'`.
- `CA-APT-4` `"Cumbica"` → SBGR, `matchedOn:'keywords'`.
- `CA-APT-5` `runwaysOf('SBKP')` devolve `15` com `heading 128` e `33` com `heading 308`, ambos `headingRef:'TRUE'`.
- `CA-APT-6` Consulta vazia ou só espaços devolve `[]` sem lançar.
