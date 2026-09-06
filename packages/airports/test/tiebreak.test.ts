import { describe, expect, it } from 'vitest';
import { compareAirportPriority } from '../src/tiebreak.ts';

describe('SDD-08 — compareAirportPriority (RF-APT-12)', () => {
  it('scheduled_service=yes vem antes de no', () => {
    const yes = { scheduledService: true, type: 'small_airport' as const, icao: 'ZZZZ' };
    const no = { scheduledService: false, type: 'large_airport' as const, icao: 'AAAA' };
    expect(compareAirportPriority(yes, no)).toBeLessThan(0);
  });

  it('depois disso, large > medium > small', () => {
    const large = { scheduledService: true, type: 'large_airport' as const, icao: 'ZZZZ' };
    const small = { scheduledService: true, type: 'small_airport' as const, icao: 'AAAA' };
    expect(compareAirportPriority(large, small)).toBeLessThan(0);
  });

  it('por fim, ordem alfabética do ICAO', () => {
    const a = { scheduledService: true, type: 'large_airport' as const, icao: 'AAAA' };
    const z = { scheduledService: true, type: 'large_airport' as const, icao: 'ZZZZ' };
    expect(compareAirportPriority(a, z)).toBeLessThan(0);
    expect(compareAirportPriority(z, a)).toBeGreaterThan(0);
    expect(compareAirportPriority(a, a)).toBe(0);
  });
});
