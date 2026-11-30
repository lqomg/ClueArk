import {
  FALLBACK_APP_LOCALE,
  type SupportedLocale,
} from '../../common/utils/locale.utils';

type CopyMap = Record<SupportedLocale, string>;

function pick(locale: SupportedLocale | null | undefined, map: CopyMap): string {
  return map[locale ?? FALLBACK_APP_LOCALE] ?? map[FALLBACK_APP_LOCALE];
}

const UNTITLED: CopyMap = {
  en: 'Untitled',
  'zh-CN': '未命名',
  ja: '無題',
  ko: '제목 없음',
};

/** Deleted-monitor note in transcript; matches UI locale to reduce tone bleed. */
export function hengDeletedMonitorSystemNote(
  locale: SupportedLocale,
  opts: { title: string; monitorId: string },
): string {
  const title = (opts.title.trim() || pick(locale, UNTITLED)).slice(0, 80);
  const id = opts.monitorId;
  const body = pick(locale, {
    en: `The topic linked to this session ("${title}") was deleted by the user (monitorId=${id}). Tell the user it was deleted. Do not rewrite that topic or recreate it automatically. Only call upsert_monitor with recreate:true if the user explicitly asks to rebuild from the original intent.`,
    'zh-CN': `本会话关联专题「${title}」已被用户删除（monitorId=${id}）。向用户说明专题已删除；不要改写该专题；不要自动再建。仅当用户明确要求按原意图再建时，才调用 upsert_monitor 并传 recreate:true。`,
    ja: `このセッションに紐づくトピック「${title}」はユーザーにより削除済みです（monitorId=${id}）。削除済みであることを伝えてください。そのトピックを書き換えたり自動で作り直したりしないでください。ユーザーが元の意図で再建を明確に求めたときだけ、upsert_monitor を recreate:true で呼び出してください。`,
    ko: `이 세션에 연결된 토픽 「${title}」은 사용자가 삭제했습니다(monitorId=${id}). 삭제되었음을 안내하세요. 해당 토픽을 수정하거나 자동으로 다시 만들지 마세요. 사용자가 원래 의도로 재생성하라고 명확히 요청할 때만 upsert_monitor 를 recreate:true 로 호출하세요.`,
  });
  return `system: ${body}\n`;
}

/**
 * Inject into model transcript: linked, non-deleted monitor metadata for this session.
 * `block` is the field block from formatHengMonitorDetailBlock.
 * access: owned=writable; subscribed_official=read-only developments.
 */
export function hengLinkedMonitorSystemNote(
  locale: SupportedLocale,
  block: string,
  access: 'owned' | 'subscribed_official' = 'owned',
): string {
  const trimmed = block.trim();
  if (!trimmed) return '';
  const intro =
    access === 'subscribed_official'
      ? pick(locale, {
          en: 'This session is linked to a subscribed official topic (read-only). Use get_monitor_recent_developments to answer progress questions. Do NOT call upsert_monitor / bind_sources / organize_baseline / suggest_source on it. Do not invent fields not listed here.',
          'zh-CN': '本会话已关联用户关注的官方专题（只读）。问进展请用 get_monitor_recent_developments。禁止对该专题调用 upsert_monitor / bind_sources / organize_baseline / suggest_source。不要编造下列未列出的字段。',
          ja: 'このセッションは購読中の公式トピックに紐づいています（読み取り専用）。進展は get_monitor_recent_developments で答えてください。upsert_monitor / bind_sources / organize_baseline / suggest_source は呼ばないでください。未記載の項目を捏造しないでください。',
          ko: '이 세션은 구독 중인 공식 토픽에 연결되어 있습니다(읽기 전용). 진전은 get_monitor_recent_developments 로 답하세요. upsert_monitor / bind_sources / organize_baseline / suggest_source 를 호출하지 마세요. 아래에 없는 필드를 지어내지 마세요.',
        })
      : pick(locale, {
          en: 'This session is linked to the user-owned topic below. Prefer updating it (upsert_monitor / bind_sources / organize_baseline) over creating a duplicate. Do not invent fields not listed here; call get_monitor_detail if you need a refresh.',
          'zh-CN': '本会话已关联下列用户属主专题。优先在此专题上改写/补源（upsert_monitor / bind_sources / organize_baseline），不要另建重复专题。不要编造下列未列出的字段；需要刷新时再调 get_monitor_detail。',
          ja: 'このセッションは下記のユーザー所有トピックに紐づいています。重複作成せず、このトピックを更新（upsert_monitor / bind_sources / organize_baseline）してください。未記載の項目を捏造しないでください。再取得が必要なら get_monitor_detail を呼んでください。',
          ko: '이 세션은 아래 사용자 소유 토픽에 연결되어 있습니다. 중복 생성하지 말고 이 토픽을 수정/보강하세요(upsert_monitor / bind_sources / organize_baseline). 아래에 없는 필드를 지어내지 마세요. 새로고침이 필요하면 get_monitor_detail 을 호출하세요.',
        });
  return `system: ${intro}\n${trimmed}\n`;
}

const TOOL_ERROR_LABELS: Record<string, CopyMap> = {
  monitor_required: {
    en: 'No topic yet — cannot bind sources',
    'zh-CN': '还没有专题，无法绑源',
    ja: 'トピックがないためソースを紐づけできません',
    ko: '토픽이 없어 소스를 연결할 수 없습니다',
  },
  no_valid_source_ids: {
    en: 'No usable source ids',
    'zh-CN': '没有可用的信源编号',
    ja: '使えるソース ID がありません',
    ko: '사용 가능한 소스 ID가 없습니다',
  },
  monitor_not_found: {
    en: 'Topic missing or deleted',
    'zh-CN': '专题不存在或已删除',
    ja: 'トピックが存在しないか削除済みです',
    ko: '토픽이 없거나 삭제되었습니다',
  },
  sources_not_found: {
    en: 'Sources not in the available pool',
    'zh-CN': '信源不在可用池里',
    ja: 'ソースが利用可能なプールにありません',
    ko: '소스가 사용 가능한 풀에 없습니다',
  },
  too_many_sources: {
    en: 'Too many bound sources for one topic',
    'zh-CN': '单个专题绑定的信源过多',
    ja: '1つのトピックに紐づけたソースが多すぎます',
    ko: '하나의 토픽에 연결된 소스가 너무 많습니다',
  },
  primary_cannot_be_sitemap: {
    en: 'Sitemap cannot be a primary source',
    'zh-CN': 'sitemap 不能作为主源',
    ja: 'sitemap を主ソースにはできません',
    ko: 'sitemap은 주요 소스가 될 수 없습니다',
  },
  primary_cannot_be_weak_help: {
    en: 'Help/FAQ/support pages cannot be the only primary — pick a notice list, official feed, or account',
    'zh-CN': '帮助中心/FAQ/客服页不能作为唯一主源，请改绑公告列表、官方 feed 或账号',
    ja: 'ヘルプ/FAQ/サポートページだけを主ソースにはできません。お知らせ一覧・公式フィード・公式アカウントを選んでください',
    ko: '도움말/FAQ/고객센터만 주요 소스로 둘 수 없습니다. 공지 목록·공식 피드·계정으로 바꿔 주세요',
  },
  activate_failed: {
    en: 'Source activation failed',
    'zh-CN': '信源激活失败',
    ja: 'ソースの有効化に失敗しました',
    ko: '소스 활성화에 실패했습니다',
  },
  monitor_invalid_or_disabled_source: {
    en: 'Source invalid or disabled',
    'zh-CN': '信源无效或未启用',
    ja: 'ソースが無効か未有効です',
    ko: '소스가 유효하지 않거나 비활성입니다',
  },
  duplicate: {
    en: 'Source already in the library',
    'zh-CN': '信源已在库中',
    ja: 'ソースは既に登録済みです',
    ko: '소스가 이미 등록되어 있습니다',
  },
  invalid_url: {
    en: 'Invalid link',
    'zh-CN': '链接无效',
    ja: 'リンクが無効です',
    ko: '링크가 유효하지 않습니다',
  },
  source_recommend_unavailable: {
    en: 'Source recommendation unavailable',
    'zh-CN': '选源服务不可用',
    ja: 'ソース推薦サービスを利用できません',
    ko: '소스 추천 서비스를 사용할 수 없습니다',
  },
  source_recommend_embed_failed: {
    en: 'Failed to embed for source recommendation',
    'zh-CN': '选源向量生成失败',
    ja: 'ソース推薦用の埋め込み生成に失敗しました',
    ko: '소스 추천용 임베딩 생성에 실패했습니다',
  },
  monitor_fields_required: {
    en: 'Topic fields incomplete',
    'zh-CN': '专题字段不完整',
    ja: 'トピックの必須項目が不足しています',
    ko: '토픽 필수 항목이 부족합니다',
  },
};

export function hengToolErrorLabel(
  locale: SupportedLocale,
  code: string,
): string {
  const key = code.trim();
  if (!key) return '';
  const map = TOOL_ERROR_LABELS[key];
  return map ? pick(locale, map) : key.slice(0, 200);
}

export function hengActivitySummary(
  locale: SupportedLocale,
  kind:
    | 'recommend_failed'
    | 'recommend_none'
    | 'recommend_found'
    | 'baseline_failed'
    | 'baseline_done_fallback'
    | 'bind_failed'
    | 'bind_none'
    | 'bind_ok'
    | 'bind_ok_weak'
    | 'suggest_failed'
    | 'suggest_duplicate'
    | 'suggest_duplicate_kind'
    | 'suggest_items'
    | 'suggest_ok'
    | 'suggest_ok_kind'
    | 'upsert_failed'
    | 'upsert_titled'
    | 'upsert_ok'
    | 'results_count'
    | 'no_bound_sources'
    | 'list_monitors_none'
    | 'list_monitors_found'
    | 'get_monitor_failed'
    | 'get_monitor_ok'
    | 'get_monitor_attached'
    | 'developments_none'
    | 'developments_found'
    | 'developments_failed',
  params: { n?: number; title?: string; kind?: string; summary?: string } = {},
): string {
  const n = params.n ?? 0;
  const title = (params.title ?? '').slice(0, 40);
  const sourceKind = params.kind ?? '';
  switch (kind) {
    case 'list_monitors_none':
      return pick(locale, {
        en: 'No self-built topics yet',
        'zh-CN': '还没有自建专题',
        ja: '自作トピックはまだありません',
        ko: '직접 만든 주제가 아직 없습니다',
      });
    case 'list_monitors_found':
      return pick(locale, {
        en: `Found ${n} self-built topic${n === 1 ? '' : 's'}`,
        'zh-CN': `找到 ${n} 个自建专题`,
        ja: `自作トピック ${n} 件`,
        ko: `직접 만든 주제 ${n}개`,
      });
    case 'get_monitor_failed':
      return params.summary || pick(locale, {
        en: 'Could not load topic',
        'zh-CN': '未能读取专题',
        ja: 'トピックを読み取れませんでした',
        ko: '토픽을 불러오지 못했습니다',
      });
    case 'get_monitor_attached':
      return title
        ? pick(locale, {
            en: `Focused on “${title}”`,
            'zh-CN': `已对齐专题「${title}」`,
            ja: `トピック「${title}」に切り替えました`,
            ko: `토픽 「${title}」에 맞췄습니다`,
          })
        : pick(locale, {
            en: 'Focused on that topic',
            'zh-CN': '已对齐该专题',
            ja: 'そのトピックに切り替えました',
            ko: '해당 토픽에 맞췄습니다',
          });
    case 'get_monitor_ok':
      return title
        ? pick(locale, {
            en: `Loaded “${title}”`,
            'zh-CN': `已读取「${title}」`,
            ja: `「${title}」を読み取りました`,
            ko: `「${title}」을(를) 읽었습니다`,
          })
        : pick(locale, {
            en: 'Topic loaded',
            'zh-CN': '已读取专题',
            ja: 'トピックを読み取りました',
            ko: '토픽을 읽었습니다',
          });
    case 'developments_failed':
      return params.summary || pick(locale, {
        en: 'Could not load developments',
        'zh-CN': '未能读取进展',
        ja: '進展を読み取れませんでした',
        ko: '진전을 불러오지 못했습니다',
      });
    case 'developments_none':
      return title
        ? pick(locale, {
            en: `No recent developments for “${title}”`,
            'zh-CN': `「${title}」暂无近期进展`,
            ja: `「${title}」の直近進展はありません`,
            ko: `「${title}」의 최근 진전이 없습니다`,
          })
        : pick(locale, {
            en: 'No recent developments',
            'zh-CN': '暂无近期进展',
            ja: '直近の進展はありません',
            ko: '최근 진전이 없습니다',
          });
    case 'developments_found':
      return title
        ? pick(locale, {
            en: `Loaded ${n} development${n === 1 ? '' : 's'} for “${title}”`,
            'zh-CN': `已读取「${title}」 ${n} 条进展`,
            ja: `「${title}」の進展 ${n} 件を読み取りました`,
            ko: `「${title}」 진전 ${n}건을 읽었습니다`,
          })
        : pick(locale, {
            en: `Loaded ${n} development${n === 1 ? '' : 's'}`,
            'zh-CN': `已读取 ${n} 条进展`,
            ja: `進展 ${n} 件を読み取りました`,
            ko: `진전 ${n}건을 읽었습니다`,
          });
    case 'recommend_failed':
      return params.summary || pick(locale, {
        en: 'Source recommendation failed',
        'zh-CN': '选源失败',
        ja: 'ソース推薦に失敗しました',
        ko: '소스 추천에 실패했습니다',
      });
    case 'recommend_none':
      return pick(locale, {
        en: 'No candidate sources found',
        'zh-CN': '没有找到候选信源',
        ja: '候補ソースが見つかりませんでした',
        ko: '후보 소스를 찾지 못했습니다',
      });
    case 'recommend_found':
      return pick(locale, {
        en: `Found ${n} candidate source${n === 1 ? '' : 's'}`,
        'zh-CN': `找到 ${n} 个候选信源`,
        ja: `候補ソース ${n} 件`,
        ko: `후보 소스 ${n}개`,
      });
    case 'baseline_failed':
      return params.summary || pick(locale, {
        en: 'Failed to organize recent items',
        'zh-CN': '整理近约 90 天条目失败',
        ja: '直近約 90 日の整理に失敗しました',
        ko: '최근 약 90일 항목 정리에 실패했습니다',
      });
    case 'baseline_done_fallback':
      return pick(locale, {
        en: 'Recent items organized',
        'zh-CN': '近约 90 天条目已整理',
        ja: '直近約 90 日のアイテムを整理しました',
        ko: '최근 약 90일 항목을 정리했습니다',
      });
    case 'bind_failed':
      return params.summary || pick(locale, {
        en: 'Failed to bind sources',
        'zh-CN': '绑源失败',
        ja: 'ソースの紐づけに失敗しました',
        ko: '소스 연결에 실패했습니다',
      });
    case 'bind_none':
      return pick(locale, {
        en: 'No usable sources bound',
        'zh-CN': '没有绑定到可用信源',
        ja: '使えるソースを紐づけできませんでした',
        ko: '사용 가능한 소스를 연결하지 못했습니다',
      });
    case 'bind_ok':
      return pick(locale, {
        en: `Bound ${n} source${n === 1 ? '' : 's'}`,
        'zh-CN': `已绑定 ${n} 个信源`,
        ja: `${n} 件のソースを紐づけしました`,
        ko: `소스 ${n}개 연결함`,
      });
    case 'bind_ok_weak':
      return pick(locale, {
        en: `Bound ${n} source${n === 1 ? '' : 's'} — coverage still weak (no strong primary)`,
        'zh-CN': `已绑定 ${n} 个信源，覆盖仍偏弱（缺合格一手）`,
        ja: `${n} 件のソースを紐づけしましたが、カバーはまだ弱いです（有効な一手不足）`,
        ko: `소스 ${n}개 연결함 — 커버리지가 여전히 약함(유효한 1차 소스 부족)`,
      });
    case 'suggest_failed':
      return params.summary || pick(locale, {
        en: 'External source lookup failed',
        'zh-CN': '外寻信源失败',
        ja: '外部ソース探索に失敗しました',
        ko: '외부 소스 탐색에 실패했습니다',
      });
    case 'suggest_duplicate':
      return pick(locale, {
        en: 'Existing source ready to bind',
        'zh-CN': '已有信源可绑定',
        ja: '既存ソースを紐づけできます',
        ko: '기존 소스를 연결할 수 있습니다',
      });
    case 'suggest_duplicate_kind':
      return pick(locale, {
        en: `Existing ${sourceKind} source ready to bind`,
        'zh-CN': `已有${sourceKind}信源可绑定`,
        ja: `既存の${sourceKind}ソースを紐づけできます`,
        ko: `기존 ${sourceKind} 소스를 연결할 수 있습니다`,
      });
    case 'suggest_items':
      return pick(locale, {
        en: `Accepted source; ingested ${n} item${n === 1 ? '' : 's'}`,
        'zh-CN': `已验收信源并入库 ${n} 条`,
        ja: `ソースを受け入れ ${n} 件を取り込みました`,
        ko: `소스 검수 완료, ${n}건 입고`,
      });
    case 'suggest_ok':
      return pick(locale, {
        en: 'Source accepted',
        'zh-CN': '已验收信源',
        ja: 'ソースを受け入れました',
        ko: '소스 검수 완료',
      });
    case 'suggest_ok_kind':
      return pick(locale, {
        en: `Accepted ${sourceKind} source`,
        'zh-CN': `已验收${sourceKind}信源`,
        ja: `${sourceKind}ソースを受け入れました`,
        ko: `${sourceKind} 소스 검수 완료`,
      });
    case 'upsert_failed':
      return params.summary || pick(locale, {
        en: 'Failed to create topic',
        'zh-CN': '创建专题失败',
        ja: 'トピック作成に失敗しました',
        ko: '토픽 생성에 실패했습니다',
      });
    case 'upsert_titled':
      return pick(locale, {
        en: `Topic “${title}”`,
        'zh-CN': `专题「${title}」`,
        ja: `トピック「${title}」`,
        ko: `토픽 「${title}」`,
      });
    case 'upsert_ok':
      return pick(locale, {
        en: 'Topic created',
        'zh-CN': '专题已创建',
        ja: 'トピックを作成しました',
        ko: '토픽을 만들었습니다',
      });
    case 'results_count':
      return pick(locale, {
        en: `${n} result${n === 1 ? '' : 's'}`,
        'zh-CN': `${n} 条结果`,
        ja: `${n} 件の結果`,
        ko: `결과 ${n}건`,
      });
    case 'no_bound_sources':
      return pick(locale, {
        en: 'No sources bound yet',
        'zh-CN': '还没有绑定信源',
        ja: 'まだソースが紐づけされていません',
        ko: '아직 연결된 소스가 없습니다',
      });
    default:
      return '';
  }
}

export type HengBaselineProgressEvent =
  | { type: 'search' }
  | { type: 'admitted'; count: number; sample?: string }
  | { type: 'group' }
  | { type: 'grouped'; count: number; sample?: string }
  | { type: 'empty' }
  | { type: 'no_groups'; count: number };

export function hengBaselineProgressLine(
  locale: SupportedLocale,
  event: HengBaselineProgressEvent,
): string {
  switch (event.type) {
    case 'search':
      return pick(locale, {
        en: 'Searching bound sources from about the last 90 days',
        'zh-CN': '正在近约 90 天的已绑定信源里查找相关材料',
        ja: '直近約 90 日の紐づけソースから関連材料を探しています',
        ko: '최근 약 90일 연결 소스에서 관련 재료를 찾는 중',
      });
    case 'admitted':
      return event.sample
        ? pick(locale, {
            en: `Found ${event.count} item${event.count === 1 ? '' : 's'}, e.g. ${event.sample}`,
            'zh-CN': `找到 ${event.count} 条，例如 ${event.sample}`,
            ja: `${event.count} 件見つかりました（例：${event.sample}）`,
            ko: `${event.count}건 발견, 예: ${event.sample}`,
          })
        : pick(locale, {
            en: `Found ${event.count} related item${event.count === 1 ? '' : 's'}`,
            'zh-CN': `找到 ${event.count} 条相关材料`,
            ja: `関連材料 ${event.count} 件`,
            ko: `관련 재료 ${event.count}건`,
          });
    case 'group':
      return pick(locale, {
        en: 'Grouping the same story into developments',
        'zh-CN': '正在把同一件事收成进展',
        ja: '同じ出来事を進展にまとめています',
        ko: '같은 사건을 진전으로 묶는 중',
      });
    case 'grouped':
      return event.sample
        ? pick(locale, {
            en: `Formed ${event.count} development${event.count === 1 ? '' : 's'}: ${event.sample}`,
            'zh-CN': `收成 ${event.count} 条进展：${event.sample}`,
            ja: `進展 ${event.count} 件：${event.sample}`,
            ko: `진전 ${event.count}건: ${event.sample}`,
          })
        : pick(locale, {
            en: `Formed ${event.count} development${event.count === 1 ? '' : 's'}`,
            'zh-CN': `收成 ${event.count} 条进展`,
            ja: `進展 ${event.count} 件`,
            ko: `진전 ${event.count}건`,
          });
    case 'empty':
      return pick(locale, {
        en: 'No matching library items in about the last 90 days',
        'zh-CN': '近约 90 天没有对得上的库内条目',
        ja: '直近約 90 日で一致する庫内アイテムがありません',
        ko: '최근 약 90일 맞는 라이브러리 항목이 없습니다',
      });
    case 'no_groups':
      return pick(locale, {
        en: `Had ${event.count} related item${event.count === 1 ? '' : 's'}, but formed no developments`,
        'zh-CN': `有 ${event.count} 条相关材料，没有收成进展`,
        ja: `関連材料 ${event.count} 件ありましたが進展にはなりませんでした`,
        ko: `관련 재료 ${event.count}건이 있었으나 진전으로 묶지 못함`,
      });
    default:
      return '';
  }
}

export function hengCreationBaselineSummary(
  locale: SupportedLocale,
  baselineStatus: string,
  developments: number,
): string {
  if (baselineStatus === 'failed') {
    return pick(locale, {
      en: 'Could not finish organizing about the last 90 days',
      'zh-CN': '近约 90 天材料没有整理完',
      ja: '直近約 90 日の材料を整理しきれませんでした',
      ko: '최근 약 90일 재료 정리를 끝내지 못했습니다',
    });
  }
  if (baselineStatus === 'catching_up') {
    if (developments > 0) {
      return pick(locale, {
        en: `Wrote ${developments} development${developments === 1 ? '' : 's'}; newly added social sources are syncing initial posts`,
        'zh-CN': `已先写成 ${developments} 条进展；新接入的社交信源正在首次同步动态`,
        ja: `まず進展 ${developments} 件を記録しました。追加した SNS 情報源の初回同期を進めています`,
        ko: `우선 진전 ${developments}건을 기록했으며, 새로 연결한 소셜 소스를 초기 동기화 중입니다`,
      });
    }
    return pick(locale, {
      en: 'Newly added social sources are syncing initial posts; developments will appear shortly',
      'zh-CN': '新接入的社交信源正在首次同步近期动态，稍后自动补齐进展',
      ja: '追加した SNS 情報源の初回同期を進めており、まもなく進展を反映します',
      ko: '새로 연결한 소셜 소스의 최근 게시물을 초기 동기화 중이며 곧 진전이 반영됩니다',
    });
  }
  if (baselineStatus === 'empty') {
    return pick(locale, {
      en: 'No matching material in about the last 90 days',
      'zh-CN': '近约 90 天没有对得上的材料',
      ja: '直近約 90 日で一致する材料がありません',
      ko: '최근 약 90일 맞는 재료가 없습니다',
    });
  }
  if (developments > 0) {
    return pick(locale, {
      en: `Wrote ${developments} development${developments === 1 ? '' : 's'}`,
      'zh-CN': `已写成 ${developments} 条进展`,
      ja: `進展 ${developments} 件を書きました`,
      ko: `진전 ${developments}건 작성`,
    });
  }
  if (baselineStatus === 'limited') {
    return pick(locale, {
      en: 'Had related material, but formed no developments',
      'zh-CN': '有相关材料，没有收成进展',
      ja: '関連材料はありましたが進展にはなりませんでした',
      ko: '관련 재료는 있었으나 진전으로 묶지 못함',
    });
  }
  if (baselineStatus === 'ready') {
    return pick(locale, {
      en: 'Developments from about the last 90 days are written',
      'zh-CN': '近约 90 天的进展已写入',
      ja: '直近約 90 日の進展を書き込みました',
      ko: '최근 약 90일 진전을 기록했습니다',
    });
  }
  return pick(locale, {
    en: 'Material from about the last 90 days is organized',
    'zh-CN': '近约 90 天材料已整理',
    ja: '直近約 90 日の材料を整理しました',
    ko: '최근 약 90일 재료를 정리했습니다',
  });
}

export function hengSampleTitleJoin(locale: SupportedLocale, titles: string[]): string {
  const sep = locale === 'zh-CN' || locale === 'ja' ? '；' : '; ';
  return titles.filter(Boolean).slice(0, 3).join(sep);
}
