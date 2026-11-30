import {
  COVER_LINE_UNITS,
  coverWatermarkText,
  escapeXml,
  hashCoverSeed,
  layoutCoverTitle,
  measureCoverUnits,
  normalizeCoverEntities,
  planMonitorCover,
  wrapCoverTitle,
} from './monitor-cover.seed';

describe('monitor-cover.seed', () => {
  it('plans deterministically for same monitorId+title', () => {
    const a = planMonitorCover('507f1f77bcf86cd799439011', '霍尔木兹海峡通行风险');
    const b = planMonitorCover('507f1f77bcf86cd799439011', '霍尔木兹海峡通行风险');
    expect(a).toEqual(b);
    expect(hashCoverSeed('507f1f77bcf86cd799439011', '霍尔木兹海峡通行风险')).toBe(a.seed);
  });

  it('changes plan when title changes', () => {
    const a = planMonitorCover('507f1f77bcf86cd799439011', '专题甲');
    const b = planMonitorCover('507f1f77bcf86cd799439011', '专题乙');
    expect(a.seed).not.toBe(b.seed);
  });

  it('wraps long Chinese to at most two lines with ellipsis', () => {
    const lines = wrapCoverTitle('这是一个非常非常非常长的中文专题标题用来测试折行', 10, 2);
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines[lines.length - 1]).toMatch(/…$/);
  });

  it('wraps English on word boundaries within visual budget', () => {
    const lines = wrapCoverTitle(
      'Semiconductor export controls and substitute progress tracking',
    );
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.every((l) => measureCoverUnits(l) <= COVER_LINE_UNITS + 0.01 || l.endsWith('…'))).toBe(
      true,
    );
    // Should not break common short words mid-word unless whole word exceeds budget
    expect(lines.join(' ')).toMatch(/Semiconductor|export|controls/i);
  });

  it('wraps Japanese and Korean by visual width', () => {
    const ja = wrapCoverTitle('台積電の先端プロセス拡張と供給制約を追跡する');
    const ko = wrapCoverTitle('반도체 수출 통제와 대체 진전 추적');
    expect(ja.length).toBeGreaterThanOrEqual(1);
    expect(ja.length).toBeLessThanOrEqual(2);
    expect(ko.length).toBeGreaterThanOrEqual(1);
    expect(ko.length).toBeLessThanOrEqual(2);
    for (const line of [...ja, ...ko]) {
      if (!line.endsWith('…')) {
        expect(measureCoverUnits(line)).toBeLessThanOrEqual(COVER_LINE_UNITS + 0.05);
      }
    }
  });

  it('scales down font for long titles', () => {
    const short = layoutCoverTitle('美联储观察');
    const long = layoutCoverTitle(
      'Global shipping rates port congestion and Red Sea rerouting outlook desk',
    );
    expect(short.fontScale).toBe(1);
    expect(long.fontScale).toBeLessThan(1);
  });

  it('treats mixed CN+EN with visual width not raw char count', () => {
    const lines = wrapCoverTitle('OpenAI 产品节奏与竞品动态');
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.join('')).toContain('OpenAI');
  });

  it('normalizes entities for watermark and footer (max 3, dedupe)', () => {
    const list = normalizeCoverEntities(
      ['OpenAI', 'openai', 'Anthropic', 'Google DeepMind', 'Extra'],
      3,
    );
    expect(list).toEqual(['OpenAI', 'Anthropic', 'Google DeepMind']);
    expect(coverWatermarkText(list)).toBe('OpenAI');
  });

  it('escapes XML special characters', () => {
    expect(escapeXml(`A & B <C> "x"`)).toBe('A &amp; B &lt;C&gt; &quot;x&quot;');
  });
});
