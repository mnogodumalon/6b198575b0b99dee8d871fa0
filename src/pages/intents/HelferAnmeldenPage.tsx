/**
 * Für Schicht anmelden — 3-Schritt-Wizard.
 * Steps: 1) Schicht wählen → 2) Optional frühere Anmeldung wählen → 3) Übersicht (fest dabei oder Warteliste,
 * Hinweis bei weiterer Schicht am selben Tag) prüfen & absenden.
 * Reads: schichten, anmeldungen. Writes: anmeldungen (via useHelferAnmeldenFlow).
 * Composes: IntentWizardShell, EntitySelectStep, StepNav, SummaryStep, SuccessStep.
 */
import { useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IconAlertTriangle, IconCircleCheck, IconClockPause } from '@tabler/icons-react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import {
  fieldText, fieldLookup, fieldNumber, fieldDate, fieldRef, refFilter, useRecordCount, useLiveList,
} from '@/lib/journey';
import { useHelferAnmeldenFlow } from '@/lib/journey/flows/HelferAnmelden';
import { tx } from '@/i18n';

function dayOf(iso: string | null): string {
  return iso ? iso.slice(0, 10) : '';
}

function when(iso: string | null): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy HH:mm');
  } catch {
    return iso;
  }
}

export default function HelferAnmeldenPage() {
  const [step, setStep] = useState(1);
  // the checks run inside the hook's send; they read the current picks through this ref
  const pickRef = useRef<{ schichtId: string; email: string }>({ schichtId: '', email: '' });

  const flow = useHelferAnmeldenFlow({
    steps: { schicht: 1, fruehere_anmeldung: 2 },
    items: {
      schicht: r => ({
        id: r.id,
        title: `${fieldLookup(r, 'schichtart')?.label ?? tx('Schicht')} · ${when(fieldDate(r, 'beginn'))}`,
        subtitle: tx`bis ${when(fieldDate(r, 'ende'))} · ${fieldNumber(r, 'benoetigte_helfer') ?? 0} Helfer gesucht`,
      }),
      fruehere_anmeldung: r => ({
        id: r.id,
        title: `${fieldText(r, 'vorname')} ${fieldText(r, 'nachname')}`.trim() || tx('Ohne Namen'),
        subtitle: fieldText(r, 'email'),
      }),
    },
    where: {
      fruehere_anmeldung: r => fieldLookup(r, 'status') !== null,
    },
    check: async ({ port }) => {
      const { schichtId, email } = pickRef.current;
      if (!schichtId || !email) return null;
      const rows = await port.list('anmeldungen', { filter: refFilter('schicht', schichtId) });
      const dup = rows.some(r => fieldText(r, 'email').toLowerCase() === email.toLowerCase());
      return dup ? tx('Mit dieser E-Mail-Adresse gibt es für diese Schicht schon eine Anmeldung.') : null;
    },
  });

  const form = flow.forms.anmeldungen;
  const schichtId = (form.get('schicht') as string) || '';
  const fruehereId = (form.get('fruehere_anmeldung') as string) || '';
  const schicht = schichtId ? flow.picks.schicht.recordOf(schichtId) : undefined;
  const fruehere = fruehereId ? flow.picks.fruehere_anmeldung.recordOf(fruehereId) : undefined;
  const email = fruehere ? fieldText(fruehere, 'email') : '';
  pickRef.current = { schichtId, email };

  const taken = useRecordCount(flow.port, 'anmeldungen', {
    filter: schichtId ? refFilter('schicht', schichtId) : undefined,
    where: r => fieldRef(r, 'schicht') === schichtId,
    enabled: Boolean(schichtId),
  });
  const mine = useLiveList(flow.port, 'anmeldungen', { intervalMs: 0, enabled: Boolean(email) });
  const shifts = useLiveList(flow.port, 'schichten', { intervalMs: 0, enabled: Boolean(email) });

  const needed = schicht ? fieldNumber(schicht, 'benoetigte_helfer') ?? 0 : 0;
  const count = taken.count;
  const isFest = count !== null ? count < needed : null;

  const sameDay = (() => {
    if (!schicht || !email) return [];
    const day = dayOf(fieldDate(schicht, 'beginn'));
    const mineShiftIds = mine.records
      .filter(r => fieldText(r, 'email').toLowerCase() === email.toLowerCase())
      .map(r => fieldRef(r, 'schicht'))
      .filter(id => id && id !== schichtId);
    return shifts.records.filter(s => mineShiftIds.includes(s.id) && dayOf(fieldDate(s, 'beginn')) === day);
  })();

  const schichtTitle = schicht
    ? `${fieldLookup(schicht, 'schichtart')?.label ?? ''} · ${when(fieldDate(schicht, 'beginn'))}`
    : '';

  return (
    <IntentWizardShell
      title={tx('Für Schicht anmelden')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Trag dich für eine Schicht ein und sieh gleich, ob du fest dabei bist.'),
        needs: [tx('Die Schicht, bei der du helfen willst')],
      }}
    >
      <WizardStep label={tx('Schicht')} description={tx('Bei welcher Schicht möchtest du helfen?')}>
        <EntitySelectStep
          {...flow.picks.schicht.select}
          {...flow.pick('schicht')}
          searchPlaceholder={tx('Schicht suchen …')}
          emptyText={tx('Aktuell sind keine kommenden Schichten offen.')}
        />
      </WizardStep>

      <WizardStep
        label={tx('Frühere Anmeldung')}
        description={tx('Optional: Übernimm deine Daten aus einer früheren Anmeldung.')}
        needs={['schicht']}
      >
        <div className="space-y-4">
          <EntitySelectStep
            {...flow.picks.fruehere_anmeldung.select}
            {...flow.pick('fruehere_anmeldung')}
            searchPlaceholder={tx('Name oder E-Mail …')}
            emptyText={tx('Keine frühere Anmeldung gefunden — du kannst direkt weitermachen.')}
          />
          <StepNav
            onBack={() => setStep(1)}
            onNext={() => flow.validateStep(2)}
            nextStepLabel={tx('Übersicht')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')} description={tx('Schau, ob du fest dabei oder auf der Warteliste bist.')} needs={['schicht']}>
        {!flow.submit.done && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-border bg-card p-4 space-y-2">
              <p className="font-medium text-foreground">{schichtTitle}</p>
              {isFest === null ? (
                <p className="text-sm text-muted-foreground">{tx('Belegung wird geladen …')}</p>
              ) : isFest ? (
                <p className="flex items-start gap-2 text-sm text-emerald-700 bg-emerald-100 rounded-lg p-3">
                  <IconCircleCheck size={18} className="shrink-0 mt-0.5" />
                  <span>{tx`Du bist fest dabei — ${count ?? 0} von ${needed} Plätzen sind bisher vergeben.`}</span>
                </p>
              ) : (
                <p className="flex items-start gap-2 text-sm text-amber-800 bg-amber-100 rounded-lg p-3">
                  <IconClockPause size={18} className="shrink-0 mt-0.5" />
                  <span>{tx`Die Schicht ist voll (${count ?? 0} von ${needed}). Du kommst auf die Warteliste.`}</span>
                </p>
              )}
              {sameDay.length > 0 && (
                <p className="flex items-start gap-2 text-sm text-amber-800 bg-amber-100 rounded-lg p-3">
                  <IconAlertTriangle size={18} className="shrink-0 mt-0.5" />
                  <span>{tx('Hinweis: Du hast am selben Tag schon eine andere Schicht. Du kannst dich trotzdem eintragen.')}</span>
                </p>
              )}
            </div>
            <SummaryStep
              forms={flow.formList}
              submit={flow.submit}
              items={[
                ...(fruehere
                  ? [{ key: 'fruehere_name', label: tx('Daten von'), value: flow.picks.fruehere_anmeldung.labelOf(fruehereId) ?? '' }]
                  : []),
                {
                  key: 'status_preview',
                  label: tx('Status'),
                  value: isFest === null ? '—' : isFest ? tx('Fest dabei') : tx('Warteliste'),
                },
              ]}
              whatHappensNext={tx('Status und Eintragungsdatum setzt das System beim Absenden.')}
            />
          </div>
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[{ label: tx('Zum Dashboard'), href: '#/' }]}
        />
      )}
    </IntentWizardShell>
  );
}
