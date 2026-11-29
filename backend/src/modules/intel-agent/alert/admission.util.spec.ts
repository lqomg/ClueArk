import {
  ENTITY_HIT_MIN_SEMANTIC,
  decideAdmission,
  pickAdmissionQuote,
  textHardHitsCoreEntities,
} from './admission.util';
import { MONITOR_SOURCE_ROLE } from '../../monitors/monitor-source-role';

/** Build 2D unit vectors with exact cosine = score (score in [0,1]). */
function vectorsAtCosine(score: number): { itemVec: number[]; monitorVec: number[] } {
  const s = Math.max(0, Math.min(1, score));
  const rest = Math.sqrt(Math.max(0, 1 - s * s));
  return { itemVec: [1, 0], monitorVec: [s, rest] };
}

describe('admission.util', () => {
  const baseGate = {
    quoteMaxLength: 400,
    criteriaPrompt: '',
  };

  it('admits on entity hard hit when semantic score meets floor', () => {
    const { itemVec, monitorVec } = vectorsAtCosine(ENTITY_HIT_MIN_SEMANTIC);
    const d = decideAdmission({
      bindings: [{ sourceId: 's1', role: MONITOR_SOURCE_ROLE.Reference }],
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec,
      monitorVec,
      socialMeta: null,
      socialSourceMissingMeta: false,
      title: 'Starship Flight 10 scrubbed due to weather',
      summary: '',
      entities: ['Starship'],
      keywords: [],
    });
    expect(d.admitted).toBe(true);
    if (d.admitted) {
      expect(d.reasons).toContain('entity_keyword_hit');
      expect(d.semanticScore).toBeGreaterThanOrEqual(ENTITY_HIT_MIN_SEMANTIC);
    }
  });

  it('misses entity hard hit when semantic score is below floor', () => {
    const { itemVec, monitorVec } = vectorsAtCosine(ENTITY_HIT_MIN_SEMANTIC - 0.01);
    const d = decideAdmission({
      bindings: [{ sourceId: 's1', role: MONITOR_SOURCE_ROLE.Reference }],
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec,
      monitorVec,
      socialMeta: null,
      socialSourceMissingMeta: false,
      title: 'Starship Flight 10 scrubbed due to weather',
      summary: '',
      entities: ['Starship'],
      keywords: ['Starship'],
    });
    expect(d.admitted).toBe(false);
  });

  it('does not admit on keyword-only hard hit', () => {
    const { itemVec, monitorVec } = vectorsAtCosine(0.4);
    const d = decideAdmission({
      bindings: [{ sourceId: 's1', role: MONITOR_SOURCE_ROLE.Reference }],
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec,
      monitorVec,
      socialMeta: null,
      socialSourceMissingMeta: false,
      title: 'Partnership ban announcement for water infrastructure',
      summary: '',
      entities: ['Starship'],
      keywords: ['partnership', 'ban'],
    });
    expect(d.admitted).toBe(false);
  });

  it('misses entity hit when vectors are missing', () => {
    const d = decideAdmission({
      bindings: [{ sourceId: 's1', role: MONITOR_SOURCE_ROLE.Reference }],
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec: null,
      monitorVec: null,
      socialMeta: null,
      socialSourceMissingMeta: false,
      title: 'Starship Flight 10 scrubbed due to weather',
      summary: '',
      entities: ['Starship'],
      keywords: [],
    });
    expect(d.admitted).toBe(false);
  });

  it('admits on semantic high without keyword', () => {
    const vec = [1, 0];
    const d = decideAdmission({
      bindings: [{ sourceId: 's1', role: MONITOR_SOURCE_ROLE.Reference }],
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.4,
      judge: baseGate,
      itemVec: vec,
      monitorVec: vec,
      socialMeta: null,
      socialSourceMissingMeta: false,
      title: 'unrelated wording',
      entities: ['Starship'],
      keywords: [],
    });
    expect(d.admitted).toBe(true);
    if (d.admitted) {
      expect(d.reasons).toContain('semantic_high');
    }
  });

  it('misses when neither semantic nor entity nor primary', () => {
    const d = decideAdmission({
      bindings: [{ sourceId: 's1', role: MONITOR_SOURCE_ROLE.Reference }],
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec: [1, 0],
      monitorVec: [0, 1],
      socialMeta: null,
      socialSourceMissingMeta: false,
      title: 'totally unrelated market note',
      entities: ['Starship'],
      keywords: [],
    });
    expect(d.admitted).toBe(false);
  });

  it('admits primary authored social', () => {
    const d = decideAdmission({
      bindings: [
        {
          sourceId: 's1',
          role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
          feedStrictness: 'filtered',
        },
      ],
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec: null,
      monitorVec: null,
      socialMeta: {
        contentRole: 'authored_text',
        sourceFeedEligible: true,
        authoredText: 'We delay the launch.',
      },
      socialSourceMissingMeta: false,
      title: 'We delay the launch.',
      entities: [],
      keywords: [],
    });
    expect(d.admitted).toBe(true);
    if (d.admitted) {
      expect(d.reasons).toContain('primary_authored');
    }
  });

  it('admits primary RSS/web feed items without semantic score (e.g. Product Hunt)', () => {
    const d = decideAdmission({
      bindings: [
        {
          sourceId: 'ph',
          role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
          feedStrictness: 'filtered',
        },
      ],
      sourceIds: ['ph'],
      sourceId: 'ph',
      minCosine: 0.46,
      judge: baseGate,
      itemVec: null,
      monitorVec: null,
      socialMeta: null,
      socialSourceMissingMeta: false,
      title: 'Nuko',
      summary: 'A tiny habit tracker for indie makers',
      entities: ['App Store', '独立开发者'],
      keywords: [],
    });
    expect(d.admitted).toBe(true);
    if (d.admitted) {
      expect(d.reasons).toContain('primary_authored');
    }
  });

  it('textHardHitsCoreEntities matches CJK substring', () => {
    expect(textHardHitsCoreEntities('星舰第十次试飞推迟', ['星舰'], [])).toBe(true);
  });

  it('pickAdmissionQuote prefers authoredText', () => {
    expect(
      pickAdmissionQuote({
        socialMeta: { authoredText: 'hello from author' },
        title: 'title',
        summary: 'sum',
        maxLen: 100,
      }),
    ).toBe('hello from author');
  });

  it('pickAdmissionQuote appends quotedText', () => {
    expect(
      pickAdmissionQuote({
        socialMeta: { authoredText: 'Yes', quotedText: 'OpenAI launched GPT-5' },
        title: 'Yes',
        summary: 'Yes',
        maxLen: 100,
      }),
    ).toBe('Yes\nOpenAI launched GPT-5');
  });

  const primaryBindings = [
    {
      sourceId: 's1',
      role: MONITOR_SOURCE_ROLE.PrimarySubjectFeed,
      feedStrictness: 'filtered' as const,
    },
  ];

  it('drops primary too-short posts without quoted text', () => {
    const d = decideAdmission({
      bindings: primaryBindings,
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec: null,
      monitorVec: null,
      socialMeta: {
        postType: 'original',
        quality: 'too_short',
        sourceFeedEligible: false,
        authoredText: 'Yes',
      },
      socialSourceMissingMeta: false,
      title: 'Yes',
      entities: [],
      keywords: [],
    });
    expect(d).toEqual(expect.objectContaining({ admitted: false, reason: 'social_too_short' }));
  });

  it('drops short authored posts even when quality was not tagged too_short', () => {
    const d = decideAdmission({
      bindings: primaryBindings,
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec: null,
      monitorVec: null,
      socialMeta: {
        postType: 'original',
        quality: 'normal',
        sourceFeedEligible: true,
        authoredText: 'Yep. Yep.',
      },
      socialSourceMissingMeta: false,
      title: 'Yep. Yep.',
      entities: [],
      keywords: [],
    });
    expect(d).toEqual(expect.objectContaining({ admitted: false, reason: 'social_too_short' }));
  });

  it('drops quote tweets missing quoted text even with keyword hit', () => {
    const d = decideAdmission({
      bindings: primaryBindings,
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec: [1, 0],
      monitorVec: [1, 0],
      socialMeta: {
        postType: 'quote',
        quality: 'too_short',
        sourceFeedEligible: false,
        authoredText: 'Yes',
        quotedText: '',
      },
      socialSourceMissingMeta: false,
      title: 'Yes',
      entities: ['GPT-5'],
      keywords: ['GPT-5'],
    });
    expect(d).toEqual(expect.objectContaining({ admitted: false, reason: 'social_quote_missing_text' }));
  });

  it('admits short primary quote when quoted text is present', () => {
    const d = decideAdmission({
      bindings: primaryBindings,
      sourceIds: ['s1'],
      sourceId: 's1',
      minCosine: 0.45,
      judge: baseGate,
      itemVec: null,
      monitorVec: null,
      socialMeta: {
        postType: 'quote',
        quality: 'too_short',
        sourceFeedEligible: true,
        authoredText: 'Yes',
        quotedText: 'OpenAI launched GPT-5 with live browsing',
        contentRole: 'quote',
      },
      socialSourceMissingMeta: false,
      title: 'Yes',
      entities: [],
      keywords: [],
    });
    expect(d.admitted).toBe(true);
    if (d.admitted) {
      expect(d.reasons).toContain('primary_authored');
      expect(d.quote).toContain('GPT-5');
    }
  });
});
