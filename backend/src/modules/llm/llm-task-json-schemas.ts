import type { LlmJsonSchemaKey, LlmResponseJsonSchema } from './llm-json-schema.types';
import { SOURCE_PROFILE_SOURCE_ROLES } from '../sources/source-profile';

const STRICT = true;

function feedItemTranslationSchema(): LlmResponseJsonSchema {
  return {
    name: 'feed_item_translation',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        summary: { type: 'string' },
      },
      required: ['title', 'summary'],
      additionalProperties: false,
    },
  };
}

/** Development read-path batch translate; aligns with translateTitleSummaryBatch prompt/parse */
function feedItemTranslationBatchSchema(): LlmResponseJsonSchema {
  return {
    name: 'feed_item_translation_batch',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              summary: { type: 'string' },
            },
            required: ['id', 'title', 'summary'],
            additionalProperties: false,
          },
        },
      },
      required: ['items'],
      additionalProperties: false,
    },
  };
}

function stringArraySchema(maxItems = 20): Record<string, unknown> {
  return {
    type: 'array',
    items: { type: 'string' },
    maxItems,
  };
}

function socialSourceProfileSchema(): LlmResponseJsonSchema {
  return {
    name: 'social_source_profile',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        tags: { ...stringArraySchema(8), minItems: 2 },
        geoMarkets: stringArraySchema(12),
        verticals: stringArraySchema(12),
        industries: stringArraySchema(12),
        languages: stringArraySchema(12),
        contentTypes: stringArraySchema(12),
        topics: stringArraySchema(12),
        updateCadence: { type: 'string' },
        audience: { type: 'string' },
        sourceRole: { type: 'string', enum: [...SOURCE_PROFILE_SOURCE_ROLES] },
        coverage: { type: 'string', minLength: 1, maxLength: 2000 },
      },
      required: [
        'tags',
        'geoMarkets',
        'verticals',
        'industries',
        'languages',
        'contentTypes',
        'topics',
        'updateCadence',
        'audience',
        'sourceRole',
        'coverage',
      ],
      additionalProperties: false,
    },
  };
}

function attachDevelopmentSchema(): LlmResponseJsonSchema {
  return {
    name: 'attach_development',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        attachDevelopmentId: { type: 'string', maxLength: 32 },
        reason: { type: 'string', minLength: 1, maxLength: 400 },
      },
      required: ['attachDevelopmentId', 'reason'],
      additionalProperties: false,
    },
  };
}

function developmentDeltaSchema(): LlmResponseJsonSchema {
  return {
    name: 'development_delta',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        mergeMode: {
          type: 'string',
          enum: ['drop', 'evidence_only', 'upsert_text'],
        },
        hasNewVerifiableFact: { type: 'boolean' },
        reason: { type: 'string', minLength: 1, maxLength: 400 },
      },
      required: ['mergeMode', 'hasNewVerifiableFact', 'reason'],
      additionalProperties: false,
    },
  };
}

function authorDevelopmentSchema(): LlmResponseJsonSchema {
  // Always require non-empty title/summary so wake cannot pass schema with blanks
  // (code also demotes empty wake). For drop, model fills a short note.
  return {
    name: 'author_development',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['wake', 'drop'] },
        importance: { type: 'string', enum: ['critical', 'high', 'medium'] },
        title: { type: 'string', minLength: 1, maxLength: 300 },
        summary: { type: 'string', minLength: 1, maxLength: 2000 },
        mergeMode: { type: 'string', enum: ['upsert_text', 'evidence_only'] },
        reason: { type: 'string', minLength: 1, maxLength: 400 },
        metrics: {
          type: 'array',
          maxItems: 8,
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', minLength: 1, maxLength: 40 },
              rawValue: { type: 'string', minLength: 1, maxLength: 64 },
              asOf: { type: 'string', maxLength: 10 },
            },
            required: ['label', 'rawValue', 'asOf'],
            additionalProperties: false,
          },
        },
      },
      required: [
        'action',
        'importance',
        'title',
        'summary',
        'mergeMode',
        'reason',
        'metrics',
      ],
      additionalProperties: false,
    },
  };
}

function baselineDevelopmentsSchema(): LlmResponseJsonSchema {
  return {
    name: 'baseline_developments',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        conclusion: { type: 'string' },
        developments: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              key: { type: 'string' },
              title: { type: 'string' },
              summary: { type: 'string' },
              itemIds: { type: 'array', items: { type: 'string' } },
              /** ISO-8601 UTC instant when inferable; else empty string (server uses earliest evidence publishedAt) */
              occurredOn: { type: 'string' },
            },
            required: ['key', 'title', 'summary', 'itemIds', 'occurredOn'],
            additionalProperties: false,
          },
        },
      },
      required: ['conclusion', 'developments'],
      additionalProperties: false,
    },
  };
}

function baselineCatchupDevelopmentsSchema(): LlmResponseJsonSchema {
  return {
    name: 'baseline_catchup_developments',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        attach: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              existingId: { type: 'string' },
              itemIds: { type: 'array', items: { type: 'string' } },
            },
            required: ['existingId', 'itemIds'],
            additionalProperties: false,
          },
        },
        developments: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              key: { type: 'string' },
              title: { type: 'string' },
              summary: { type: 'string' },
              itemIds: { type: 'array', items: { type: 'string' } },
              occurredOn: { type: 'string' },
            },
            required: ['key', 'title', 'summary', 'itemIds', 'occurredOn'],
            additionalProperties: false,
          },
        },
      },
      required: ['attach', 'developments'],
      additionalProperties: false,
    },
  };
}

function hengSchema(): LlmResponseJsonSchema {
  return {
    name: 'heng_situation',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        body: { type: 'string' },
      },
      required: ['title', 'body'],
      additionalProperties: false,
    },
  };
}

function webListSelectorsSchema(): LlmResponseJsonSchema {
  return {
    name: 'web_list_selectors',
    strict: STRICT,
    schema: {
      type: 'object',
      properties: {
        listItemSelector: { type: 'string' },
        linkSelector: { type: 'string' },
        titleSelector: { type: 'string' },
        publishedAtSelector: { type: 'string' },
        notes: { type: 'string' },
      },
      required: [
        'listItemSelector',
        'linkSelector',
        'titleSelector',
        'publishedAtSelector',
        'notes',
      ],
      additionalProperties: false,
    },
  };
}

const SCHEMA_BY_KEY: Record<LlmJsonSchemaKey, () => LlmResponseJsonSchema> = {
  feedItemTranslation: feedItemTranslationSchema,
  feedItemTranslationBatch: feedItemTranslationBatchSchema,
  socialSourceProfile: socialSourceProfileSchema,
  attachDevelopment: attachDevelopmentSchema,
  developmentDelta: developmentDeltaSchema,
  authorDevelopment: authorDevelopmentSchema,
  heng: hengSchema,
  webListSelectors: webListSelectorsSchema,
  baselineDevelopments: baselineDevelopmentsSchema,
  baselineCatchupDevelopments: baselineCatchupDevelopmentsSchema,
};

export function getLlmJsonSchema(key: LlmJsonSchemaKey): LlmResponseJsonSchema {
  const factory = SCHEMA_BY_KEY[key];
  if (!factory) {
    throw new Error(`Unknown LLM JSON schema key: ${key}`);
  }
  return factory();
}
