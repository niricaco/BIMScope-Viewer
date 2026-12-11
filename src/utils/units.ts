import type { UnitSystem } from '../types/bim';

export function formatDistance(meters: number, unit: UnitSystem): string {
  if (unit === 'mm') return `${Math.round(meters * 1000)} mm`;
  if (unit === 'cm') return `${(meters * 100).toFixed(1)} cm`;
  return `${meters.toFixed(3)} m`;
}
