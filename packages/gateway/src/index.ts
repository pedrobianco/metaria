/** @metar/gateway — provedores de METAR, cache e resiliência (SDD-09). Roda só no processo principal. */

export * from './types.ts';
export { createGateway, type GatewayOptions, type Gateway } from './gateway.ts';
export { createAwcProvider } from './providers/awc.ts';
export { createRedemetProvider } from './providers/redemet.ts';
export { createTgftpProvider } from './providers/tgftp.ts';
export { createL1Cache, type L1Cache } from './cache-l1.ts';
export { createL2Cache, type L2Cache } from './cache-l2.ts';
export { createCircuitBreaker, type CircuitBreaker } from './circuit-breaker.ts';
export { createTokenBucket, type TokenBucket } from './token-bucket.ts';
export { createCoalescer } from './coalesce.ts';
