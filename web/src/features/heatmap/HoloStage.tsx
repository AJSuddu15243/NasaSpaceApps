import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import type { Grid } from './grid';
import { cellLatLon } from './grid';
import { displayRange, LAYERS, layerValues, type HeatLayer } from './layers';
import type { PreviewArea } from './score';
import { formatCoordinates } from '../sites/sites';
import './holo.css';

const DotField = lazy(() => import('./DotField').then(m => ({ default: m.DotField })));

function webglAvailable() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

/** The lifted holographic view of one region: dot-matrix heatmap, legend, probe and ranked-area labels. */
export function HoloStage({ name, grid, heat, scores, areas, slopeLimit, reducedMotion }: { name: string; grid: Grid; heat: HeatLayer; scores: Float32Array; areas: PreviewArea[]; slopeLimit: number; reducedMotion: boolean }) {
  const spec = LAYERS[heat];
  const values = layerValues(grid, heat, scores);
  const range = useMemo(() => values ? (heat === 'score' ? [0, 1] as [number, number] : heat === 'sun' || heat === 'earth' || heat === 'ice' ? [0, Math.max(0.05, displayRange(values)[1])] as [number, number] : displayRange(values)) : [0, 1] as [number, number], [values, heat]);
  const [probe, setProbe] = useState<number | null>(null);
  const labels = useRef<(HTMLElement | null)[]>([]);
  const gl = useMemo(webglAvailable, []);
  const elev = grid.layers.elev_m;
  const marks = useMemo(() => areas.map(a => a.index), [areas]);
  const probeInfo = probe !== null ? describeCell(grid, probe, scores, slopeLimit) : null;
  const excludedShare = useMemo(() => { let n = 0; for (const s of scores) if (!Number.isFinite(s)) n++; return n / scores.length; }, [scores]);

  return <section className="holo-stage" aria-label={`${spec.label} heatmap of ${name}`}>
    <div className="holo-frame" aria-hidden="true"><i/><i/><i/><i/></div>
    <header className="holo-title">
      <span className="holo-eyebrow">HOLOGRAPHIC SURVEY · {name.toUpperCase()}</span>
      <h2>{spec.label}</h2>
      <span className={`holo-status holo-status-${spec.status}`}>{spec.status === 'real' ? 'MEASURED DATA' : spec.status === 'proxy' ? 'PROXY' : 'PREVIEW · ENGINE PENDING'}</span>
    </header>
    <div className="holo-canvas">
      {values && elev && gl ? <Suspense fallback={<p className="holo-loading" role="status">Projecting survey…</p>}>
        <DotField nx={grid.header.nx} ny={grid.header.ny} values={values} elevation={elev} range={range} ramp={spec.ramp} marks={heat === 'score' ? marks : []} swapKey={`${heat}`} reducedMotion={reducedMotion} onProbe={setProbe} labelRefs={labels} />
      </Suspense> : <p className="holo-loading" role="status">{!gl ? '3D view unavailable on this device. Use the ranked areas and values in the panel.' : 'This layer has no data for this region.'}</p>}
      {heat === 'score' && areas.map((a, i) => <span key={a.index} ref={el => { labels.current[i] = el; }} className="holo-area-label" aria-hidden="true"><b>{i + 1}</b>{a.score.toFixed(2)}</span>)}
    </div>
    <footer className="holo-footer">
      <div className="holo-legend" aria-label={`Legend: ${spec.label}, ${spec.format(range[0])} to ${spec.format(range[1])}`}>
        <span>{spec.format(range[0])}</span><i style={{ background: `linear-gradient(90deg, ${spec.ramp.join(',')})` }}/><span>{spec.format(range[1])}{heat !== 'score' && range[1] < (values ? Math.max(...Array.from(values).filter(Number.isFinite)) : 0) ? '+' : ''}</span>
        {heat === 'score' && <em><i className="holo-excluded-dot"/> excluded · slope &gt; {slopeLimit}° ({Math.round(excludedShare * 100)}% of cells)</em>}
      </div>
      <p className="holo-probe" role="status" aria-live="off">{probeInfo ? <>
        <b>{formatCoordinates(probeInfo.lat, probeInfo.lon)}</b>
        {probeInfo.items.map(item => <span key={item.label} className={item.label === spec.short ? 'is-active' : ''}>{item.label} <b>{item.value}</b></span>)}
      </> : <span>Move across the survey to read any 160 m cell · {grid.header.nx}×{grid.header.ny} cells · {(grid.header.nx * grid.header.cell_m / 1000).toFixed(0)} km square</span>}</p>
    </footer>
  </section>;
}

function describeCell(grid: Grid, i: number, scores: Float32Array, slopeLimit: number) {
  const { lat, lon } = cellLatLon(grid.header, i);
  const L = grid.layers;
  const s = scores[i];
  const items = [
    { label: LAYERS.score.short, value: Number.isFinite(s) ? s.toFixed(2) : (L.slope_deg?.[i] ?? 0) > slopeLimit ? 'too steep' : 'n/a' },
    { label: LAYERS.sun.short, value: L.sun_avg ? LAYERS.sun.format(L.sun_avg[i]) : '—' },
    { label: LAYERS.earth.short, value: L.earth_avg ? LAYERS.earth.format(L.earth_avg[i]) : '—' },
    { label: LAYERS.ice.short, value: L.psr ? LAYERS.ice.format(L.psr[i]) : '—' },
    { label: LAYERS.elevation.short, value: L.elev_m ? LAYERS.elevation.format(L.elev_m[i]) : '—' },
    { label: LAYERS.slope.short, value: L.slope_deg ? LAYERS.slope.format(L.slope_deg[i]) : '—' },
  ];
  return { lat, lon, items };
}
