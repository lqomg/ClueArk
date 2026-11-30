import {
  assessTranslationCompleteness,
  isTranslationComplete,
} from './translation-completeness.util';

describe('translation-completeness.util', () => {
  const ironGateSrc = {
    title: "Trump: Gulf states back continued Iran blockade and new 'Operation Iron Gate'",
    summary:
      "Trump posted on his official account that in a conversation with Qatar PM Sheikh Mohammed bin Abdulrahman bin Jassim Al Thani, Qatar, Saudi Arabia, UAE, Bahrain, and Kuwait agreed to maintain the current naval blockade of Iran and a new land-and-sea operation he named 'Operation Iron Gate.' He stated all parties hold that Iran cannot have a nuclear weapon, that the US is 'locked and loaded' should developments change, and that he is seeing 'positive momentum toward an end to this Conflict.'",
  };

  it('rejects Iron Gate style soft-tail truncation', () => {
    const r = assessTranslationCompleteness(
      ironGateSrc,
      {
        title: '特朗普：海湾国家支持继续封锁伊朗及新',
        summary:
          '特朗普在其官方账号上发文称，在与卡塔尔首相谢赫·穆罕默德·本·阿卜杜勒拉赫曼·本·贾西姆·阿尔萨尼的对话中，卡塔尔、沙特阿拉伯、阿联酋、巴林和科威特同意维持目前对伊朗的海上封锁，并同意一项他命名为',
      },
      'zh-CN',
    );
    expect(r.ok).toBe(false);
    if (r.ok === false) {
      expect(r.reasons).toEqual(
        expect.arrayContaining(['title_soft_tail', 'summary_soft_tail']),
      );
    }
  });

  it('rejects mid-content extreme short summary (Warsh / Nvidia)', () => {
    expect(
      isTranslationComplete(
        {
          title: 'FT: markets strengthen bets on an October hold after Warsh comments',
          summary:
            'Markets strengthened bets that the Federal Reserve will hold rates in October after Warsh comments about the economy since the September hike and related policy outlook remarks across several appearances.',
        },
        {
          title: 'FT：沃什言论后市场加大对10月按兵不动的押注',
          summary: '沃什表示，自9月加息以来经济',
        },
        'zh-CN',
      ),
    ).toBe(false);

    expect(
      isTranslationComplete(
        {
          title: 'Nvidia requires Southeast Asian cloud partners to join GPU tracking program',
          summary:
            'Nvidia is requiring Southeast Asian cloud partners that apply for advanced GPUs to join a tracking program covering inventory controls, customer reporting, and compliance audits across the region.',
        },
        {
          title: '英伟达要求东南亚云合作伙伴加入GPU追踪计划',
          summary: '英伟达要求申请',
        },
        'zh-CN',
      ),
    ).toBe(false);
  });

  it('rejects ultra-short title fragment', () => {
    const r = assessTranslationCompleteness(
      {
        title: 'Dark oil tankers spike in Gulf, raising spill and collision risks',
        summary:
          'More ships are switching off tracking devices while crossing the Strait of Hormuz to avoid attacks, raising catastrophic spill and collision risks.',
      },
      {
        title: '海湾',
        summary:
          '更多船舶关闭定位设备穿越霍尔木兹海峡以规避袭击，使灾难性溢油和碰撞风险上升。',
      },
      'zh-CN',
    );
    expect(r.ok).toBe(false);
    if (r.ok === false) expect(r.reasons).toContain('title_too_short');
  });

  it('rejects soft-tail summary cut at connective', () => {
    const r = assessTranslationCompleteness(
      {
        title: 'Anthropic files S-1 as valuation window opens',
        summary:
          'Anthropic filed an S-1 registration statement highlighting revenue growth, widening losses, enterprise adoption, and unusual governance, with emphasis on cross-selling to large customers.',
      },
      {
        title: '估值窗口开启之际，Anthropic撤回显示693亿美元募资目标的IPO文件',
        summary:
          'Anthropic向SEC提交了拟IPO的S-1注册声明，披露了飙升的营收、不断扩大的亏损、庞大的企业客户采用量以及不寻常的公司治理结构。这份超过300页的文件重点提到了向大型客户进行交叉销售，以及',
      },
      'zh-CN',
    );
    expect(r.ok).toBe(false);
    if (r.ok === false) {
      expect(r.reasons).toEqual(expect.arrayContaining(['summary_soft_tail']));
    }
  });

  it('does not false-positive complete but naturally shorter Chinese', () => {
    expect(
      isTranslationComplete(
        {
          title: 'Model misalignment disclosure framework',
          summary:
            'OpenAI shared a framework for tracking, investigating, and disclosing model misalignment incidents, with six cases reported so far under the new process.',
        },
        {
          title: '模型失准披露框架',
          summary:
            'OpenAI 分享了一个用于追踪、调查和披露模型失准事件的框架，目前已报告六起案例。',
        },
        'zh-CN',
      ),
    ).toBe(true);

    expect(
      isTranslationComplete(
        {
          title: 'Maersk and Hapag-Lloyd accelerate return to Suez despite Red Sea risks',
          summary:
            'Despite ongoing Houthi threats near Bab el-Mandeb, Maersk and Hapag-Lloyd expanded their return to the Suez Canal, shifting more Gemini alliance loops from the Cape route.',
        },
        {
          title: '马士基和赫伯罗特加速重返苏伊士，红海风险仍在',
          summary:
            '尽管胡塞武装在曼德海峡附近的威胁持续，马士基和赫伯罗特扩大了重返苏伊士运河的规模，将更多Gemini合作航线从好望角航线转移至苏伊士。',
        },
        'zh-CN',
      ),
    ).toBe(true);

    expect(
      isTranslationComplete(
        {
          title: 'GPT-5.6 Sol and Luna default model update',
          summary:
            'OpenAI set GPT-5.6 Sol as the default for Plus and Pro with a reasoning slider, and GPT-5.6 Luna for Free and Go with unlimited text chat.',
        },
        {
          title: 'GPT-5.6 Sol 与 Luna 默认模型更新',
          summary:
            'OpenAI 将 GPT-5.6 Sol 设为 Plus 和 Pro 的默认模型，并配备推理力度滑块；将 GPT-5.6 Luna 设为 Free 和 Go 的默认模型，支持无限文本对话和"思考"按钮。',
        },
        'zh-CN',
      ),
    ).toBe(true);
  });
});
