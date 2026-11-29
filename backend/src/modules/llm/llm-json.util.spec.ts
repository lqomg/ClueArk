import { parseJsonContent } from './llm-json.util';

describe('parseJsonContent', () => {
  it('parses bare JSON', () => {
    expect(parseJsonContent('{"ok":true}')).toEqual({ ok: true });
  });

  it('strips markdown fences', () => {
    expect(parseJsonContent('```json\n{"ok":true}\n```')).toEqual({ ok: true });
  });

  it('strips think tags before parsing', () => {
    expect(parseJsonContent('<think>scratch</think>{"ok":true}')).toEqual({ ok: true });
  });
});
