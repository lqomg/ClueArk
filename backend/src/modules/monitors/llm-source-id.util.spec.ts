import { normalizeLlmSourceObjectId } from './llm-source-id.util';

const VALID = '6a4b20e18ccc16464e9f928d';

describe('normalizeLlmSourceObjectId', () => {
  it('accepts plain 24-char hex ids', () => {
    expect(normalizeLlmSourceObjectId(VALID)).toBe(VALID);
    expect(normalizeLlmSourceObjectId(` ${VALID} `)).toBe(VALID);
  });

  it('strips id_ prefix from LLM output', () => {
    expect(normalizeLlmSourceObjectId(`id_${VALID}`)).toBe(VALID);
  });

  it('extracts embedded object id when wrapped in noise', () => {
    expect(normalizeLlmSourceObjectId(`prefix_${VALID}_suffix`)).toBe(VALID);
  });

  it('rejects invalid values', () => {
    expect(normalizeLlmSourceObjectId('')).toBeNull();
    expect(normalizeLlmSourceObjectId('not-an-id')).toBeNull();
    expect(normalizeLlmSourceObjectId('id_notvalid')).toBeNull();
  });
});
