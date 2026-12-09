import { useMemo, useState } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { IconPlus, IconUserPlus, IconUsers, IconCar, IconClockHour4, IconCalendarEvent, IconHourglass } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import type { Schichten, Anmeldungen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen } from '@/lib/polish';
import { countOf } from '@/config/plan';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { CalendarWidget, type CalendarEvent } from '@/components/widgets/CalendarWidget';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';

type Filter = 'all' | 'open' | 'wait';

interface ShiftStat {
  rec: Schichten;
  label: string;
  start: Date | null;
  needed: number;
  fest: number;
  wait: number;
  free: number;
  parkTotal: number;
  parkUsed: number;
  parkFree: number;
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { schichten, anmeldungen } = data;
  const crud = useEntityCrud(data);
  const clock = useClock();
  const [filter, setFilter] = useState<Filter>('all');
  const locale = dateFnsLocale();

  const stats = useMemo<ShiftStat[]>(() => {
    const byShift = new Map<string, Anmeldungen[]>();
    for (const a of anmeldungen) {
      const id = extractRecordId(a.fields.schicht);
      if (!id) continue;
      const list = byShift.get(id) ?? [];
      list.push(a);
      byShift.set(id, list);
    }
    return schichten
      .map((s): ShiftStat => {
        const list = byShift.get(s.record_id) ?? [];
        const fest = list.filter(a => lookupKey(a.fields.status) !== 'warteliste');
        const wait = list.length - fest.length;
        const needed = s.fields.benoetigte_helfer ?? 0;
        const parkTotal = s.fields.parkplaetze ?? 0;
        const parkUsed = fest.filter(a => a.fields.parkplatz_benoetigt).length;
        const d = s.fields.beginn ? parseISO(s.fields.beginn) : null;
        return {
          rec: s,
          label: s.fields.schichtart?.label ?? '—',
          start: d && isValid(d) ? d : null,
          needed,
          fest: fest.length,
          wait,
          free: Math.max(0, needed - fest.length),
          parkTotal,
          parkUsed,
          parkFree: Math.max(0, parkTotal - parkUsed),
        };
      })
      .sort((a, b) => (a.start?.getTime() ?? 0) - (b.start?.getTime() ?? 0));
  }, [schichten, anmeldungen]);

  const upcoming = stats.filter(s => !s.start || s.start >= clock || (s.rec.fields.ende && parseISO(s.rec.fields.ende) >= clock));
  const openShifts = upcoming.filter(s => s.free > 0);
  const waitShifts = stats.filter(s => s.wait > 0);
  const totalNeeded = stats.reduce((n, s) => n + s.needed, 0);
  const totalFest = stats.reduce((n, s) => n + Math.min(s.fest, s.needed), 0);
  const totalWait = stats.reduce((n, s) => n + s.wait, 0);
  const parkFreeTotal = stats.reduce((n, s) => n + s.parkFree, 0);
  const parkTotal = stats.reduce((n, s) => n + s.parkTotal, 0);

  const shiftTitle = (s: ShiftStat) => s.start ? `${s.label} · ${format(s.start, 'EEE dd.MM. HH:mm', { locale })}` : s.label;

  const visible = stats.filter(s => filter === 'all' || (filter === 'open' ? s.free > 0 : s.wait > 0));
  const events: CalendarEvent[] = visible.flatMap(s => {
    if (!s.start || !s.rec.fields.beginn) return [];
    return [{
      id: `schicht:${s.rec.record_id}`,
      start: s.rec.fields.beginn,
      end: s.rec.fields.ende,
      title: s.label,
      subtitle: s.wait > 0
        ? tx`${s.fest}/${s.needed} Helfer · ${s.wait} Warteliste · Parkplätze ${s.parkUsed}/${s.parkTotal}`
        : tx`${s.fest}/${s.needed} Helfer · Parkplätze ${s.parkUsed}/${s.parkTotal}`,
      tone: s.free === 0 ? 'success' : s.wait > 0 ? 'warning' : 'primary',
    }];
  });

  const newest = useMemo(
    () => [...anmeldungen]
      .sort((a, b) => (b.fields.eintragungsdatum ?? b.created_at).localeCompare(a.fields.eintragungsdatum ?? a.created_at)),
    [anmeldungen],
  );
  const shiftName = (a: Anmeldungen) => {
    const id = extractRecordId(a.fields.schicht);
    const s = stats.find(x => x.rec.record_id === id);
    return s ? shiftTitle(s) : '—';
  };

  const chartRows: ChartRow<Anmeldungen>[] = anmeldungen.map(a => ({ id: `anmeldung:${a.record_id}`, data: a }));

  const next = upcoming.find(s => s.start && s.start >= clock);
  const needy = openShifts.slice(0, 2).map(s => s.label);
  let context: string;
  if (stats.length === 0) {
    context = tx`Lege die erste Schicht an, dann können sich Helferinnen und Helfer eintragen.`;
  } else if (openShifts.length > 0) {
    context = tx`Noch Plätze frei bei ${namen(needy)} — ${countOf('anmeldungen', totalWait, appLabel('anmeldungen'))} auf der Warteliste.`;
  } else if (next) {
    context = tx`Alle kommenden Schichten sind besetzt — als Nächstes: ${shiftTitle(next)}.`;
  } else {
    context = tx`Alle Schichten sind besetzt.`;
  }

  const goFlow = () => { window.location.hash = '/intents/helfer-anmelden'; };
  const toggle = (f: Filter) => setFilter(cur => (cur === f ? 'all' : f));

  const openDetail = (id: string) => {
    const s = schichten.find(x => x.record_id === id);
    if (s) crud.schichten.openDetail(s);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={goFlow}
            className="inline-flex items-center gap-1.5 min-h-10 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-muted transition-colors"
          >
            <IconUserPlus size={16} className="shrink-0" />
            {tx('Für Schicht anmelden')}
          </button>
          {crud.schichten.canWrite && (
            <button
              type="button"
              onClick={() => crud.schichten.openCreate({})}
              className="inline-flex items-center gap-1.5 min-h-10 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <IconPlus size={16} className="shrink-0" />
              {tx('Schicht anlegen')}
            </button>
          )}
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        kpis={
          <StatStrip>
            <StatStripItem
              title={tx('Helfer besetzt')}
              value={`${totalFest}/${totalNeeded}`}
              icon={<IconUsers size={16} className="text-muted-foreground" />}
              tone={totalNeeded > 0 && totalFest >= totalNeeded ? 'success' : 'default'}
            />
            <StatStripItem
              title={tx('Schichten mit freien Plätzen')}
              value={openShifts.length}
              icon={<IconCalendarEvent size={16} className="text-muted-foreground" />}
              tone={openShifts.length > 0 ? 'primary' : 'default'}
              onClick={() => toggle('open')}
              active={filter === 'open'}
            />
            <StatStripItem
              title={tx('Auf der Warteliste')}
              value={totalWait}
              icon={<IconHourglass size={16} className="text-muted-foreground" />}
              tone={totalWait > 0 ? 'warning' : 'default'}
              onClick={() => toggle('wait')}
              active={filter === 'wait'}
            />
            <StatStripItem
              title={tx('Parkplätze frei')}
              value={`${parkFreeTotal}/${parkTotal}`}
              icon={<IconCar size={16} className="text-muted-foreground" />}
              tone={parkTotal > 0 && parkFreeTotal === 0 ? 'warning' : 'default'}
            />
          </StatStrip>
        }
        primary={
          <CalendarWidget
            events={events}
            defaultView="agenda"
            views={['agenda', 'week', 'month']}
            locale={locale}
            weekStartsOn={1}
            onEventClick={ev => openDetail(ev.id.split(':')[1])}
            onRangeCreate={crud.schichten.canWrite
              ? (start, end) => crud.schichten.openCreate({
                  beginn: format(start, "yyyy-MM-dd'T'HH:mm"),
                  ende: format(end, "yyyy-MM-dd'T'HH:mm"),
                })
              : undefined}
          />
        }
        aside={
          <>
            <WorkList
              title={tx('Schichten mit freien Plätzen')}
              icon={<IconUsers size={16} />}
              items={openShifts.map(s => ({
                id: s.rec.record_id,
                title: shiftTitle(s),
                secondLine: (
                  <>
                    <span className="font-medium text-primary">{tx`${s.free} Helfer gesucht`}</span>
                    <span className="text-muted-foreground">{tx` · Parkplätze frei: ${s.parkFree}/${s.parkTotal}`}</span>
                    {s.wait > 0 && <span className="text-amber-600">{tx` · ${s.wait} Warteliste`}</span>}
                  </>
                ),
                action: { label: tx('Anmelden'), onClick: goFlow },
              }))}
              onItemClick={openDetail}
              empty={{
                text: next ? tx`Alle besetzt — nächste Schicht: ${shiftTitle(next)}` : tx`Keine kommenden Schichten offen.`,
                action: crud.schichten.canWrite ? { label: tx('Schicht anlegen'), onClick: () => crud.schichten.openCreate({}) } : undefined,
              }}
            />
            <WorkList
              title={tx('Neueste Anmeldungen')}
              icon={<IconClockHour4 size={16} />}
              items={newest.slice(0, 6).map(a => {
                const wl = lookupKey(a.fields.status) === 'warteliste';
                return {
                  id: a.record_id,
                  title: `${a.fields.vorname ?? ''} ${a.fields.nachname ?? ''}`.trim() || '—',
                  secondLine: (
                    <>
                      <span className={wl ? 'font-medium text-amber-600' : 'font-medium text-emerald-600'}>
                        {a.fields.status?.label ?? tx('Fest dabei')}
                      </span>
                      <span className="text-muted-foreground"> · {shiftName(a)}</span>
                      {a.fields.parkplatz_benoetigt && <span className="text-muted-foreground"> · P</span>}
                    </>
                  ),
                };
              })}
              onItemClick={id => {
                const a = anmeldungen.find(x => x.record_id === id);
                if (a) crud.anmeldungen.openDetail(a);
              }}
              max={6}
              empty={{
                text: tx('Noch keine Anmeldungen — teile den Link zur Anmeldeseite.'),
                action: { label: tx('Für Schicht anmelden'), onClick: goFlow },
              }}
            />
            <ChartWidget<Anmeldungen>
              title={tx('Anmeldungen nach Status')}
              rows={chartRows}
              dimension={{ kind: 'category', accessor: r => r.data.fields.status, label: tx('Status'), mark: 'donut' }}
              tone={seg => (seg.key === 'warteliste' ? 'warning' : 'default')}
            />
          </>
        }
      />
      {crud.surfaces}
    </div>
  );
}
