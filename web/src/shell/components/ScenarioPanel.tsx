import { useState, type FormEvent } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { DemoData } from '../data';
import { DEFAULT_SCENARIO, MAX_SITES, validUtc, type Scenario } from '../scenario';
import { Button, Input, Label } from '../ui';
import { SitePicker } from '../../features/sites/SitePicker';
export function ScenarioPanel({ scenario, data, change, onCollapse, onInspect }: { scenario: Scenario; data: DemoData; change: (patch: Partial<Scenario>, replace?: boolean) => void; onCollapse?: () => void; onInspect?: (id: string) => void }) {
  return <aside className="scenario-panel" aria-label="Sites and scenario">
    {onCollapse && <div className="panel-collapse-row"><button type="button" className="panel-collapse-btn" onClick={onCollapse} aria-label="Collapse sites panel"><ChevronLeft size={14} aria-hidden="true" /></button></div>}
    <SitePicker onInspect={onInspect} sites={data.sites} selected={scenario.sites} onChange={sites => change({ sites: sites.slice(0, MAX_SITES) })} />
    <DateWindow key={`${scenario.date}/${scenario.hours}`} scenario={scenario} change={change} />
    <Button variant="outline" className="full-width" onClick={() => change({ sites: DEFAULT_SCENARIO.sites, date: DEFAULT_SCENARIO.date, hours: DEFAULT_SCENARIO.hours, delay: undefined, playhead: undefined })}>Reset sites and window</Button>
  </aside>;
}
function DateWindow({ scenario, change }: { scenario: Scenario; change: (patch: Partial<Scenario>) => void }) {
  const [date, setDate] = useState(scenario.date.slice(0, 16));
  const [hours, setHours] = useState(String(scenario.hours));
  const [error, setError] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    const utc = `${date}:00.000Z`;
    if (!validUtc(utc) || !/^\d+$/.test(hours) || Number(hours) < 1 || Number(hours) > 8760) { setError('Enter a valid UTC date and 1–8760 whole hours.'); return; }
    change({ date: utc, hours: Number(hours) }); setError('');
  }
  return <form onSubmit={submit} className="date-form" noValidate>
    <Label htmlFor="date">Landing date & time (UTC)</Label><Input id="date" type="datetime-local" value={date} onChange={e => setDate(e.target.value)} aria-describedby="window-help date-error" aria-invalid={!!error} />
    <Label htmlFor="hours">Mission length (h)</Label><Input id="hours" type="number" min="1" max="8760" step="1" value={hours} onChange={e => setHours(e.target.value)} aria-describedby="window-help date-error" aria-invalid={!!error} />
    <p id="window-help" className="hint">UTC. Sun and Earth positions work for any date; synthetic demo-site metrics only cover 336 h from 14 Nov 2026, 12:00.</p><p id="date-error" className="error-text" role={error ? 'alert' : undefined}>{error}</p>
    <Button type="submit" variant="secondary" className="full-width">Apply window</Button>
  </form>;
}
