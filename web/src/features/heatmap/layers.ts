import type { Grid, LayerName } from './grid';

export type HeatLayer = 'score' | 'sun' | 'earth' | 'ice' | 'elevation' | 'slope' | 'crater' | 'roughness';
export const HEAT_LAYERS: HeatLayer[] = ['score', 'sun', 'earth', 'ice', 'elevation', 'slope', 'crater', 'roughness'];

/** Data provenance shown on every layer; never implies more than the source supports. */
export type Status = 'real' | 'proxy' | 'preview';
export interface LayerSpec {
  key: HeatLayer;
  label: string;
  short: string;
  /** Grid layer read for this heatmap (score is computed). */
  source?: LayerName;
  units: string;
  status: Status;
  /** Sequential single-hue ramp, dim → bright on the dark surface (dataviz: one hue, low→high). */
  ramp: [string, string, string];
  /** Plain-language meaning for Explorer mode. */
  explain: string;
  /** What the data cannot tell you. */
  caveat: string;
  citation: string;
  format: (v: number) => string;
  /** Higher is better for landing? Used only for wording, never for scoring. */
  better: 'high' | 'low' | 'neither';
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const MAZARICO = 'Mazarico et al. 2011 · LOLA · PGDA product 69';
const LOLA = 'LOLA 80 m DEM (PGDA product 90) → 160 m cells';

export const LAYERS: Record<HeatLayer, LayerSpec> = {
  score: { key: 'score', label: 'Landing suitability', short: 'Suitability', units: '0–1', status: 'preview', ramp: ['#0d2a1c', '#2fae6c', '#c8ffe0'], format: v => v.toFixed(2), better: 'high',
    explain: 'Your priorities combined into one score per 160 m cell. Steeper than the slope limit = excluded (dim dots).',
    caveat: 'Preview computed in the browser with the engine\'s formula on long-term averages. The Rust engine\'s date-specific grid_scores will replace it.',
    citation: 'Formula: engine/src/score.rs · inputs below' },
  sun: { key: 'sun', label: 'Sunlight (solar power)', short: 'Sunlight', source: 'sun_avg', units: '% of time', status: 'real', ramp: ['#2a1a05', '#d98a1c', '#ffe1a3'], format: pct, better: 'high',
    explain: 'How often the Sun is above the local terrain horizon. More sunlight means more solar power and shorter cold nights.',
    caveat: 'Average over the 18.6-year lunar cycle, not your launch date. Move the timeline for date-specific Sun position.',
    citation: MAZARICO },
  earth: { key: 'earth', label: 'Earth visibility (radio contact)', short: 'Radio', source: 'earth_avg', units: '% of time', status: 'real', ramp: ['#071a2e', '#2f7fd9', '#bfe0ff'], format: pct, better: 'high',
    explain: 'How often Earth is above the horizon, so a lander can talk directly to the Deep Space Network without a relay.',
    caveat: 'Line-of-sight only: no antenna link budget, no relay satellites. Long-term average; Earth bobs with libration.',
    citation: MAZARICO },
  ice: { key: 'ice', label: 'Permanent shadow (water-ice traps)', short: 'Ice traps', source: 'psr', units: '% of cell', status: 'real', ramp: ['#04161c', '#1aa6b8', '#b8f6ff'], format: pct, better: 'neither',
    explain: 'Ground that never sees the Sun. These cold traps (below ~110 K) can hold water ice, the top science and resource target at the pole.',
    caveat: 'Shadow is necessary, not proof: ice presence needs neutron/UV/radar data. You cannot land in a PSR safely; you land near one.',
    citation: MAZARICO },
  elevation: { key: 'elevation', label: 'Topography', short: 'Elevation', source: 'elev_m', units: 'm', status: 'real', ramp: ['#08160f', '#3c9a6a', '#d9ffe9'], format: v => `${Math.round(v).toLocaleString()} m`, better: 'neither',
    explain: 'Height above the 1,737.4 km reference sphere. High ridges see the Sun and Earth longer; low craters stay dark.',
    caveat: 'Heights are 160 m averages; individual boulders are far smaller.',
    citation: LOLA },
  slope: { key: 'slope', label: 'Slope (landing safety)', short: 'Slope', source: 'slope_deg', units: '°', status: 'real', ramp: ['#0c2418', '#7fb08f', '#f2fff7'], format: v => `${v.toFixed(1)}°`, better: 'low',
    explain: 'How steep the ground is. Landers tip over on steep ground, so cells over the slope limit are ruled out.',
    caveat: 'Worst 80 m slope inside each 160 m cell (conservative).',
    citation: LOLA },
  crater: { key: 'crater', label: 'Crater depth', short: 'Craters', source: 'crater_depth_m', units: 'm', status: 'real', ramp: ['#0b1d16', '#4c9c78', '#dcfff0'], format: v => `${Math.round(v)} m`, better: 'low',
    explain: 'Local relief within 500 m after removing the regional tilt. Deep pits hide the horizon and trap cold.',
    caveat: 'Detrended relief, not individual crater rims.',
    citation: LOLA },
  roughness: { key: 'roughness', label: 'Roughness (rock proxy)', short: 'Roughness', source: 'roughness_deg', units: '°', status: 'proxy', ramp: ['#141a10', '#8aa05c', '#f1ffd0'], format: v => `${v.toFixed(1)}°`, better: 'low',
    explain: 'How bumpy the ground is. We use it as a stand-in for rocks because no rock map covers 85–90° S.',
    caveat: 'Proxy, not measured rocks.',
    citation: LOLA },
};

export function isHeatLayer(value: unknown): value is HeatLayer {
  return typeof value === 'string' && (HEAT_LAYERS as string[]).includes(value);
}

/** Robust display range (2nd–98th percentile) so one outlier does not wash out the map. */
export function displayRange(values: Float32Array): [number, number] {
  const finite = Array.from(values).filter(Number.isFinite).sort((a, b) => a - b);
  if (!finite.length) return [0, 1];
  const at = (q: number) => finite[Math.min(finite.length - 1, Math.max(0, Math.round(q * (finite.length - 1))))];
  const lo = at(0.02); const hi = at(0.98);
  return hi > lo ? [lo, hi] : [finite[0], finite[finite.length - 1] + 1e-6];
}

export function layerValues(grid: Grid, key: HeatLayer, score?: Float32Array): Float32Array | undefined {
  if (key === 'score') return score;
  const source = LAYERS[key].source;
  return source ? grid.layers[source] : undefined;
}

/** Rank of `value` among finite `values` as a 0–100 percentile (100 = highest). */
export function percentile(values: Float32Array, value: number): number {
  let below = 0; let n = 0;
  for (const v of values) { if (!Number.isFinite(v)) continue; n++; if (v < value) below++; }
  return n ? Math.round(below / n * 100) : 0;
}
