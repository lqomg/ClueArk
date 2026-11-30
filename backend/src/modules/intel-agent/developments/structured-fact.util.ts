/** Merge split unit/delta into one display string; skip if already present. */
export function composeMetricValue(rawValue: string, unit = '', delta = ''): string {
  let value = rawValue.trim();
  const note = delta.trim();
  if (note && !value.includes(note)) value = `${note} ${value}`.trim();
  const suffix = unit.trim();
  if (suffix && !value.includes(suffix)) {
    value = /^[%$€£¥]$/.test(suffix) ? `${value}${suffix}` : `${value} ${suffix}`;
  }
  return value.slice(0, 64);
}

/**
 * Development card structured facts (versioned discriminated union).
 * Missing fields → plain fact card UI; do not fabricate values to fill card type.
 */
export const STRUCTURED_FACT_KINDS = [
  'quote',
  'metric',
  'location_event',
  'policy',
  'release',
  'state_change',
] as const;
export type StructuredFactKind = (typeof STRUCTURED_FACT_KINDS)[number];

export type QuoteFact = {
  kind: 'quote';
  quote: string;
  speaker?: string;
  role?: string;
  organization?: string;
  venue?: string;
};

export type MetricFact = {
  kind: 'metric';
  metric: string;
  value: string;
  unit?: string;
  period?: string;
  prior?: string;
  consensus?: string;
  delta?: string;
};

export type LocationEventFact = {
  kind: 'location_event';
  actor?: string;
  action: string;
  target?: string;
  location?: string;
  status?: string;
};

export type PolicyFact = {
  kind: 'policy';
  issuer?: string;
  instrument?: string;
  stage?: string;
  effectiveDate?: string;
  scope?: string;
};

export type ReleaseFact = {
  kind: 'release';
  product?: string;
  version?: string;
  price?: string;
  availability?: string;
  market?: string;
};

export type StateChangeFact = {
  kind: 'state_change';
  entity?: string;
  from?: string;
  to: string;
  effectiveAt?: string;
};

export type StructuredFact =
  | QuoteFact
  | MetricFact
  | LocationEventFact
  | PolicyFact
  | ReleaseFact
  | StateChangeFact;

function clip(raw: unknown, max: number): string {
  return String(raw ?? '').trim().slice(0, max);
}

function optionalClip(raw: unknown, max: number): string | undefined {
  const v = clip(raw, max);
  return v || undefined;
}

/** Validate and trim LLM/imported structured facts; invalid → null. */
export function normalizeStructuredFact(raw: unknown): StructuredFact | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const row = raw as Record<string, unknown>;
  const kind = String(row.kind ?? '').trim();
  if (!(STRUCTURED_FACT_KINDS as readonly string[]).includes(kind)) return null;

  switch (kind as StructuredFactKind) {
    case 'quote': {
      const quote = clip(row.quote, 800);
      if (!quote) return null;
      return {
        kind: 'quote',
        quote,
        speaker: optionalClip(row.speaker, 120),
        role: optionalClip(row.role, 120),
        organization: optionalClip(row.organization, 160),
        venue: optionalClip(row.venue, 160),
      };
    }
    case 'metric': {
      const metric = clip(row.metric, 120);
      const value = clip(
        composeMetricValue(clip(row.value, 64), clip(row.unit, 32), clip(row.delta, 64)),
        64,
      );
      if (!metric || !value) return null;
      return {
        kind: 'metric',
        metric,
        value,
        period: optionalClip(row.period, 64),
      };
    }
    case 'location_event': {
      const action = clip(row.action, 160);
      if (!action) return null;
      return {
        kind: 'location_event',
        actor: optionalClip(row.actor, 120),
        action,
        target: optionalClip(row.target, 160),
        location: optionalClip(row.location, 160),
        status: optionalClip(row.status, 80),
      };
    }
    case 'policy': {
      const instrument = clip(row.instrument, 160) || clip(row.scope, 160);
      if (!instrument && !clip(row.issuer, 120)) return null;
      return {
        kind: 'policy',
        issuer: optionalClip(row.issuer, 120),
        instrument: optionalClip(row.instrument, 160),
        stage: optionalClip(row.stage, 64),
        effectiveDate: optionalClip(row.effectiveDate, 40),
        scope: optionalClip(row.scope, 200),
      };
    }
    case 'release': {
      const product = clip(row.product, 160);
      if (!product) return null;
      return {
        kind: 'release',
        product,
        version: optionalClip(row.version, 64),
        price: optionalClip(row.price, 64),
        availability: optionalClip(row.availability, 120),
        market: optionalClip(row.market, 120),
      };
    }
    case 'state_change': {
      const to = clip(row.to, 160);
      if (!to) return null;
      return {
        kind: 'state_change',
        entity: optionalClip(row.entity, 160),
        from: optionalClip(row.from, 160),
        to,
        effectiveAt: optionalClip(row.effectiveAt, 40),
      };
    }
    default:
      return null;
  }
}
