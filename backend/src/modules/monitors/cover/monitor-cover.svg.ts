import {
  escapeXml,
  layoutCoverTitle,
  normalizeCoverEntities,
  coverWatermarkText,
  scaledCoverFontSize,
  type CoverTitleLayout,
} from './monitor-cover.seed';
import { inkOn, pickOnColor } from './monitor-cover.contrast';
import type { MonitorCoverPlan } from './monitor-cover.types';
import {
  MONITOR_COVER_HEIGHT,
  MONITOR_COVER_WIDTH,
} from './monitor-cover.types';

/** Single quotes inside XML double-quoted attributes — nested `"` breaks librsvg/XML. */
const FONT_STACK =
  "'WenQuanYi Zen Hei','Noto Sans CJK SC','Noto Sans SC','Yu Gothic','Hiragino Sans','Malgun Gothic','Apple SD Gothic Neo','Microsoft YaHei','PingFang SC',sans-serif";
const FONT_SERIF =
  "'WenQuanYi Zen Hei','Noto Serif CJK SC','Noto Serif SC','Yu Mincho','Songti SC',serif";
const FONT_MONO =
  "'IBM Plex Mono','Noto Sans Mono','WenQuanYi Zen Hei',ui-monospace,monospace";

type Decor = {
  entities: string[];
  watermark: string;
};

function titleBlock(
  lines: string[],
  opts: {
    x: number;
    y: number;
    fill: string;
    size: number;
    anchor?: 'start' | 'middle' | 'end';
    font?: string;
    weight?: number;
  },
): string {
  const size = opts.size;
  const anchor = opts.anchor ?? 'start';
  const font = opts.font ?? FONT_STACK;
  const weight = opts.weight ?? 700;
  const lineH = Math.round(size * 1.18);
  const tspans = lines
    .map((line, i) => {
      const dy = i === 0 ? 0 : lineH;
      return `<tspan x="${opts.x}" dy="${dy}">${escapeXml(line)}</tspan>`;
    })
    .join('');
  return `<text x="${opts.x}" y="${opts.y}" fill="${opts.fill}" font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${tspans}</text>`;
}

function brandLabel(x: number, y: number, fill: string, anchor: 'start' | 'middle' | 'end' = 'start'): string {
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="${FONT_MONO}" font-size="28" letter-spacing="3" text-anchor="${anchor}" opacity="0.92">CLUEARK · MONITOR</text>`;
}

/** Main subject diagonal watermark (decorative, may be faint; main copy must not use this opacity) */
function watermarkLayer(
  text: string,
  fill: string,
  opts?: { opacity?: number; x?: number; y?: number; size?: number },
): string {
  const t = text.trim();
  if (!t) return '';
  const opacity = opts?.opacity ?? 0.14;
  const x = opts?.x ?? 40;
  const y = opts?.y ?? 460;
  const size = opts?.size ?? 108;
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="${FONT_STACK}" font-size="${size}" font-weight="900" opacity="${opacity}" transform="rotate(-16 ${x} ${y})" letter-spacing="-1">${escapeXml(t)}</text>`;
}

/** Up to 3 entities in footer bar, separated by · */
function entityBar(
  entities: string[],
  fill: string,
  opts?: { x?: number; y?: number; anchor?: 'start' | 'middle'; opacity?: number },
): string {
  if (!entities.length) return '';
  const x = opts?.x ?? 72;
  const y = opts?.y ?? 744;
  const anchor = opts?.anchor ?? 'start';
  const opacity = opts?.opacity ?? 0.88;
  const label = entities.map((e) => escapeXml(e)).join('  ·  ');
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="${FONT_MONO}" font-size="26" letter-spacing="1.2" text-anchor="${anchor}" opacity="${opacity}">${label}</text>`;
}

function svgShell(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${MONITOR_COVER_WIDTH}" height="${MONITOR_COVER_HEIGHT}" viewBox="0 0 ${MONITOR_COVER_WIDTH} ${MONITOR_COVER_HEIGHT}">
${body}
</svg>`;
}

function sz(base: number, layout: CoverTitleLayout): number {
  return scaledCoverFontSize(base, layout.fontScale);
}

/** Pick readable text on surface: prefer palette colors, then black/light paper fallback */
function readableOn(
  surface: string,
  preferred: readonly string[],
): string {
  return pickOnColor(surface, [...preferred, '#f7f4ee', '#141210'], 4.5);
}

function layoutInkEditorial(plan: MonitorCoverPlan, title: CoverTitleLayout, decor: Decor): string {
  const { palette: p } = plan;
  const titleFill = readableOn(p.bg, [p.fg, p.accent]);
  const metaFill = readableOn(p.bg, [p.muted, p.fg, p.accent]);
  return svgShell(`
  <rect width="100%" height="100%" fill="${p.bg}"/>
  <rect x="0" y="0" width="14" height="100%" fill="${p.accent}"/>
  <path d="M660 0 L680 0 L520 800 L500 800 Z" fill="${p.accent}" opacity="0.12"/>
  ${watermarkLayer(decor.watermark, titleFill, { opacity: 0.12 })}
  ${brandLabel(72, 96, metaFill)}
  ${titleBlock(title.lines, { x: 72, y: 490, fill: titleFill, size: sz(84, title), font: FONT_SERIF })}
  ${
    decor.entities.length
      ? entityBar(decor.entities, metaFill, { x: 72, y: 744 })
      : `<text x="72" y="744" fill="${metaFill}" font-family="${FONT_MONO}" font-size="26" letter-spacing="2" opacity="0.85">LIVE BRIEF</text>`
  }
`);
}

function layoutSplitField(plan: MonitorCoverPlan, title: CoverTitleLayout, decor: Decor): string {
  const { palette: p } = plan;
  const brandFill = readableOn(p.bg, [p.muted, p.fg]);
  const titleFill = readableOn(p.accent, [p.panel, p.bg, p.fg]);
  const metaFill = readableOn(p.accent, [p.panel, p.bg, p.fg]);
  return svgShell(`
  <rect width="42%" height="100%" fill="${p.bg}"/>
  <rect x="42%" width="58%" height="100%" fill="${p.accent}"/>
  ${watermarkLayer(decor.watermark, brandFill, { opacity: 0.12, x: 36, y: 420, size: 88 })}
  ${brandLabel(48, 88, brandFill)}
  <text x="48" y="700" fill="${brandFill}" font-family="${FONT_STACK}" font-size="96" font-weight="800" opacity="0.22">CA</text>
  ${titleBlock(title.lines, { x: 560, y: 280, fill: titleFill, size: sz(80, title), weight: 800 })}
  ${entityBar(decor.entities, metaFill, { x: 560, y: 744, opacity: 0.9 })}
`);
}

function layoutHorizonBand(plan: MonitorCoverPlan, title: CoverTitleLayout, decor: Decor): string {
  const { palette: p } = plan;
  const brandFill = readableOn(p.bg, [p.muted, p.fg]);
  const titleFill = readableOn(p.accent, [p.bg, p.fg, p.panel]);
  const metaFill = readableOn(p.accent, [p.bg, p.fg, p.panel]);
  return svgShell(`
  <rect width="100%" height="100%" fill="${p.bg}"/>
  <circle cx="1080" cy="40" r="180" fill="none" stroke="${p.muted}" stroke-width="2" opacity="0.35"/>
  <circle cx="1120" cy="100" r="90" fill="none" stroke="${p.muted}" stroke-width="2" opacity="0.5"/>
  ${watermarkLayer(decor.watermark, brandFill, { opacity: 0.12, y: 300 })}
  <rect y="460" width="100%" height="340" fill="${p.accent}"/>
  ${brandLabel(72, 96, brandFill)}
  ${titleBlock(title.lines, { x: 72, y: 560, fill: titleFill, size: sz(84, title), weight: 800 })}
  ${entityBar(decor.entities, metaFill, { x: 72, y: 744, opacity: 0.9 })}
`);
}

function layoutPaperRule(plan: MonitorCoverPlan, title: CoverTitleLayout, decor: Decor): string {
  const { palette: p } = plan;
  const titleFill = readableOn(p.bg, [p.fg, p.accent]);
  const metaFill = readableOn(p.bg, [p.muted, p.fg]);
  return svgShell(`
  <rect width="100%" height="100%" fill="${p.bg}"/>
  <rect x="48" y="48" width="1104" height="704" fill="none" stroke="${p.fg}" stroke-width="1.5" opacity="0.2"/>
  ${watermarkLayer(decor.watermark, titleFill, { opacity: 0.1, x: 80, y: 430, size: 96 })}
  ${brandLabel(600, 160, metaFill, 'middle')}
  <line x1="140" y1="320" x2="1060" y2="320" stroke="${p.fg}" stroke-width="1.5" opacity="0.25"/>
  ${titleBlock(title.lines, { x: 600, y: 400, fill: titleFill, size: sz(84, title), anchor: 'middle', font: FONT_SERIF })}
  ${
    decor.entities.length
      ? entityBar(decor.entities, metaFill, { x: 600, y: 700, anchor: 'middle', opacity: 0.9 })
      : `<text x="600" y="700" fill="${metaFill}" font-family="${FONT_MONO}" font-size="26" letter-spacing="2" text-anchor="middle" opacity="0.85">OPEN SOURCES · CONTINUOUS</text>`
  }
`);
}

function layoutDiagonalCut(plan: MonitorCoverPlan, title: CoverTitleLayout, decor: Decor): string {
  const { palette: p } = plan;
  const titleFill = readableOn(p.bg, [p.fg, p.accent]);
  const metaFill = readableOn(p.bg, [p.muted, p.fg]);
  return svgShell(`
  <rect width="100%" height="100%" fill="${p.bg}"/>
  <polygon points="816,0 1200,0 1200,800 576,800" fill="${p.accent}"/>
  ${watermarkLayer(decor.watermark, titleFill, { opacity: 0.12 })}
  ${brandLabel(72, 96, metaFill)}
  ${titleBlock(title.lines, { x: 72, y: 490, fill: titleFill, size: sz(84, title), weight: 800 })}
  ${entityBar(decor.entities, metaFill, { x: 72, y: 744 })}
`);
}

function layoutBoldBlock(plan: MonitorCoverPlan, title: CoverTitleLayout, decor: Decor): string {
  const { palette: p } = plan;
  const isLight = ['paper_brief', 'sand_ink'].includes(p.id);
  const page = isLight ? p.bg : '#efefea';
  const block = isLight ? '#111111' : p.bg;
  const brandFill = readableOn(block, [isLight ? '#c8c8be' : p.muted, '#f7f4ee', '#141210']);
  const spineFill = inkOn(block);
  const titleFill = readableOn(page, ['#111111', p.fg]);
  return svgShell(`
  <rect width="100%" height="100%" fill="${page}"/>
  <rect width="420" height="100%" fill="${block}"/>
  ${watermarkLayer(decor.watermark, '#111111', { opacity: 0.08, x: 460, y: 520, size: 88 })}
  ${brandLabel(48, 96, brandFill)}
  <text x="48" y="700" fill="${spineFill}" font-family="${FONT_MONO}" font-size="20" letter-spacing="4" opacity="0.7" transform="rotate(-90 48 700)">CLUEARK</text>
  ${titleBlock(title.lines, { x: 480, y: 280, fill: titleFill, size: sz(86, title), weight: 900 })}
  ${entityBar(decor.entities, titleFill, { x: 480, y: 744, opacity: 0.85 })}
`);
}

function layoutNightRibbon(plan: MonitorCoverPlan, title: CoverTitleLayout, decor: Decor): string {
  const { palette: p } = plan;
  // Title on color band: text must contrast accent, not band-matching fg (paper_brief pitfall)
  const brandFill = readableOn(p.bg, [p.muted, p.fg]);
  const titleFill = readableOn(p.accent, [p.bg, p.panel, '#f7f4ee', '#141210']);
  const metaFill = readableOn(p.bg, [p.muted, p.fg]);
  return svgShell(`
  <rect width="100%" height="100%" fill="${p.bg}"/>
  ${watermarkLayer(decor.watermark, brandFill, { opacity: 0.12, y: 260 })}
  <g transform="rotate(-6 600 400)">
    <rect x="-80" y="300" width="1360" height="200" fill="${p.accent}"/>
  </g>
  ${brandLabel(72, 96, brandFill)}
  ${titleBlock(title.lines, { x: 72, y: 385, fill: titleFill, size: sz(84, title), weight: 800 })}
  ${entityBar(decor.entities, metaFill, { x: 72, y: 744 })}
`);
}

function layoutBrandEmber(plan: MonitorCoverPlan, title: CoverTitleLayout, decor: Decor): string {
  const { palette: p } = plan;
  const titleFill = readableOn(p.bg, [p.fg, p.accent]);
  const metaFill = readableOn(p.bg, [p.muted, p.fg]);
  return svgShell(`
  <rect width="100%" height="100%" fill="${p.bg}"/>
  <circle cx="980" cy="720" r="320" fill="${p.accent}" opacity="0.35"/>
  ${watermarkLayer(decor.watermark, titleFill, { opacity: 0.12 })}
  ${brandLabel(72, 96, metaFill)}
  <g transform="translate(1100 72)">
    <circle cx="0" cy="20" r="20" fill="${p.panel}"/>
    <path d="M-14 26c4 6 10 9 14 9s10-3 14-9" stroke="${p.fg}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M-11 22h22" stroke="${p.fg}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M0 6v16" stroke="${p.fg}" stroke-width="2" stroke-linecap="round"/>
    <path d="M0 6l8 7.5H-8L0 6z" fill="${p.fg}"/>
  </g>
  ${titleBlock(title.lines, { x: 72, y: 490, fill: titleFill, size: sz(86, title), font: FONT_SERIF })}
  ${entityBar(decor.entities, metaFill, { x: 72, y: 744 })}
`);
}

export function buildMonitorCoverSvg(
  title: string,
  plan: MonitorCoverPlan,
  entities: unknown = [],
): string {
  const laid = layoutCoverTitle(title);
  const list = normalizeCoverEntities(entities, 3);
  const decor: Decor = {
    entities: list,
    watermark: coverWatermarkText(list),
  };
  switch (plan.layoutId) {
    case 'ink_editorial':
      return layoutInkEditorial(plan, laid, decor);
    case 'split_field':
      return layoutSplitField(plan, laid, decor);
    case 'horizon_band':
      return layoutHorizonBand(plan, laid, decor);
    case 'paper_rule':
      return layoutPaperRule(plan, laid, decor);
    case 'diagonal_cut':
      return layoutDiagonalCut(plan, laid, decor);
    case 'bold_block':
      return layoutBoldBlock(plan, laid, decor);
    case 'night_ribbon':
      return layoutNightRibbon(plan, laid, decor);
    case 'brand_ember':
      return layoutBrandEmber(plan, laid, decor);
    default: {
      const _exhaustive: never = plan.layoutId;
      return _exhaustive;
    }
  }
}
