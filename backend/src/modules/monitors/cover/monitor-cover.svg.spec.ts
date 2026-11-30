import { MONITOR_COVER_PALETTES } from './monitor-cover.palettes';
import { MONITOR_COVER_LAYOUT_IDS, planMonitorCover } from './monitor-cover.seed';
import { buildMonitorCoverSvg } from './monitor-cover.svg';
import type { MonitorCoverPlan } from './monitor-cover.types';
import { contrastRatio } from './monitor-cover.contrast';

describe('monitor-cover.svg', () => {
  it('embeds escaped title and viewBox 3:2', () => {
    const plan = planMonitorCover('507f1f77bcf86cd799439011', 'A <B> & C');
    const svg = buildMonitorCoverSvg('A <B> & C', plan, ['Sub <X>']);
    expect(svg).toContain('viewBox="0 0 1200 800"');
    expect(svg).toContain('A &lt;B&gt; &amp; C');
    expect(svg).toContain('Sub &lt;X&gt;');
    expect(svg).not.toContain('A <B>');
  });

  it('night_ribbon on paper_brief uses light title ink on dark ribbon', () => {
    const palette = MONITOR_COVER_PALETTES.find((p) => p.id === 'paper_brief')!;
    const plan: MonitorCoverPlan = {
      layoutId: 'night_ribbon',
      palette,
      seed: 1,
    };
    const title = 'DeepSeek 模型迭代与开源权重发布';
    const svg = buildMonitorCoverSvg(title, plan, ['DeepSeek', '深度求索', 'DeepSeek-V3']);
    // Title sits on accent ribbon (#22201a); fill must contrast (not reuse fg=#22201a).
    const block =
      svg.match(/<text[^>]*font-weight="800"[^>]*>[\s\S]*?DeepSeek/)?.[0] ?? '';
    const fill = block.match(/fill="(#[0-9a-fA-F]{3,6})"/)?.[1];
    const size = Number(block.match(/font-size="(\d+)"/)?.[1] ?? 0);
    expect(fill).toBeTruthy();
    expect(fill!.toLowerCase()).not.toBe(palette.accent.toLowerCase());
    expect(contrastRatio(palette.accent, fill!)).toBeGreaterThanOrEqual(4.5);
    expect(size).toBeGreaterThanOrEqual(60);
  });

  it('keeps font-family XML-safe (no nested double quotes)', () => {
    const plan = planMonitorCover('507f1f77bcf86cd799439011', 'Flagship AI model launches');
    const svg = buildMonitorCoverSvg('Flagship AI model launches', plan, ['OpenAI']);
    expect(svg).toMatch(/font-family="[^"]*"/);
    expect(svg).not.toMatch(/font-family=""\w/);
    expect(svg).toContain("font-family=\"'WenQuanYi Zen Hei'");
  });

  it('draws watermark and entity bar from entities', () => {
    const plan = planMonitorCover('507f1f77bcf86cd799439011', 'OpenAI 产品节奏');
    const svg = buildMonitorCoverSvg('OpenAI 产品节奏', plan, [
      'OpenAI',
      'Anthropic',
      'Google DeepMind',
    ]);
    expect(svg).toContain('OpenAI');
    expect(svg).toContain('Anthropic');
    expect(svg).toContain('Google DeepMind');
    expect(svg).toContain('rotate(-16');
  });

  it('renders every layout without throwing', () => {
    for (let i = 0; i < MONITOR_COVER_LAYOUT_IDS.length; i++) {
      const monitorId = `507f1f77bcf86cd7994390${String(i).padStart(2, '0')}`;
      const plan = planMonitorCover(monitorId, `布局样例 ${i}`);
      const svg = buildMonitorCoverSvg(`布局样例 ${i}`, plan, [`主体${i}`, 'Alpha', 'Beta']);
      expect(svg).toContain('<svg');
      expect(svg.length).toBeGreaterThan(200);
    }
  });
});
