# 08 — Fontes de dados e estratégia de backend

Todos os testes abaixo foram executados em **04/09/2026** a partir desta máquina.

---

## 8.1 METAR / SPECI / TAF

### 8.1.1 Recomendada: **Aviation Weather Center (NOAA/NWS) — Data API**

`https://aviationweather.gov/api/data/metar?ids=SBKP&format=json`

| Aspecto | Constatação |
|---|---|
| Autenticação | **Nenhuma** |
| Cobertura | Mundial |
| Formatos | `raw`, `json`, `geojson`, `xml`, `csv`, **IWXXM** |
| Rate limit | **100 requisições/minuto**; máx. ~400 registros por consulta |
| Histórico | **até 30 dias** (`hours=` funciona — testado com `hours=6` em SBKP) |
| **CORS** | **Não permitido.** Verificado: a resposta **não** traz `Access-Control-Allow-Origin`. |
| Cache HTTP | `Cache-control: max-age=60` |
| Boas práticas exigidas | User-Agent próprio; esperar entre requisições consecutivas; usar arquivos de cache para volumes grandes |

Teste real:

```
GET /api/data/metar?ids=SBKP&format=json
→ {"icaoId":"SBKP","obsTime":1788487200,"rawOb":"METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016", ...}
```

**Consequência arquitetural decisiva:** sem CORS, **um front-end puro no navegador não consegue consultar esta API diretamente**. É obrigatório um backend/proxy próprio — que de todo modo já seria desejável para cache, *rate limiting* e chaves de outros provedores.

Observação: o campo `visib` vem como `"6+"` para SBKP em CAVOK — a normalização do provedor é *lossy*. → **Parsear sempre o `rawOb`**, usando os campos decodificados apenas como oráculo de validação cruzada.

### 8.1.2 Fallback simples: **NOAA TGFTP (arquivos texto)**

`https://tgftp.nws.noaa.gov/data/observations/metar/stations/SBKP.TXT`

Testado e funcionando; devolve duas linhas (timestamp + METAR bruto). Sem chave, sem JSON, um arquivo por estação. Excelente **fallback de baixa complexidade** quando a API principal falhar.

### 8.1.3 Fonte oficial brasileira: **REDEMET (DECEA)**

`https://api-redemet.decea.mil.br/mensagens/metar/{localidades}?api_key=...`

| Aspecto | Constatação |
|---|---|
| Autenticação | **Cadastro gratuito obrigatório** (`api_key`) |
| Cobertura | Brasil (SISCEAB) |
| Histórico | **desde 01/01/2003** |
| Parâmetros | `localidades`, `data_ini`, `data_fim` (`YYYYMMDDHH`), `page_tam` (padrão 150) |
| Resposta | `{ status, message, data: [{ id_localidade, validade_inicial, mens, recebimento }] }` |

**Vantagem única:** é a fonte **oficial** do provedor de serviço de navegação aérea brasileiro. Recomendada como fonte **primária para localidades brasileiras** e como referência de autoridade, com o AWC de fallback.

### 8.1.4 Alternativas comerciais avaliadas

| Fonte | Modelo | Observação |
|---|---|---|
| **CheckWX** | 3.000 req/dia no plano gratuito | Entrega já decodificado. Útil como **oráculo de teste**, não como dependência — depender do decodificador de terceiros contraria o objetivo do projeto. |
| **AVWX** | camadas hobby/pro/enterprise; plano *open-source* com limite maior | O diferencial é justamente o motor de parsing. Melhor uso: **comparação automatizada** contra o nosso parser em CI. |

### 8.1.5 Decisão

```
1. localidade brasileira  → REDEMET (oficial)      ─┐
2. qualquer localidade    → AWC/NOAA API            ├─ cadeia com circuit breaker
3. fallback               → NOAA TGFTP (texto)     ─┘
4. em CI apenas           → CheckWX / AVWX como oráculos de validação
```

---

## 8.2 Dados de aeroporto e pista

### 8.2.1 Recomendada: **OurAirports** (domínio público, atualização noturna)

`https://davidmegginson.github.io/ourairports-data/airports.csv` (≈ 12,7 MB)
`https://davidmegginson.github.io/ourairports-data/runways.csv` (≈ 4,0 MB)

Colunas de `runways.csv`: `id, airport_ref, airport_ident, length_ft, width_ft, surface, lighted, closed, le_ident, le_latitude_deg, le_longitude_deg, le_elevation_ft, le_heading_degT, le_displaced_threshold_ft, he_*...`

**`le_heading_degT` / `he_heading_degT` são rumos VERDADEIROS** — exatamente o referencial necessário para calcular componentes de vento a partir do METAR, sem precisar de declinação magnética.

Verificado:

```
SBKP → 15: heading_degT = 128 ; 33: heading_degT = 308 ; 10630 ft × 148 ft, ASP
SBKP → name "Viracopos International Airport", municipality "Campinas", iata VCP
```

Licença: domínio público, **sem garantia de exatidão** — deve ser declarado na interface.

### 8.2.2 Complementar: endpoint `airport` do AWC

`https://aviationweather.gov/api/data/airport?ids=SBKP&format=json` devolve frequências (`ATIS,127.82;TWR,118.25`), elevação e pistas — porém com `alignment: 148` para a 15/33, que é **magnético**. Útil para frequências; **não** usar para o cálculo de vento sem conversão.

### 8.2.3 Outras

| Fonte | Uso |
|---|---|
| **AISWEB / AIP Brasil (DECEA)** | Dados oficiais de pista para localidades brasileiras; ideal para validar o OurAirports |
| **OpenAIP** | Cobertura boa, requer chave; alternativa se for necessário mais detalhe de pista |
| **WMM (World Magnetic Model)** | Só necessário se alguma fonte fornecer apenas rumo magnético |

---

## 8.3 Estratégia de resiliência

| Preocupação | Tratamento |
|---|---|
| **Cache** | Duas camadas: memória (TTL 60 s, alinhado ao `max-age` do AWC) e persistente (último informe bom por estação, TTL 6 h, servido como *stale* com aviso visível de idade). |
| **Rate limit** | *Token bucket* por provedor, configurado abaixo do limite publicado (ex.: 60/min contra 100/min do AWC). Coalescência de requisições simultâneas para a mesma estação. |
| **Indisponibilidade** | *Circuit breaker* por provedor; ao abrir, passa ao próximo da cadeia; se todos falharem, serve o cache marcando `stale: true` com a idade explícita. |
| **Latência** | Timeout curto (3 s) por provedor; a cadeia inteira tem orçamento de 8 s. |
| **METAR desatualizado** | Regra de destaque `stale-report` quando a idade passa de 1 h 15 min (METAR é horário). |
| **Estação sem METAR** | Erro tratado e distinto de "aeroporto não encontrado". |
| **User-Agent** | Identificação própria em todas as chamadas, conforme exigido pelo AWC. |
| **Atribuição** | Créditos visíveis: NOAA/AWC, DECEA/REDEMET, OurAirports. |

---

## 8.4 Sobre o metar-taf.com

O site foi indicado como **referência de produto e interface**, não como backend. Registro de transparência: a tentativa de acessá-lo programaticamente durante esta pesquisa retornou HTTP 403 e, no navegador, uma verificação anti-bot da Cloudflare — que **não foi contornada**. Portanto, a proposta de interface do documento 09 se baseia na descrição fornecida no enunciado e em convenções conhecidas de decodificadores de METAR, **não** em uma análise da página real.
