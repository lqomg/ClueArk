import { getLlmJsonSchema } from './llm-task-json-schemas';

describe('LLM task JSON schemas', () => {
  it('batch translation schema requires items[] with id/title/summary', () => {
    const schema = getLlmJsonSchema('feedItemTranslationBatch').schema as {
      properties: Record<string, unknown>;
      required: string[];
    };
    expect(schema.required).toEqual(['items']);
    expect(schema.properties).toHaveProperty('items');
    const items = schema.properties.items as {
      type: string;
      items: { required: string[]; properties: Record<string, unknown> };
    };
    expect(items.type).toBe('array');
    expect(items.items.required).toEqual(
      expect.arrayContaining(['id', 'title', 'summary']),
    );
  });

  it('attachDevelopment schema is attach id + reason only', () => {
    const schema = getLlmJsonSchema('attachDevelopment').schema as {
      properties: Record<string, unknown>;
      required: string[];
    };
    expect(schema.required).toEqual(['attachDevelopmentId', 'reason']);
    expect(schema.properties).not.toHaveProperty('action');
    expect(schema.properties).not.toHaveProperty('title');
  });

  it('developmentDelta schema is mergeMode + hasNewVerifiableFact + reason', () => {
    const schema = getLlmJsonSchema('developmentDelta').schema as {
      properties: Record<string, { enum?: string[] }>;
      required: string[];
    };
    expect(schema.required).toEqual(['mergeMode', 'hasNewVerifiableFact', 'reason']);
    expect(schema.properties.mergeMode.enum).toEqual([
      'drop',
      'evidence_only',
      'upsert_text',
    ]);
    expect(schema.properties).toHaveProperty('hasNewVerifiableFact');
    expect(schema.properties).not.toHaveProperty('title');
    expect(schema.properties).not.toHaveProperty('attachDevelopmentId');
  });

  it('webListSelectors schema requires selector fields', () => {
    const schema = getLlmJsonSchema('webListSelectors').schema as {
      properties: Record<string, unknown>;
      required: string[];
    };
    expect(schema.required).toEqual(
      expect.arrayContaining([
        'listItemSelector',
        'linkSelector',
        'titleSelector',
        'publishedAtSelector',
        'notes',
      ]),
    );
  });

  it('authorDevelopment schema does not choose attach', () => {
    const schema = getLlmJsonSchema('authorDevelopment').schema as {
      properties: Record<string, unknown>;
      required: string[];
    };
    expect(schema.properties).not.toHaveProperty('attachDevelopmentId');
    expect(schema.required).toEqual(
      expect.arrayContaining(['action', 'mergeMode', 'title', 'summary', 'metrics']),
    );
  });
});
