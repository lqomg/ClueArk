/**
 * 构建后 SEO 预渲染：把公开首页正文写入 dist/index.html 与 dist/zh-CN/index.html。
 * 不跑浏览器；文案与 i18n 键对齐（此处内联，避免构建镜像再引 tsx）。
 * 改首页主文案时请同步本文件 KEYS。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../dist');
const site = 'https://clueark.com';

const PAGES = [
  {
    locale: 'en',
    htmlLang: 'en',
    ogLocale: 'en_US',
    outFile: 'index.html',
    canonical: `${site}/`,
    copy: {
      seoTitle: 'ClueArk — A clean timeline for what you follow',
      seoDescription:
        'Write down a topic. ClueArk gathers updates around the clock, cuts repetitive noise, and notifies you by push or email when there is real progress—with links back to original sources.',
      eyebrow: 'ClueArk · Living topic briefs',
      title: 'A clean timeline for the things you care about.',
      subtitle:
        'Write down your topic. We gather updates around the clock, cut through repetitive noise, and notify you instantly via push or email the moment there is real progress.',
      examplesEyebrow: 'Examples',
      examplesTitle: 'Start with something like this.',
      examples: [
        {
          category: 'Person',
          title: 'What Trump says himself',
          desc: 'Only his own public remarks and official positions—no second-hand quotes or commentary.',
        },
        {
          category: 'Technology',
          title: 'New AI model releases',
          desc: 'Ping me when a major model ships; skip benchmark chatter and hype.',
        },
        {
          category: 'Company',
          title: "NVIDIA's hard news",
          desc: 'Tell me about new products, earnings, and executive statements—skip stock moves and generic takes.',
        },
        {
          category: 'Policy',
          title: 'Where the EU AI Act stands',
          desc: 'Track official texts, implementing rules, and enforcement—less second-hand commentary.',
        },
      ],
      manifestoEyebrow: 'Why ClueArk',
      manifestoTitle: 'Stop searching for the same thing every day.',
      manifestoBody:
        'The hard part is not finding more news—it is seeing whether anything actually changed. ClueArk watches sources around the clock and keeps real developments and original links on one clean timeline.',
      howEyebrow: 'How it works',
      howTitle: 'Three simple steps',
      howBody: 'No complex rules or feed lists to maintain by hand.',
      steps: [
        {
          title: 'Write down what you want to follow',
          body: 'A person, company, policy, or event—or subscribe to a ready-made official topic.',
        },
        {
          title: '24/7 monitoring, minus the noise',
          body: 'Relevant media and social accounts are tracked continuously; reposts and filler are filtered out.',
        },
        {
          title: 'Instant push & email when things move',
          body: 'Get notified right away via push or email, with direct links back to the original source.',
        },
      ],
    },
  },
  {
    locale: 'zh-CN',
    htmlLang: 'zh-CN',
    ogLocale: 'zh_CN',
    outFile: path.join('zh-CN', 'index.html'),
    canonical: `${site}/zh-CN`,
    copy: {
      seoTitle: '观枢 ClueArk — 为你关注的事，留一条干净的时间线',
      seoDescription:
        '写下话题，全天候汇集各方动态、略去重复噪音报道。一旦有实质进展，立即通过推送或邮件通知你；每条进展可回到原始出处。',
      eyebrow: '观枢 ClueArk · 活的专题简报',
      title: '为你关注的事，留一条干净的时间线。',
      subtitle:
        '写下话题，全天候汇集各方动态、略去重复噪音报道。一旦有实质进展，立即通过推送或邮件通知你。',
      examplesEyebrow: '可以这样盯',
      examplesTitle: '先从这类话题开始。',
      examples: [
        {
          category: '人物',
          title: '特朗普本人怎么说',
          desc: '只跟他本人的公开发言和正式表态，不追转述与评论。',
        },
        {
          category: '技术',
          title: 'AI 最新模型发布',
          desc: '重大模型一发布就通知我，测评八卦和概念炒作可以略过。',
        },
        {
          category: '公司',
          title: '英伟达的硬进展',
          desc: '新产品、财报、管理层公开表态来了告诉我，股价波动和泛评就不用跟了。',
        },
        {
          category: '政策',
          title: '欧盟 AI 法案落到哪了',
          desc: '跟正式文本、实施细则和执法进展，少看二手解读。',
        },
      ],
      manifestoEyebrow: '为什么用观枢',
      manifestoTitle: '同一件事，不必每天搜一遍。',
      manifestoBody:
        '日常难的不是缺消息，而是从海量重复报道里看清事情到底有没有新变化。观枢替你全天候守着各方信源，把真正的进展和原始出处整理在同一条时间线里。',
      howEyebrow: '怎么用',
      howTitle: '三步就够',
      howBody: '不用手写规则，也不用自己维护订阅列表。',
      steps: [
        {
          title: '写下你想跟进的话题',
          body: '人物、公司、政策或事件都可以，也能直接订阅现成的官方专题。',
        },
        {
          title: '全天候汇集动态、略去噪音',
          body: '自动盯住相关媒体与社交账号，筛掉转载与水文，只把实质变化记入时间线。',
        },
        {
          title: '有进展立刻收到推送或邮件',
          body: 'App 推送与邮件即刻送达，点开即可查看进展脉络与原始出处。',
        },
      ],
    },
  },
];

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSeoBody(copy) {
  const examples = copy.examples
    .map(
      (item) => `
        <li>
          <p>${escapeHtml(item.category)}</p>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.desc)}</p>
        </li>`,
    )
    .join('');
  const steps = copy.steps
    .map(
      (item, index) => `
        <li>
          <strong>${index + 1}. ${escapeHtml(item.title)}</strong>
          <p>${escapeHtml(item.body)}</p>
        </li>`,
    )
    .join('');

  // 对用户视觉隐藏，避免 SPA 启动前闪无样式正文；源码仍保留给爬虫解析
  return `
<main id="seo-static" aria-hidden="true">
  <header>
    <p>${escapeHtml(copy.eyebrow)}</p>
    <h1>${escapeHtml(copy.title)}</h1>
    <p>${escapeHtml(copy.subtitle)}</p>
  </header>
  <section>
    <p>${escapeHtml(copy.examplesEyebrow)}</p>
    <h2>${escapeHtml(copy.examplesTitle)}</h2>
    <ul>${examples}</ul>
  </section>
  <section>
    <p>${escapeHtml(copy.manifestoEyebrow)}</p>
    <h2>${escapeHtml(copy.manifestoTitle)}</h2>
    <p>${escapeHtml(copy.manifestoBody)}</p>
  </section>
  <section>
    <p>${escapeHtml(copy.howEyebrow)}</p>
    <h2>${escapeHtml(copy.howTitle)}</h2>
    <p>${escapeHtml(copy.howBody)}</p>
    <ol>${steps}</ol>
  </section>
</main>`.trim();
}

const SEO_HIDE_STYLE = `<style id="seo-static-hide">#seo-static{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}</style>`;

function ensureSeoHideStyle(html) {
  if (/id=["']seo-static-hide["']/.test(html)) return html;
  return html.replace(/<\/head>/i, `    ${SEO_HIDE_STYLE}\n  </head>`);
}

function setAttr(html, tag, attr, value) {
  const re = new RegExp(`(<${tag}\\b[^>]*\\b${attr}=)(["'])(.*?)\\2`, 'i');
  if (re.test(html)) {
    return html.replace(re, `$1$2${value}$2`);
  }
  if (tag === 'html') {
    return html.replace(/<html\b([^>]*)>/i, `<html$1 ${attr}="${value}">`);
  }
  return html;
}

function upsertMeta(html, attr, key, content) {
  const re = new RegExp(`<meta\\s+[^>]*${attr}=["']${key}["'][^>]*>`, 'i');
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`;
  if (re.test(html)) {
    return html.replace(re, tag);
  }
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function upsertLink(html, rel, href, hreflang) {
  const escapedRel = rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = hreflang
    ? new RegExp(
        `<link\\s+[^>]*rel=["']${escapedRel}["'][^>]*hreflang=["']${hreflang}["'][^>]*>|<link\\s+[^>]*hreflang=["']${hreflang}["'][^>]*rel=["']${escapedRel}["'][^>]*>`,
        'i',
      )
    : new RegExp(`<link\\s+[^>]*rel=["']${escapedRel}["'](?![^>]*hreflang)[^>]*>`, 'i');
  const tag = hreflang
    ? `<link rel="${rel}" hreflang="${hreflang}" href="${href}" />`
    : `<link rel="${rel}" href="${href}" />`;
  if (re.test(html)) {
    return html.replace(re, tag);
  }
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

function injectRoot(html, body) {
  const re = /<div id="root">[\s\S]*?<\/div>/i;
  const next = `<div id="root">${body}</div>`;
  if (re.test(html)) {
    return html.replace(re, next);
  }
  return html.replace(/<body([^>]*)>/i, `<body$1>\n    ${next}`);
}

function patchPage(template, page) {
  let html = template;
  html = setAttr(html, 'html', 'lang', page.htmlLang);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.copy.seoTitle)}</title>`);
  html = upsertMeta(html, 'name', 'description', page.copy.seoDescription);
  html = upsertMeta(html, 'property', 'og:title', page.copy.seoTitle);
  html = upsertMeta(html, 'property', 'og:description', page.copy.seoDescription);
  html = upsertMeta(html, 'property', 'og:url', page.canonical);
  html = upsertMeta(html, 'property', 'og:locale', page.ogLocale);
  html = upsertMeta(html, 'name', 'twitter:title', page.copy.seoTitle);
  html = upsertMeta(html, 'name', 'twitter:description', page.copy.seoDescription);
  html = upsertLink(html, 'canonical', page.canonical);
  html = upsertLink(html, 'alternate', `${site}/`, 'en');
  html = upsertLink(html, 'alternate', `${site}/zh-CN`, 'zh-CN');
  html = upsertLink(html, 'alternate', `${site}/`, 'x-default');
  html = ensureSeoHideStyle(html);
  html = injectRoot(html, buildSeoBody(page.copy));
  return html;
}

function main() {
  const templatePath = path.join(distDir, 'index.html');
  if (!fs.existsSync(templatePath)) {
    console.error(`[prerender-seo] missing ${templatePath}; run vite build first`);
    process.exit(1);
  }
  const template = fs.readFileSync(templatePath, 'utf8');

  for (const page of PAGES) {
    const outPath = path.join(distDir, page.outFile);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const html = patchPage(template, page);
    fs.writeFileSync(outPath, html, 'utf8');
    console.log(`[prerender-seo] wrote ${path.relative(distDir, outPath)}`);
  }
}

main();
