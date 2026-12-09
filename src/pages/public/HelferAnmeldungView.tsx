import { useEffect, useRef, type ReactNode } from 'react';
import { IconArrowLeft, IconLoader2 } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { tx } from '@/i18n';
import { formatDateTime } from '@/lib/formatters';
import { fieldText, type JourneyRecord } from '@/lib/journey';
import { useHelferAnmeldungPage } from '@/lib/journey/pages/HelferAnmeldung';
import { Bound } from '@/components/blocks/Bound';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessCard } from '@/components/blocks/SuccessStep';
import { PublicShell } from '@/components/PublicShell';
import { CustomSlot } from '@/components/public/CustomSlot';

const SLUG = 'helfer-anmeldung';

export default function HelferAnmeldungView() {
  const page = useHelferAnmeldungPage();
  const e = page.entry;
  const thanksRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (page.state === 'sent') thanksRef.current?.focus?.();
  }, [page.state]);

  if (page.state === 'loading') return <PublicShell loading />;
  if (page.state === 'unavailable') {
    return (
      <PublicShell>
        <div className="flex flex-col items-start gap-3" role="alert">
          <p className="text-sm">{tx('Die Seite konnte gerade nicht geladen werden.')}</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Erneut versuchen')}</Button>
        </div>
      </PublicShell>
    );
  }
  if (page.state === 'missing-link') {
    return (
      <PublicShell>
        <p className="text-sm" role="alert" data-public-link-invalid="">
          {page.base.linkedId
            ? tx('Dieser Link ist nicht mehr gültig. Bitte den aktuellen Link oder QR-Code verwenden.')
            : tx('Dieser Link ist unvollständig. Bitte öffne den Link, den du bekommen hast.')}
        </p>
      </PublicShell>
    );
  }

  const W = e.wizard;
  const S = e.spec.subject;
  const titleOf = (r: JourneyRecord): string => (S && S.title ? fieldText(r, S.title) : '') || fieldText(r, 'schichtart') || '—';
  const whenOf = (r: JourneyRecord): string => {
    const a = fieldText(r, 'beginn');
    const b = fieldText(r, 'ende');
    return [a && (formatDateTime(a) || a), b && (formatDateTime(b) || b)].filter(Boolean).join(' – ');
  };
  const helpersLeft = (r: JourneyRecord): number | null => e.capacity?.free(r) ?? null;
  const parkingTotal = (r: JourneyRecord): string => fieldText(r, 'parkplaetze');

  const placesOf = (r: JourneyRecord): ReactNode => {
    const free = helpersLeft(r);
    const park = parkingTotal(r);
    return (
      <span className="mt-2 flex flex-wrap gap-2 text-sm font-medium">
        {free !== null ? (
          <span className={`rounded-full px-3 py-1 ${free > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`} data-entry-places={free}>
            {free > 0
              ? (free === 1 ? tx('Noch 1 Helfer-Platz frei') : tx('Noch {n} Helfer-Plätze frei').replace('{n}', String(free)))
              : tx('Helfer-Plätze voll — Warteliste')}
          </span>
        ) : null}
        {park ? <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">{tx('Parkplätze am Platz: {n}').replace('{n}', park)}</span> : null}
      </span>
    );
  };

  const subjectCard = (r: JourneyRecord): ReactNode => (
    <>
      <span className="block font-semibold leading-snug">{titleOf(r)}</span>
      <span className="mt-0.5 block text-sm text-muted-foreground">{whenOf(r)}</span>
      {fieldText(r, 'hinweise') ? <span className="mt-1 block whitespace-pre-line text-sm text-muted-foreground">{fieldText(r, 'hinweise')}</span> : null}
      {placesOf(r)}
    </>
  );

  const subject = (): ReactNode => {
    if (e.needsPick) {
      const open = e.tried && !e.subject;
      return (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium" id="schicht-label">{tx('Welche Schicht möchtest du übernehmen?')}</p>
          <div
            role="radiogroup"
            aria-labelledby="schicht-label"
            aria-required="true"
            aria-invalid={open || undefined}
            className={`flex flex-col gap-2 ${open ? 'rounded-2xl ring-2 ring-destructive/40 ring-offset-2 ring-offset-background' : ''}`}
            data-entry-subjects=""
          >
            {e.subjectNote ? <p className="text-sm text-muted-foreground">{e.subjectNote}</p> : null}
            {e.subjects.map(r => {
              const on = e.picked === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => e.pick(r.id)}
                  className={`min-h-11 min-w-11 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    on ? 'border-primary bg-accent' : 'border-border bg-card hover:border-foreground/40'
                  }`}
                >
                  {subjectCard(r)}
                </button>
              );
            })}
          </div>
          {open ? <p role="alert" className="text-sm text-destructive">{tx('Bitte wähle zuerst eine Schicht aus.')}</p> : null}
        </div>
      );
    }
    if (!e.subject) return null;
    return <div className="rounded-2xl bg-muted/50 p-4 sm:p-5" data-entry-subject={e.subject.id}>{subjectCard(e.subject)}</div>;
  };

  const displayBlocks = e.displayBlocks.length > 0 ? (
    <>
      {e.displayBlocks.map(b => (
        <CustomSlot key={b.contract.id} slot={`${SLUG}/${b.contract.id}`} contract={b.contract} fallback={null} />
      ))}
    </>
  ) : null;

  const fieldGrid = (keys: string[]): ReactNode => (
    <div className="grid gap-3 sm:grid-cols-2" data-entry-fields="">
      {keys.filter(k => e.fields.includes(k)).map(k => {
        const fb = e.fieldBlock(k);
        const drawn = (
          <Bound key={k} form={e.form} name={k} className={k === 'parkplatz_benoetigt' ? 'sm:col-span-2' : undefined} rows={4} />
        );
        return fb ? <div key={k} className="sm:col-span-2"><CustomSlot slot={`${SLUG}/${fb.id}`} contract={fb} fallback={drawn} /></div> : drawn;
      })}
    </div>
  );

  const sendState = e.submit.offline ? (
    <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm">
      {tx('Keine Verbindung — deine Eingaben sind gesichert. Sobald das Netz wieder da ist, senden wir sie automatisch.')}
    </p>
  ) : e.submit.limited ? (
    <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm">{tx('Gerade sind viele gleichzeitig hier — wir senden gleich noch einmal.')}</p>
  ) : null;

  let body: ReactNode;
  if (e.uncertain && page.state !== 'sent') {
    body = (
      <div className="flex flex-col items-start gap-3" role="alert">
        <p className="text-sm">{e.uncertain}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'empty') {
    body = (
      <div className="flex flex-col items-start gap-3" data-entry-state="empty">
        <p className="text-sm text-muted-foreground">{tx('Gerade sind keine Schichten offen. Schau später noch einmal vorbei.')}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'sent') {
    body = (
      <SuccessCard focusRef={thanksRef} tabIndex={-1} className="outline-none" role="status"
        heading={e.waiting ? tx('Danke — du stehst auf der Warteliste.') : tx('Danke — du bist als Helfer dabei.')}
        headingProps={{ 'data-entry-waiting': e.waiting ? '' : undefined }}
        rows={[...(e.subject ? [{ key: 'subject', label: tx('Schicht'), value: `${titleOf(e.subject)} · ${whenOf(e.subject)}` }] : []),
          ...e.sent.map(row => ({ key: row.key, label: row.label, value: row.value }))]} rowsProps={{ 'data-entry-sent': '' }}
        actions={(
          <Button type="button" variant="outline" className="min-h-11" onClick={e.another} data-journey-again="">
            {tx('Weitere Schicht eintragen')}
          </Button>
        )}>
        {e.code ? (
          <p className="text-sm" data-entry-code="">
            {tx('Dein Kürzel')}: <span className="rounded-md bg-muted px-2 py-0.5 font-mono font-semibold tracking-widest">{e.code}</span>
          </p>
        ) : null}
      </SuccessCard>
    );
  } else if (W) {
    body = (
      <div className="flex flex-col gap-6">
        {displayBlocks}
        {e.needsPick ? null : subject()}
        <IntentWizardShell currentStep={W.step} onStepChange={W.go} forms={[e.form]} draftKey={W.draftKey} back={false} surface="plain"
          answers={e.needsPick && e.subject ? [{ key: 'subject', label: tx('Schicht'), value: titleOf(e.subject), step: W.pickStep }] : undefined}>
          {W.steps.map((keys, i) => {
            const n = i + 1;
            const last = n === W.steps.length && !W.review;
            return (
              <WizardStep key={`step-${n}`} label={page.stepTitles[i] || tx('Deine Angaben')}>
                <form
                  onSubmit={ev => {
                    if (last) { void e.send(ev); return; }
                    ev.preventDefault();
                    ev.currentTarget.querySelector<HTMLButtonElement>('[data-journey-next]')?.click();
                  }}
                  noValidate
                  className="flex flex-col gap-4"
                  data-entry-state="form"
                  data-entry-step={n}
                >
                  {n === W.pickStep && e.needsPick ? subject() : null}
                  {fieldGrid(keys)}
                  {last ? (
                    <>
                      {sendState}
                      {e.blocked && !(e.needsPick && !e.subject) ? <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive" data-entry-blocked="">{e.blocked}</p> : null}
                      {e.submit.error ? <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{e.submit.error.message}</p> : null}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                        <Button type="button" variant="ghost" className="min-h-11 gap-1.5" onClick={() => W.go(n - 1)} data-journey-back="">
                          <IconArrowLeft size={16} aria-hidden="true" />{tx('Zurück')}
                        </Button>
                        <Button type="submit" disabled={e.submit.submitting} className="min-h-11 w-full sm:w-auto" data-journey-confirm="">
                          {e.submit.submitting ? <IconLoader2 size={16} stroke={1.5} className="mr-2 animate-spin" aria-hidden="true" /> : null}
                          {e.submit.submitting ? tx('Wird gesendet …') : tx('Senden')}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <StepNav onNext={W.check} nextStepLabel={n === W.steps.length ? tx('Prüfen') : page.stepTitles[i + 1] || undefined} />
                  )}
                </form>
              </WizardStep>
            );
          })}
          {W.review ? (
            <WizardStep key="review" label={tx('Prüfen')}>
              <div className="flex flex-col gap-4">
                <SummaryStep
                  forms={[e.form]}
                  submit={e.submit}
                  variants={[{ id: 'send', label: tx('Absenden'), confirm: () => e.send() }]}
                  items={e.subject ? [{ key: 'subject', label: tx('Schicht'), value: `${titleOf(e.subject)} · ${whenOf(e.subject)}`, ...(e.needsPick ? { step: W.pickStep } : {}) }] : []}
                >
                  {e.subject && helpersLeft(e.subject) !== null ? (
                    <p
                      className={`rounded-xl border p-3 text-sm font-medium ${helpersLeft(e.subject)! > 0 ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-amber-300 bg-amber-50 text-amber-800'}`}
                      role="status"
                      data-entry-review-status=""
                    >
                      {helpersLeft(e.subject)! > 0 ? tx('Du bist fest dabei.') : tx('Die Schicht ist voll — du kommst auf die Warteliste.')}
                    </p>
                  ) : null}
                  {e.blocked ? <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive" data-entry-blocked="">{e.blocked}</p> : null}
                  {e.submit.error ? <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{e.submit.error.message}</p> : null}
                </SummaryStep>
              </div>
            </WizardStep>
          ) : null}
        </IntentWizardShell>
      </div>
    );
  } else {
    body = null;
  }

  return (
    <PublicShell title={page.heading} description={page.lead || undefined} facts={page.facts}>
      {body}
    </PublicShell>
  );
}
