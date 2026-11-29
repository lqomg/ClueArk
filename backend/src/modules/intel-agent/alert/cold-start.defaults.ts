import { FEED_ITEM_HISTORY_HOURS } from '../../feed-items/item-age.util';

/** 冷启动工程常量（不进 system_settings / 运营表单） */
export const COLD_START = {
  /** 证据时间窗（小时），与条目入库硬切共用 FEED_ITEM_HISTORY_HOURS（90 天） */
  historyHours: FEED_ITEM_HISTORY_HOURS,
  /**
   * 召回宇宙硬顶（语义 + 关键词 + primary + 近窗 合并去重后、簇折前）。
   * 不再等于「只评这么多」——评估预算见 sync/asyncEvaluateCap。
   */
  universeCap: 400,
  /**
   * 全窗关键词/实体硬命中召回上限（最老/最新各一半，见 splitDualEndRecallCap）。
   */
  keywordRecallCap: 150,
  /** 近窗强制通道：最近多少小时内的关键词硬命中 */
  recentWindowHours: 720,
  /** 近窗强制通道条数上限（截断宇宙时优先保留） */
  recentRecallCap: 100,
  /** Qdrant score_threshold = max(0, minCosine - gap) */
  evidenceScoreGap: 0.05,
  /** 等 reindex / 向量就绪轮询间隔（秒） */
  pollIntervalSec: 5,
  /** 等 reindex 最长秒数 */
  pollMaxSec: 180,
  /** 证据池向量就绪最少条数 */
  minVectorReady: 20,
  /** 等待向量就绪最长秒数 */
  vectorWaitMaxSec: 90,
  /** primary 近况保底条数（并入宇宙，不单独占评估配额以外的特殊通道） */
  primarySeedCap: 12,
  /**
   * 同步骨架：簇折后按时间升序，先评这么多簇代表（阻塞 create ready）。
   * 即「最早的一批基线进展」评估预算 M′。
   */
  syncEvaluateCap: 30,
  /** 异步补全：同步之后最多再评这么多事件代表 */
  asyncEvaluateCap: 170,
  /** 每个 baseline_backfill job 处理条数，剩余续跑 */
  asyncBatchSize: 20,
  /**
   * 跨簇近重：两条代表 |ΔpublishedAt| ≤ 该窗（小时）才可合并为同一事件。
   * 通用时间邻近，不绑定主题。
   */
  nearDupWindowHours: 72,
  /**
   * 离线 consolidate 跨簇近重：条目向量余弦下限。
   * 热路径挂卡不再使用该阈值（不再 0.78 force）。
   */
  nearDupMinCosine: 0.78,
  /** 离线 consolidate：标题近重 Jaccard 下限（去掉监控实体与停用词后） */
  titleNearDupMinJaccard: 0.45,
  /** 标题近重至少共享几个实词 */
  titleNearDupMinSharedTokens: 2,
  /**
   * 热路径同主张强制挂旧卡（跨簇）：标题近重口径，
   * 命中则跳过 attach LLM 空字符串新开。
   * 须与条目 publishedAt / 卡 timelineAt 落在 sameClaimWindowHours 内，
   * 避免 FOMC 跨场次模板标题误挂。
   */
  sameClaimMinTitleJaccard: 0.45,
  sameClaimMinSharedTokens: 3,
  sameClaimMinCoverage: 0.5,
  /** 热路径同主张强制挂：时间邻近窗（小时），与 softMergeWindowHours 对齐 */
  sameClaimWindowHours: 72,
  /** 离线 consolidate：时间邻近窗（小时） */
  softMergeWindowHours: 72,
  /**
   * 离线灰区召回余弦下限。热路径挂卡不再用余弦排序或截断候选。
   */
  softMergeRecallMinCosine: 0.65,
  /** 热路径编辑目录：按 timelineAt 新→旧硬顶 */
  developmentCatalogCap: 120,
  /** 热路径精读：目录中最近若干张全文（另加同簇卡） */
  developmentFocusRecent: 20,
  /** 目录一行摘要从 summary 截断的字数 */
  developmentCatalogBlurbMax: 80,
  /** attach 写作：卡上旧证据简报硬顶（不含本条新稿） */
  cardEvidenceBriefCap: 12,
  /** 简报 title 截断 */
  cardEvidenceTitleMax: 400,
  /** 简报 quote 从条目 summary 截断 */
  cardEvidenceQuoteMax: 1000,
  /** 进展卡实质更新节拍硬顶（最新 N 条） */
  developmentUpdateCap: 20,
  /** 冷启动结束后整窗 consolidate 最多扫描进展数 */
  consolidateCap: 120,
  /** 运营离线保洁扫描上限（覆盖本监控已有裂卡） */
  consolidateAdminCap: 300,
  /** 灰区离线挂卡最多评估的未合对 */
  consolidateGrayZonePairCap: 40,
} as const;
