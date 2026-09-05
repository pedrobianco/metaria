# SDD-09 — Weather Gateway

Pacote `@metar/gateway`. Única camada com rede, e roda **exclusivamente no processo principal do Electron** (`DEC-6`). **Não interpreta METAR** — devolve texto bruto e metadados.

```ts
export interface RawReport {
  icao: string; raw: string;
  observedAtUtc?: string;                   // quando o provedor informa o instante
  receivedAtUtc: string;
  provider: string;
  fromCache: boolean; ageMinutes: number;
}
export interface WeatherProvider {
  id: string;
  supports(icao: string): boolean;
  fetchLatest(icao: string, signal: AbortSignal): Promise<RawReport>;
}
```

## Provedores

| ID | Provedor | Endpoint | Chave | Observações |
|---|---|---|---|---|
| `RF-GW-1` | `awc` | `https://aviationweather.gov/api/data/metar?ids={icao}&format=json` | não | 100 req/min; histórico 30 d; `Cache-control: max-age=60`. A ausência de CORS deixa de ser problema: quem chama é o Node, não o Chromium. |
| `RF-GW-2` | `redemet` | `https://api-redemet.decea.mil.br/mensagens/metar/{icao}?api_key=…` | sim (gratuita) | Oficial DECEA; histórico desde 2003. A chave vem de `settings.json` (`RF-IPC-8`), informada pelo usuário; sem chave, o provedor é ignorado silenciosamente. |
| `RF-GW-3` | `tgftp` | `https://tgftp.nws.noaa.gov/data/observations/metar/stations/{icao}.TXT` | não | Texto puro, duas linhas |

- `RF-GW-4` **Cadeia:** ICAO começando com `SB`/`SD`/`SN`/`SS`/`SW` → `redemet` primeiro; qualquer outro → `awc` primeiro. Fallback sempre `awc` → `tgftp`.
- `RF-GW-5` **Parsear sempre o campo bruto.** Campos já decodificados pelo provedor são *lossy* (a AWC devolve `visib:"6+"` em CAVOK) e servem apenas como oráculo de validação.
- `RF-GW-6` Quando o provedor fornece o instante absoluto (`obsTime` da AWC), propagá-lo para que `observedAt.resolutionConfidence` seja `EXACT`. `RF-RDR-7`

## Resiliência

| ID | Requisito |
|---|---|
| `RNF-GW-1` Cache L1 em memória, TTL 60 s, alinhado ao `max-age` do provedor. |
| `RNF-GW-2` Cache L2 persistente em `{userData}/cache/reports.json`, TTL 6 h, escrita atômica (`RNF-IPC-8`), servido como `fromCache:true` com `ageMinutes` visível quando todos os provedores falham ou a máquina está offline. |
| `RNF-GW-9` Detecção de conectividade antes de tentar a cadeia; sem rede, vai direto ao cache L2 e devolve `offline:true`, sem esperar timeouts. `RF-IPC-10` |
| `RNF-GW-3` *Token bucket* por provedor, configurado abaixo do limite publicado (60/min contra os 100/min da AWC). |
| `RNF-GW-4` *Circuit breaker* por provedor: 5 falhas em 60 s abre por 120 s. |
| `RNF-GW-5` Timeout de 3 s por provedor; orçamento total da cadeia de 8 s. |
| `RNF-GW-6` Coalescência: requisições simultâneas para o mesmo ICAO compartilham uma única chamada. |
| `RNF-GW-7` `User-Agent` próprio e identificável em toda chamada — exigência da AWC. |
| `RNF-GW-8` Retry só em erro de rede ou 5xx, no máximo 1 vez, com *jitter*. Nunca em 4xx. |

## Erros

- `RF-GW-7` Três erros distintos, nunca confundidos: `AirportNotFound`, `NoReportAvailable` (estação existe, sem METAR) e `AllProvidersUnavailable`.
- `RF-GW-8` `AllProvidersUnavailable` só é lançado se o cache L2 também estiver vazio.

## Critérios de aceitação

- `CA-GW-1` Com o provedor primário forçado a falhar, a chamada retorna pelo secundário sem erro visível.
- `CA-GW-2` Com todos os provedores falhando e cache L2 povoado, retorna `fromCache:true` e `ageMinutes` correto.
- `CA-GW-3` 100 chamadas simultâneas ao mesmo ICAO produzem **uma** requisição de rede.
- `CA-GW-4` O breaker aberto não emite requisição de rede.
- `CA-GW-5` Testes de provedor usam respostas gravadas; nenhum teste unitário acessa a rede.
