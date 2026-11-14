import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpenCheck, Columns3, MapPin, SlidersHorizontal } from 'lucide-react';
import { useShell } from './store';
import { MAX_SITES, type AnalysisLayer, type Scenario } from './scenario';
import { ScenarioPanel } from './components/ScenarioPanel';
import { ResultsPanel } from './components/ResultsPanel';
import { MoonGlobeView, type GlobeMarker } from '../features/globe/MoonGlobeView';
import { customSiteId, formatCoordinates, parseCustomSite } from '../features/sites/sites';
import { SITES } from '../landing/story';
import { MissionTimeline, scenarioInstant } from '../features/timeline/MissionTimeline';
import { NavigatorTour } from '../features/tour/NavigatorTour';
import { AnalysisPanel } from '../features/analysis/AnalysisPanel';
import { HoloStage } from '../features/heatmap/HoloStage';
import { HEAT_LAYERS, LAYERS, type HeatLayer } from '../features/heatmap/layers';
import { isGridRegion } from '../features/heatmap/grid';
import { ScienceCompare } from '../features/compare/ScienceCompare';
import { BootSequence } from '../features/mission/BootSequence';
import { PrioritiesPanel } from '../features/mission/PrioritiesPanel';
import { useMissionData, useRegionResults } from '../features/mission/useMissionData';
import { sunEarthAt } from '../ephem';
import { useMediaQuery } from './useMediaQuery';
import type { Site } from '../contracts/sites';
import './mission.css';

const curated: Site[] = SITES.map(site => ({ id: site.id, name: site.name, lat: site.lat, lon: site.lon, category: 'artemis3', note: 'Surveyed: LOLA terrain, sunlight, Earth visibility, permanent shadow', source_url: 'https://ntrs.nasa.gov/citations/20250002845' }));
const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
/** Tilted toward the south pole so the Artemis III regions are in view from the start. */
const POLE_VIEW = { lat: -62, lng: -20, altitude: 1.9 };

export default function Navigator() {
  const { scenario, warnings, setScenario } = useShell();
  const mission = useMissionData();
  const results = useRegionResults(mission.grids.data, scenario);
  const narrow = useMediaQuery('(max-width: 1020px)');
  const reducedMotion = useMediaQuery(reducedMotionQuery);
  const [booted, setBooted] = useState(false);
  const [globeReady, setGlobeReady] = useState(false);
  const [leftTab, setLeftTab] = useState<'sites' | 'priorities'>('sites');
  const [leftOpen, setLeftOpen] = useState(true);
  const [compareOpen, setCompareOpen] = useState(false);
  const [tourReplay, setTourReplay] = useState(0);
  const [feedback, setFeedback] = useState('');
  useEffect(() => { if (narrow) setLeftOpen(false); }, [narrow]);

  const demoSites = useMemo(() => mission.demo.data?.sites.map(site => ({ ...site, name: `${site.name} (synthetic demo)` })) ?? [], [mission.demo.data]);
  const catalogue = useMemo(() => [...curated, ...demoSites], [demoSites]);
  const resolve = useCallback((id: string) => {
    const site = catalogue.find(item => item.id === id);
    if (site) return site;
    const point = parseCustomSite(id);
    return point ? { ...point, id, name: `Point ${formatCoordinates(point.lat, point.lon)}` } : undefined;
  }, [catalogue]);
  const focused = scenario.focus ? resolve(scenario.focus) : undefined;
  const region = isGridRegion(focused?.id) ? results[focused.id] : undefined;
  const instant = scenarioInstant(scenario);

  const markers: GlobeMarker[] = useMemo(() => {
    const ids = [...new Set([...curated.map(site => site.id), ...scenario.sites, ...(scenario.focus ? [scenario.focus] : [])])];
    return ids.flatMap((id, index) => {
      const point = resolve(id);
      return point ? [{ id, lat: point.lat, lng: point.lon, name: point.name, kind: 'site' as const, index, variant: isGridRegion(id) ? 'region' as const : id.startsWith('custom') ? 'point' as const : 'site' as const, active: id === scenario.focus }] : [];
    });
  }, [resolve, scenario.sites, scenario.focus]);

  const inspect = useCallback((id: string, layer?: AnalysisLayer) => { setScenario({ focus: id, layer: layer ?? scenario.layer ?? 'terrain' }); setCompareOpen(false); setFeedback(''); if (narrow) setLeftOpen(false); }, [setScenario, scenario.layer, narrow]);
  const closeAnalysis = useCallback(() => setScenario({ focus: undefined, layer: undefined }), [setScenario]);
  const chooseHeat = (heat: HeatLayer) => {
    if (isGridRegion(focused?.id)) setScenario({ heat }, true);
    else setScenario({ heat, focus: 'connecting-ridge', layer: scenario.layer ?? 'terrain' });
    setCompareOpen(false);
  };
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape' && booted) { closeAnalysis(); setCompareOpen(false); } };
    addEventListener('keydown', close);
    return () => removeEventListener('keydown', close);
  }, [closeAnalysis, booted]);
  const addFocused = () => {
    if (!focused || scenario.sites.includes(focused.id)) return;
    if (scenario.sites.length >= MAX_SITES) { setFeedback('Four-place limit reached. Remove one in Compare first.'); return; }
    setScenario({ sites: [...scenario.sites, focused.id] });
    setFeedback(`${focused.name} added to your comparison.`);
  };

  const telemetry = useMemo(() => sunEarthAt(instant), [instant]);
  const place = useMemo(() => {
    const p = focused ?? (scenario.sites[0] ? resolve(scenario.sites[0]) : undefined);
    return p ? { name: p.name, lat: p.lat, lon: p.lon } : undefined;
  }, [focused, scenario.sites, resolve]);
  const comparePlaces = useMemo(() => scenario.sites.flatMap(id => { const p = resolve(id); return p ? [{ id, name: p.name, lat: p.lat, lon: p.lon, region: isGridRegion(id) ? results[id] : undefined }] : []; }), [scenario.sites, resolve, results]);
  const demoInShortlist = scenario.sites.some(id => demoSites.some(site => site.id === id));

  const bootLines = [
    { label: 'Lunar globe · LRO imagery', detail: globeReady ? 'ONLINE' : '', status: globeReady ? 'ready' as const : 'loading' as const },
    { label: 'LOLA terrain survey · 3 regions × 15,625 cells', detail: '160 m', status: mission.grids.status },
    { label: 'Sunlight · Earth visibility · permanent shadow', detail: 'PGDA 69', status: mission.grids.status },
    { label: 'Ephemeris · Astronomy Engine vs JPL Horizons', detail: '±0.003°', status: 'ready' as const },
    { label: 'Site catalogue', detail: `${catalogue.length} SITES`, status: mission.demo.status },
  ];
  const change = useCallback((patch: Partial<Scenario>, replace?: boolean) => setScenario(patch, replace), [setScenario]);
  const finishBoot = useCallback(() => setBooted(true), []);
  const globeOnline = useCallback(() => setGlobeReady(true), []);

  return <main id="main" className={`mission ${focused ? 'mission-focused' : ''} ${region ? 'mission-holo' : ''} ${booted ? 'mission-booted' : ''}`} tabIndex={-1}>
    <div className="mission-stars" aria-hidden="true" />
    <div className="mission-globe"><MoonGlobeView markers={markers} overview={POLE_VIEW} focus={focused} focusAltitude={region ? 0.3 : 0.8} onReady={globeOnline} controlsHidden={!!region} onInspect={point => inspect(point.id ?? customSiteId(point.lat, point.lon))} /></div>
    <div className="mission-vignette" aria-hidden="true" />

    <header className="hud hud-top">
      <div className="hud-mode" data-tour="mode">
        <div role="group" aria-label="Experience mode">{(['explorer', 'planner'] as const).map(mode => <button type="button" key={mode} aria-pressed={scenario.mode === mode} onClick={() => { setScenario({ mode }); setLeftTab('priorities'); setLeftOpen(true); }}>{mode === 'explorer' ? 'Explorer' : 'Planner'}</button>)}</div>
        <p>{scenario.mode === 'explorer' ? 'Plain-language guide: pick a mission goal, read the story.' : 'Exact numbers: tune weights, limits, export data.'}</p>
      </div>
      <dl className="hud-telemetry" aria-label="Telemetry at the playhead">
        <div><dt>UTC</dt><dd>{instant.slice(0, 16).replace('T', ' ')}</dd></div>
        <div className="t-sun"><dt>Sub-solar</dt><dd>{telemetry.sun_lat.toFixed(2)}°, {telemetry.sun_lon.toFixed(1)}°</dd></div>
        <div className="t-earth"><dt>Earth wobble</dt><dd>{telemetry.earth_lat.toFixed(2)}°, {telemetry.earth_lon.toFixed(2)}°</dd></div>
        <div><dt>Earth range</dt><dd>{Math.round(telemetry.earth_dist_km).toLocaleString()} km</dd></div>
      </dl>
      <button type="button" className="hud-link" onClick={() => setTourReplay(n => n + 1)}>Replay briefing</button>
    </header>

    {(leftOpen || !narrow) && <aside className="hud hud-left" data-tour="sites" aria-label="Sites and priorities">
      <div className="hud-tabs" role="tablist" aria-label="Left panel">
        <button type="button" role="tab" aria-selected={leftTab === 'sites'} onClick={() => setLeftTab('sites')}>Sites <span>{scenario.sites.length}/{MAX_SITES}</span></button>
        <button type="button" role="tab" aria-selected={leftTab === 'priorities'} onClick={() => setLeftTab('priorities')}>Priorities</button>
        {narrow && <button type="button" className="hud-close" aria-label="Close panel" onClick={() => setLeftOpen(false)}>×</button>}
      </div>
      <div className="hud-scroll" role="tabpanel">
        {leftTab === 'sites' ? (mission.demo.data
          ? <ScenarioPanel scenario={scenario} data={{ ...mission.demo.data, sites: catalogue }} change={change} onInspect={id => inspect(id)} />
          : mission.demo.status === 'error' ? <div role="alert"><p>The site catalogue could not load. {mission.demo.error}</p><button type="button" className="hud-button" onClick={mission.retry}>Retry</button></div> : <p role="status">Loading site catalogue…</p>)
          : <PrioritiesPanel scenario={scenario} change={change} results={results} />}
      </div>
    </aside>}
    {narrow && !leftOpen && <button type="button" className="hud-fab" onClick={() => setLeftOpen(true)}><MapPin size={16} /> Sites & priorities</button>}

    {region && focused && <div className="mission-holo-wrap" key={focused.id}>
      <HoloStage name={focused.name} grid={region.grid} heat={scenario.heat} scores={region.scores} areas={region.areas} slopeLimit={scenario.slopeLimit} reducedMotion={reducedMotion} />
    </div>}

    {focused && !compareOpen && <div className="hud hud-right mission-analysis" key={`a-${focused.id}`}>
      <AnalysisPanel location={focused} date={instant} layer={scenario.layer ?? 'terrain'} mode={scenario.mode} region={region} slopeLimit={scenario.slopeLimit}
        onLayerChange={layer => setScenario({ layer }, true)} onClose={closeAnalysis} onAdd={addFocused} canAdd={scenario.sites.length < MAX_SITES && !scenario.sites.includes(focused.id)} feedback={feedback} />
    </div>}
    {compareOpen && <div className="hud hud-right mission-comparison">
      <header className="analysis-heading"><div><span className="eyebrow">SHORTLIST · {scenario.sites.length}/{MAX_SITES}</span><h2>Compare places</h2></div><button type="button" onClick={() => setCompareOpen(false)} aria-label="Close comparison">×</button></header>
      <ScienceCompare places={comparePlaces} date={instant} onInspect={id => inspect(id)} onRemove={id => setScenario({ sites: scenario.sites.filter(s => s !== id) })} />
      {demoInShortlist && mission.demo.data && <details className="demo-results"><summary>Synthetic demo sites (engine fixtures)</summary><ResultsPanel data={{ ...mission.demo.data, sites: catalogue }} scenario={{ ...scenario, date: new Date(Date.parse(scenario.date) + (scenario.delay ?? 0) * 86400000).toISOString() }} /></details>}
    </div>}
    {!focused && !compareOpen && booted && <section className="mission-intro" aria-label="Getting started">
      <p className="eyebrow">LUNAR SOUTH POLE · ARTEMIS III REGIONS</p>
      <h1>Find your<br /><em>window.</em></h1>
      <p>Where should we land, and when? Sunlight for power, a line of sight to Earth for radio, safe ground, and water ice nearby, all moving with the date.</p>
      <button type="button" onClick={() => inspect('connecting-ridge', 'terrain')}>Survey Connecting Ridge <span aria-hidden="true">↗</span></button>
      <small>or click a pulsing region on the Moon</small>
    </section>}

    <nav className="hud hud-dock" aria-label="Heatmap layers and tools">
      <div className="dock-layers" data-tour="layers" role="group" aria-label="Heatmap layer">
        {HEAT_LAYERS.map(key => <button type="button" key={key} aria-pressed={!!region && scenario.heat === key} onClick={() => chooseHeat(key)} title={LAYERS[key].label}><i style={{ background: LAYERS[key].ramp[2] }} />{LAYERS[key].short}</button>)}
      </div>
      <div className="dock-tools" data-tour="evidence">
        <button type="button" aria-expanded={compareOpen} onClick={() => setCompareOpen(v => !v)}><Columns3 size={15} /> Compare <span>{scenario.sites.length}</span></button>
        <button type="button" onClick={() => inspect(focused?.id ?? 'connecting-ridge', 'evidence')}><BookOpenCheck size={15} /> Evidence</button>
        <button type="button" className="dock-priorities" onClick={() => { setLeftTab('priorities'); setLeftOpen(true); }}><SlidersHorizontal size={15} /> Priorities</button>
      </div>
    </nav>

    <div className="hud hud-bottom"><MissionTimeline scenario={scenario} change={change} place={place} /></div>

    {(warnings.length > 0 || (scenario.focus && !focused)) && <div className="notice mission-notice" role="alert">{warnings.map(warning => <p key={warning}>{warning}</p>)}{scenario.focus && !focused && <p>This focused location is unavailable. Choose a region or click the Moon.</p>}</div>}
    {!booted && <BootSequence lines={bootLines} onDone={finishBoot} onRetry={mission.retry} />}
    <NavigatorTour enabled={booted} replayKey={tourReplay} />
  </main>;
}
