import { AuthorDevelopmentService } from './author-development.service';
import type { MonitorJudgeSettings } from '../../monitors/monitor-judge.types';
import { RetryableLlmGateError } from './retryable-llm-gate.error';
import { LlmRateLimitError } from '../../llm/llm-router.service';

describe('AuthorDevelopmentService', () => {
  const baseGate: MonitorJudgeSettings = {
    quoteMaxLength: 4000,
    criteriaPrompt: '',
  };

  function buildService(opts: {
    ready?: boolean;
    data?: Record<string, unknown>;
    error?: unknown;
    completeJson?: jest.Mock;
  }) {
    const llm = {
      isTaskReady: jest.fn().mockResolvedValue(opts.ready !== false),
      completeJsonForTask: opts.error
        ? jest.fn().mockRejectedValue(opts.error)
        : opts.completeJson
          ? opts.completeJson
          : jest.fn().mockResolvedValue({
              data: opts.data ?? {},
              callLogId: 'call-1',
              latencyMs: 10,
            }),
    };
    const loggerService = {
      createLogger: () => ({
        log: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
      }),
    };
    const svc = new AuthorDevelopmentService(llm as never, loggerService as never);
    return { svc, llm };
  }

  const input = {
    monitorId: '507f1f77bcf86cd799439012',
    userId: '507f1f77bcf86cd799439013',
    feedItemId: '507f1f77bcf86cd799439011',
    monitorTitle: 'AI大模型发布',
    topicPrompt: '旗舰模型发布',
    topicScope: {
      focus: ['开源大模型发布', '闭源大模型发布'],
      exclude: [],
      notes: '',
    },
    sourceRole: 'primary_subject_feed',
    title: 'We released GPT-5.6 Sol',
    summary: 'Plus users get the update',
    quote: 'Plus and Pro users can access GPT-5.6 Sol',
    judge: baseGate,
    promptDefault: '仅模型正式发布可 wake',
    admissionReasons: ['primary_authored' as const],
    semanticScore: 0.9,
    monitorType: 'company_product',
    candidates: [],
  };

  it('returns wake with authored title/summary', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: 'OpenAI 向付费用户推送 GPT-5.6 Sol',
        summary: 'GPT-5.6 Sol 正式对 Plus/Pro 开放。',
        mergeMode: 'upsert_text',
        reason: 'flagship model update',
      },
    });
    const out = await svc.author(input);
    expect(out.failed).toBe(false);
    expect(out.action).toBe('wake');
    expect(out.title).toContain('GPT-5.6');
    expect(out.summary).toBeTruthy();
    expect(llm.completeJsonForTask).toHaveBeenCalledWith(
      'authorDevelopment',
      expect.stringContaining('唯一的研判准则'),
      expect.any(String),
      expect.objectContaining({ monitorId: input.monitorId }),
    );
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    expect(userJson).toContain('仅模型正式发布可 wake');
    expect(userJson).not.toContain('"keywords"');
    expect(userJson).not.toContain('"entities"');
    expect(userJson).toContain('"mode":"create"');
    expect(userJson).not.toContain('"catalog"');
    expect(userJson).not.toContain('"candidates"');
    const authorSystem = String(llm.completeJsonForTask.mock.calls[0][1]);
    expect(authorSystem).toContain('不要 wake 一张“其实是旧卡”的新卡');
    expect(authorSystem).toContain('摘挂或空挂都不等于已确认新事态');
    expect(authorSystem).not.toContain('上游已判定这是新事态');
    expect(authorSystem).toContain('locale=en');
    expect(authorSystem).toContain('hard cap 140 characters');
    expect(authorSystem).not.toContain('否则可用简洁中文');
    expect(userJson).toContain('"locale":"en"');
  });

  it('forces owner locale in system prompt and user payload', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: 'OpenAI pushed GPT-5.6 Sol to paid users',
        summary: 'GPT-5.6 Sol is now available to Plus/Pro.',
        mergeMode: 'upsert_text',
        reason: 'flagship model update',
      },
    });
    await svc.author({ ...input, locale: 'zh-CN' });
    const authorSystem = String(llm.completeJsonForTask.mock.calls[0][1]);
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    expect(authorSystem).toContain('locale=zh-CN');
    expect(authorSystem).toContain('必须使用简体中文');
    expect(authorSystem).toContain('硬上限 80 字');
    expect(authorSystem).not.toContain('否则可用简洁中文');
    expect(userJson).toContain('"locale":"zh-CN"');
    expect(userJson).toContain('"outputLanguage":"简体中文"');
  });

  it('omits catalog and focus in create mode even when callers pass them', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'drop',
        importance: 'medium',
        title: '过短',
        summary: '无可核验独立事实',
        mergeMode: 'upsert_text',
        reason: 'too thin',
      },
    });
    await svc.author({
      ...input,
      quote: 'Yep. Yep.',
      catalog: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'SpaceX 确认 Origin 飞船',
          timelineAt: '2026-08-01T00:00:00.000Z',
          blurb: '马斯克确认 Origin',
        },
      ],
      focus: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'SpaceX 确认 Origin 飞船',
          summary: '马斯克确认 Origin 飞船将于明年首飞。',
        },
      ],
    });
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    const payload = JSON.parse(userJson) as Record<string, unknown>;
    expect(payload.attachDecision).toEqual(
      expect.objectContaining({ mode: 'create' }),
    );
    expect(payload.catalog).toBeUndefined();
    expect(payload.focus).toBeUndefined();
    expect(payload.candidates).toBeUndefined();
    expect(payload.cardEvidence).toBeUndefined();
    expect(userJson).not.toContain('Origin');
  });

  it('uses criteriaPrompt over promptDefault in user payload', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: '特朗普签署行政令限制出生公民权',
        summary: '行政令试图收紧出生公民权适用。',
        mergeMode: 'upsert_text',
        reason: 'official action',
      },
    });
    await svc.author({
      ...input,
      monitorType: 'person_official',
      judge: { ...baseGate, criteriaPrompt: '人物表态即可' },
      promptDefault: 'fallback default',
    });
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    expect(userJson).toContain('人物表态即可');
    expect(userJson).not.toContain('fallback default');
  });

  it('prefers custom criteriaPrompt over promptDefault', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'drop',
        importance: 'medium',
        title: '非进展',
        summary: '仅背景讨论',
        mergeMode: 'upsert_text',
        reason: 'chatter',
      },
    });
    await svc.author({
      ...input,
      judge: { ...baseGate, criteriaPrompt: '自定义：只看官方账号' },
      promptDefault: '默认提示不应出现',
    });
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    expect(userJson).toContain('自定义：只看官方账号');
    expect(userJson).not.toContain('默认提示不应出现');
  });

  it('treats unknown LLM action as drop', async () => {
    const unknown = await buildService({
      data: {
        action: 'maybe',
        importance: 'medium',
        title: '相关讨论',
        summary: '无新状态',
        mergeMode: 'upsert_text',
        reason: 'related chatter',
      },
    }).svc.author(input);
    expect(unknown.action).toBe('drop');
    expect(unknown.failed).toBe(false);

    const drop = await buildService({
      data: {
        action: 'drop',
        importance: 'medium',
        title: '噪音',
        summary: '出圈',
        mergeMode: 'upsert_text',
        reason: 'noise',
      },
    }).svc.author(input);
    expect(drop.action).toBe('drop');
  });

  it('system prompt forbids projecting feed item titles onto developments', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: 'OpenAI 发布 GPT-5.6 Sol',
        summary: '正式对 Plus/Pro 开放。',
        mergeMode: 'upsert_text',
        reason: 'release',
      },
    });
    await svc.author(input);
    const system = String(llm.completeJsonForTask.mock.calls[0][1]);
    expect(system).toMatch(/禁止把条目标题\/摘要投影或复制/);
    expect(system).toMatch(/整张卡成稿/);
    expect(system).toMatch(/禁止改挂另一张卡/);
    expect(system).toMatch(/cardEvidence/);
    expect(system).not.toMatch(/payload\./);
    expect(system).not.toMatch(/attachDevelopmentId/);
  });

  it('demotes wake without title/summary to drop', async () => {
    const { svc } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: '',
        summary: '',
        mergeMode: 'upsert_text',
        reason: 'oops',
      },
    });
    const out = await svc.author(input);
    expect(out.failed).toBe(true);
    expect(out.action).toBe('drop');
    expect(out.reason).toBe('wake_missing_title_or_summary');
  });

  it('coerces wake whose text is a drop rationale into drop', async () => {
    const { svc } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: '条目仅为指向董事会声明的短链，无独立可核验事实，drop',
        summary: '判为 drop。',
        mergeMode: 'upsert_text',
        reason: '不足以支撑一张新卡',
      },
    });
    const out = await svc.author(input);
    expect(out.failed).toBe(false);
    expect(out.action).toBe('drop');
    expect(out.reason).toMatch(/wake_text_looks_like_drop_rationale/);
  });

  it('fails closed to drop when task not ready', async () => {
    const { svc } = buildService({ ready: false });
    const out = await svc.author(input);
    expect(out.failed).toBe(true);
    expect(out.action).toBe('drop');
    expect(out.reason).toBe('llm_task_not_ready');
  });

  it('rethrows retryable LLM failures', async () => {
    const { svc } = buildService({
      error: new LlmRateLimitError('rate limited'),
    });
    await expect(svc.author(input)).rejects.toBeInstanceOf(RetryableLlmGateError);
  });

  it('echoes decided attach and does not let author choose an id', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: 'xAI 发布 Grok 4.6',
        summary: 'Grok 4.6 已对用户开放。',
        mergeMode: 'evidence_only',
        reason: 'same launch',
      },
    });
    const out = await svc.author({
      ...input,
      decidedAttachDevelopmentId: '507f1f77bcf86cd799439099',
      candidates: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'xAI launches Grok-4.6',
          summary: 'Grok 4.6 is now out',
        },
      ],
    });
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    expect(userJson).toContain('507f1f77bcf86cd799439099');
    expect(userJson).toContain('"mode":"attach"');
    expect(out.attachDevelopmentId).toBe('507f1f77bcf86cd799439099');
    expect(out.mergeMode).toBe('evidence_only');
  });

  it('sends catalog+focus and existing attached full text to author', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: 'xAI 发布 Grok 4.6，并已对 Plus 开放',
        summary: 'Grok 4.6 已对用户开放。',
        mergeMode: 'upsert_text',
        reason: 'same launch plus access',
      },
    });
    await svc.author({
      ...input,
      decidedAttachDevelopmentId: '507f1f77bcf86cd799439099',
      existingAttached: {
        title: 'xAI launches Grok-4.6',
        summary: 'Grok 4.6 is now out',
      },
      catalog: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'xAI launches Grok-4.6',
          timelineAt: '2026-08-01T00:00:00.000Z',
          blurb: 'Grok 4.6 is now out',
        },
      ],
      focus: [],
    });
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    expect(userJson).toContain('"mode":"attach"');
    expect(userJson).toContain('Grok 4.6 is now out');
    expect(userJson).toContain('"catalog"');
    expect(userJson).not.toContain('"candidates"');
  });

  it('sends cardEvidence on attach and omits it on create', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: 'xAI 发布 Grok 4.6，并已对 Plus 开放',
        summary: 'Grok 4.6 已对用户开放。',
        mergeMode: 'upsert_text',
        reason: 'same launch plus access',
      },
    });
    const cardEvidence = [
      {
        publishedAt: '2026-08-01T00:00:00.000Z',
        sourceDisplayName: 'xAI',
        title: 'Grok 4.6 launched',
        quote: 'Grok 4.6 is now generally available',
      },
    ];
    await svc.author({
      ...input,
      decidedAttachDevelopmentId: '507f1f77bcf86cd799439099',
      existingAttached: {
        title: 'xAI launches Grok-4.6',
        summary: 'Grok 4.6 is now out',
      },
      cardEvidence,
      catalog: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'xAI launches Grok-4.6',
          timelineAt: '2026-08-01T00:00:00.000Z',
          blurb: 'Grok 4.6 is now out',
        },
      ],
    });
    const attachPayload = JSON.parse(String(llm.completeJsonForTask.mock.calls[0][2])) as {
      cardEvidence?: unknown;
    };
    expect(attachPayload.cardEvidence).toEqual(cardEvidence);

    await svc.author({
      ...input,
      cardEvidence,
    });
    const createPayload = JSON.parse(String(llm.completeJsonForTask.mock.calls[1][2])) as {
      cardEvidence?: unknown;
      attachDecision?: { mode?: string };
    };
    expect(createPayload.attachDecision?.mode).toBe('create');
    expect(createPayload.cardEvidence).toBeUndefined();
  });

  it('chooseAttach accepts a catalog id beyond the old Top-10 limit', async () => {
    const attachId = '507f1f77bcf86cd7994390aa';
    const { svc, llm } = buildService({
      data: { attachDevelopmentId: attachId, reason: 'same fact' },
    });
    const catalog = Array.from({ length: 12 }, (_, i) => ({
      id: i === 11 ? attachId : `507f1f77bcf86cd7994390${String(i).padStart(2, '0')}`,
      title: `card ${i}`,
      timelineAt: `2026-08-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`,
      blurb: `blurb ${i}`,
    }));
    const out = await svc.chooseAttach({
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      monitorTitle: input.monitorTitle,
      topicPrompt: input.topicPrompt,
      title: input.title,
      summary: input.summary,
      quote: input.quote,
      judge: baseGate,
      promptDefault: '仅模型正式发布可 wake',
      catalog,
      focus: catalog.slice(0, 2).map((c) => ({ id: c.id, title: c.title, summary: c.blurb })),
    });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.attachDevelopmentId).toBe(attachId);
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    expect(userJson).toContain(attachId);
    expect(JSON.parse(userJson).attachChoices).toHaveLength(13);
  });

  it('chooseAttach accepts a candidate id', async () => {
    const { svc, llm } = buildService({
      data: {
        attachDevelopmentId: '507f1f77bcf86cd799439099',
        reason: 'same launch continuation',
      },
    });
    const out = await svc.chooseAttach({
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      monitorTitle: input.monitorTitle,
      topicPrompt: input.topicPrompt,
      topicScope: input.topicScope,
      title: input.title,
      summary: input.summary,
      quote: input.quote,
      judge: baseGate,
      promptDefault: '仅模型正式发布可 wake',
      candidates: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'xAI launches Grok-4.6',
          summary: 'Grok 4.6 is now out',
        },
      ],
    });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.attachDevelopmentId).toBe('507f1f77bcf86cd799439099');
    expect(llm.completeJsonForTask).toHaveBeenCalledWith(
      'attachDevelopment',
      expect.stringContaining('只判断当前条目应按研判准则挂到目录中哪张进展'),
      expect.any(String),
      expect.objectContaining({ monitorId: input.monitorId }),
    );
    const system = String(llm.completeJsonForTask.mock.calls[0][1]);
    expect(system).not.toMatch(/\bwake\b|\bdrop\b/i);
    expect(system).not.toMatch(/title\/summary/);
    expect(system).not.toMatch(/payload\./);
    expect(system).not.toMatch(/唯一合法输出/);
    expect(system).toMatch(/attachChoices 是输入白名单/);
    expect(system).toMatch(/研判准则/);
    const userJson = String(llm.completeJsonForTask.mock.calls[0][2]);
    expect(userJson).not.toContain('"keywords"');
    expect(userJson).not.toContain('"entities"');
    expect(userJson).toContain('"criteria"');
    expect(userJson).toContain('仅模型正式发布可 wake');
    expect(userJson).toContain('attachChoices');
  });

  it('chooseAttach retries then fail-closes on attach id outside candidates', async () => {
    const { svc, llm } = buildService({
      data: {
        attachDevelopmentId: 'not-a-candidate',
        reason: 'new product',
      },
    });
    const out = await svc.chooseAttach({
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      monitorTitle: input.monitorTitle,
      topicPrompt: input.topicPrompt,
      title: input.title,
      summary: input.summary,
      quote: input.quote,
      judge: baseGate,
      promptDefault: '仅模型正式发布可 wake',
      candidates: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'xAI launches Grok-4.6',
          summary: 'Grok 4.6 is now out',
        },
      ],
    });
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.reason).toBe('invalid_id');
    expect(llm.completeJsonForTask).toHaveBeenCalledTimes(2);
    const retryJson = String(llm.completeJsonForTask.mock.calls[1][2]);
    expect(retryJson).toContain('previousError');
  });

  it('chooseAttach retries continuation-without-attach then accepts a valid id', async () => {
    const { svc, llm } = buildService({
      completeJson: jest
        .fn()
        .mockResolvedValueOnce({
          data: { attachDevelopmentId: '', reason: 'follow-up on the same event' },
          callLogId: 'call-1',
          latencyMs: 10,
        })
        .mockResolvedValueOnce({
          data: {
            attachDevelopmentId: '507f1f77bcf86cd799439099',
            reason: 'same fact, attach to existing card',
          },
          callLogId: 'call-2',
          latencyMs: 12,
        }),
    });
    const out = await svc.chooseAttach({
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      monitorTitle: input.monitorTitle,
      topicPrompt: input.topicPrompt,
      title: input.title,
      summary: input.summary,
      quote: input.quote,
      judge: baseGate,
      promptDefault: '仅模型正式发布可 wake',
      candidates: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'xAI launches Grok-4.6',
          summary: 'Grok 4.6 is now out',
        },
      ],
    });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.attachDevelopmentId).toBe('507f1f77bcf86cd799439099');
    expect(llm.completeJsonForTask).toHaveBeenCalledTimes(2);
  });

  it('chooseAttach fail-closes when task is not ready', async () => {
    const { svc } = buildService({ ready: false });
    const out = await svc.chooseAttach({
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      monitorTitle: input.monitorTitle,
      topicPrompt: input.topicPrompt,
      title: input.title,
      summary: input.summary,
      quote: input.quote,
      judge: baseGate,
      promptDefault: '仅模型正式发布可 wake',
      candidates: [
        { id: '507f1f77bcf86cd799439099', title: 't', summary: 's' },
      ],
    });
    expect(out).toEqual({
      ok: false,
      reason: 'llm_task_not_ready',
      callLogId: '',
      latencyMs: null,
    });
  });

  it('chooseAttach rethrows retryable LLM failures', async () => {
    const { svc } = buildService({
      error: new LlmRateLimitError('rate limited'),
    });
    await expect(
      svc.chooseAttach({
        monitorId: input.monitorId,
        userId: input.userId,
        feedItemId: input.feedItemId,
        monitorTitle: input.monitorTitle,
        topicPrompt: input.topicPrompt,
        title: input.title,
        summary: input.summary,
        quote: input.quote,
        judge: baseGate,
        promptDefault: '仅模型正式发布可 wake',
        candidates: [
          { id: '507f1f77bcf86cd799439099', title: 't', summary: 's' },
        ],
      }),
    ).rejects.toBeInstanceOf(RetryableLlmGateError);
  });

  describe('judgeDelta', () => {
    const deltaInput = {
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      judge: baseGate,
      promptDefault: '仅模型正式发布可 wake',
      existing: {
        title: 'xAI launches Grok-4.6',
        summary: 'Grok 4.6 is now out',
      },
      cardEvidence: [
        {
          publishedAt: '2026-08-01T00:00:00.000Z',
          sourceDisplayName: 'xAI',
          title: 'Grok 4.6 launched',
          quote: 'Grok 4.6 is now generally available',
        },
      ],
      title: input.title,
      summary: input.summary,
      quote: input.quote,
    };

    it('sends criteria, existing, cardEvidence and item', async () => {
      const { svc, llm } = buildService({
        data: { mergeMode: 'evidence_only', reason: 'reprint' },
      });
      const out = await svc.judgeDelta(deltaInput);
      expect(out.mergeMode).toBe('evidence_only');
      expect(out.failed).toBe(false);
      expect(llm.completeJsonForTask).toHaveBeenCalledWith(
        'developmentDelta',
        expect.stringContaining('研判准则'),
        expect.any(String),
        expect.objectContaining({ monitorId: input.monitorId }),
      );
      const deltaSystem = String(llm.completeJsonForTask.mock.calls[0][1]);
      expect(deltaSystem).not.toMatch(/payload\./);
      expect(deltaSystem).toMatch(/hasNewVerifiableFact/);
      expect(deltaSystem).toMatch(/字段为 criteria、existing、cardEvidence（可选）、item/);
      expect(deltaSystem).not.toMatch(/由下游拆挂新建/);
      expect(deltaSystem).not.toMatch(/不得选 evidence_only/);
      expect(deltaSystem).toMatch(/准则要求并入已有卡时必须选这个/);
      const payload = JSON.parse(String(llm.completeJsonForTask.mock.calls[0][2])) as Record<
        string,
        unknown
      >;
      expect(payload).toEqual({
        criteria: '仅模型正式发布可 wake',
        existing: deltaInput.existing,
        cardEvidence: deltaInput.cardEvidence,
        item: {
          title: input.title,
          summary: input.summary,
          quote: input.quote,
        },
      });
      expect(payload).not.toHaveProperty('catalog');
      expect(payload).not.toHaveProperty('attachChoices');
    });

    it('returns drop and upsert_text', async () => {
      const drop = await buildService({
        data: { mergeMode: 'drop', reason: 'off card' },
      }).svc.judgeDelta(deltaInput);
      expect(drop.mergeMode).toBe('drop');

      const upsert = await buildService({
        data: { mergeMode: 'upsert_text', reason: 'new fact' },
      }).svc.judgeDelta(deltaInput);
      expect(upsert.mergeMode).toBe('upsert_text');
    });

    it('treats invalid mergeMode as upsert_text', async () => {
      const out = await buildService({
        data: { mergeMode: 'maybe', reason: 'confused' },
      }).svc.judgeDelta(deltaInput);
      expect(out.failed).toBe(false);
      expect(out.mergeMode).toBe('upsert_text');
    });

    it('keeps evidence_only when hasNewVerifiableFact is true (metric-only refresh)', async () => {
      const out = await buildService({
        data: {
          mergeMode: 'evidence_only',
          hasNewVerifiableFact: true,
          reason: 'same claim count tick only',
        },
      }).svc.judgeDelta(deltaInput);
      expect(out.failed).toBe(false);
      expect(out.mergeMode).toBe('evidence_only');
      expect(out.hasNewVerifiableFact).toBe(true);
      expect(out.reason).not.toContain('upgraded:hasNewVerifiableFact');
    });

    it('fails closed to drop when task not ready', async () => {
      const out = await buildService({ ready: false }).svc.judgeDelta(deltaInput);
      expect(out.failed).toBe(true);
      expect(out.mergeMode).toBe('drop');
      expect(out.reason).toBe('llm_task_not_ready');
    });

    it('rethrows retryable LLM failures', async () => {
      const { svc } = buildService({
        error: new LlmRateLimitError('rate limited'),
      });
      await expect(svc.judgeDelta(deltaInput)).rejects.toBeInstanceOf(RetryableLlmGateError);
    });
  });

  it('attach prompt requires phase jumps to create a new card', async () => {
    const attachId = '507f1f77bcf86cd799439099';
    const { svc, llm } = buildService({
      data: { attachDevelopmentId: '', reason: 'phase jump' },
    });
    await svc.chooseAttach({
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      monitorTitle: input.monitorTitle,
      topicPrompt: input.topicPrompt,
      topicScope: input.topicScope,
      title: input.title,
      summary: input.summary,
      quote: input.quote,
      judge: baseGate,
      promptDefault: input.promptDefault,
      catalog: [
        {
          id: attachId,
          title: '董事会拟表决罢免CEO',
          timelineAt: '2026-11-11T22:15:39.000Z',
          blurb: '准备开会表决',
        },
      ],
      focus: [{ id: attachId, title: '董事会拟表决罢免CEO', summary: '准备开会表决' }],
    });
    const system = String(llm.completeJsonForTask.mock.calls[0][1]);
    expect(system).toMatch(/阶段跃迁/);
    expect(system).toMatch(/默认不算独立单元/);
    expect(system).toMatch(/次级覆盖/);
    expect(system).toMatch(/更大叙事尚未终局/);
    expect(system).toMatch(/必须返回空字符串/);
    expect(system).not.toMatch(/市场反应/);
    expect(system).not.toMatch(/祝贺|邀功/);
    expect(system).not.toMatch(/同一进展单元上的后续确认、补细节、换渠道、转述、复述：填对应 catalog id/);
  });

  it('delta prompt forces detach on phase jump instead of same-card upsert', async () => {
    const { svc, llm } = buildService({
      data: {
        mergeMode: 'drop',
        hasNewVerifiableFact: true,
        reason: 'phase jump to enacted',
      },
    });
    await svc.judgeDelta({
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      existing: {
        title: '董事会拟表决罢免CEO',
        summary: '董事会准备开会表决。',
      },
      cardEvidence: [],
      title: '董事会已正式罢免CEO',
      summary: '即日生效',
      quote: '',
      judge: baseGate,
      promptDefault: input.promptDefault,
    });
    const system = String(llm.completeJsonForTask.mock.calls[0][1]);
    expect(system).toMatch(
      /阶段跃迁或另一件可独立成卡的可核验主张时必须选 drop 且 hasNewVerifiableFact=true/,
    );
    expect(system).toMatch(/禁止用 upsert_text 完成阶段跃迁/);
    expect(system).toMatch(/仅数量刷新/);
    expect(system).toMatch(/更大叙事尚未终局/);
    expect(system).toMatch(/禁止仅因信源、发言人或报道角度不同就选 drop/);
    expect(system).not.toMatch(/监管\/司法\/任免/);
    expect(system).not.toMatch(/市场反应|祝贺|邀功/);
  });

  it('forces upsert_text and forbids evidence_only after delta decided', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'high',
        title: 'xAI 发布 Grok 4.6，并已对 Plus 开放',
        summary: 'Grok 4.6 已对用户开放。',
        mergeMode: 'evidence_only',
        reason: 'same launch plus access',
      },
    });
    const out = await svc.author({
      ...input,
      decidedAttachDevelopmentId: '507f1f77bcf86cd799439099',
      existingAttached: {
        title: 'xAI launches Grok-4.6',
        summary: 'Grok 4.6 is now out',
      },
      deltaDecidedUpsertText: true,
    });
    expect(out.mergeMode).toBe('upsert_text');
    const system = String(llm.completeJsonForTask.mock.calls[0][1]);
    expect(system).toMatch(/禁止 evidence_only/);
    expect(system).not.toMatch(/同一进展单元的复述\/转帖：evidence_only/);
  });

  it('create after delta detach gets doNotRestate handoff and anti-rehash prompt', async () => {
    const { svc, llm } = buildService({
      data: {
        action: 'wake',
        importance: 'medium',
        title: '员工内网投票超97%希望CEO回归',
        summary: '总部出现鲜花蜡烛，内网投票显示绝大多数希望回归。',
        mergeMode: 'upsert_text',
        reason: 'employee reaction is a new fact',
      },
    });
    await svc.author({
      ...input,
      decidedAttachDevelopmentId: null,
      deltaDetachHandoff: {
        reason:
          '本条主体是员工反应（内网97%投票）；旧卡已是董事会正式宣布辞职，不可并入。',
        detachedFrom: {
          title: 'NVIDIA Board Announces Jensen Huang Resignation; CFO Kress Named Interim CEO',
          summary: 'Board formally announced resignation and interim CEO.',
        },
      },
      catalog: [
        {
          id: '507f1f77bcf86cd799439099',
          title: 'NVIDIA Board Announces Jensen Huang Resignation',
          timelineAt: '2026-11-13T02:41:04.000Z',
          blurb: 'Board announced resignation',
        },
      ],
    });
    const system = String(llm.completeJsonForTask.mock.calls[0][1]);
    expect(system).toMatch(/deltaDetach/);
    expect(system).toMatch(/禁止把 doNotRestate/);
    expect(system).toMatch(/优先采信条目标题与导语/);
    const payload = JSON.parse(String(llm.completeJsonForTask.mock.calls[0][2])) as {
      attachDecision?: { mode?: string };
      deltaDetach?: {
        mode?: string;
        reason?: string;
        doNotRestate?: { title?: string; summary?: string } | null;
      };
      catalog?: unknown;
    };
    expect(payload.attachDecision?.mode).toBe('create');
    expect(payload.catalog).toBeUndefined();
    expect(payload.deltaDetach?.mode).toBe('detach_then_create');
    expect(payload.deltaDetach?.reason).toMatch(/97%/);
    expect(payload.deltaDetach?.doNotRestate?.title).toMatch(/Resignation/);
  });

  it('delta prompt requires new-fact reason when detaching', async () => {
    const { svc, llm } = buildService({
      data: {
        mergeMode: 'drop',
        hasNewVerifiableFact: true,
        reason: 'employee poll is independent',
      },
    });
    await svc.judgeDelta({
      monitorId: input.monitorId,
      userId: input.userId,
      feedItemId: input.feedItemId,
      existing: {
        title: '董事会正式宣布CEO辞职',
        summary: '临时CEO已就位。',
      },
      cardEvidence: [],
      title: '员工内网投票超97%希望CEO回归',
      summary: '鲜花与蜡烛',
      quote: '',
      judge: baseGate,
      promptDefault: input.promptDefault,
    });
    const system = String(llm.completeJsonForTask.mock.calls[0][1]);
    expect(system).toMatch(/独立新事实是什么/);
    expect(system).toMatch(/交给成稿模型/);
  });
});
