import {
  ArrowUp,
  Building2,
  Cpu,
  Landmark,
  Loader2,
  Tag,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { TFunction } from 'i18next';
import { HengChatTranscript } from './HengChatTranscript';
import { useHengConversation } from './useHengConversation';

/** Examples: person / tech / company / policy; click fills input */
type ExampleKey = 2 | 3 | 4 | 5;

const EXAMPLES: ReadonlyArray<{
  category: `home.hengExample${ExampleKey}Category`;
  title: `home.hengExample${ExampleKey}Title`;
  desc: `home.hengExample${ExampleKey}Desc`;
  prompt: `home.hengExample${ExampleKey}Prompt`;
  icon: LucideIcon;
}> = [
  {
    category: 'home.hengExample5Category',
    title: 'home.hengExample5Title',
    desc: 'home.hengExample5Desc',
    prompt: 'home.hengExample5Prompt',
    icon: UserRound,
  },
  {
    category: 'home.hengExample4Category',
    title: 'home.hengExample4Title',
    desc: 'home.hengExample4Desc',
    prompt: 'home.hengExample4Prompt',
    icon: Cpu,
  },
  {
    category: 'home.hengExample2Category',
    title: 'home.hengExample2Title',
    desc: 'home.hengExample2Desc',
    prompt: 'home.hengExample2Prompt',
    icon: Building2,
  },
  {
    category: 'home.hengExample3Category',
    title: 'home.hengExample3Title',
    desc: 'home.hengExample3Desc',
    prompt: 'home.hengExample3Prompt',
    icon: Landmark,
  },
];

const LINKED_TOPIC_SUGGESTS = [
  'home.hengLinkedSuggestProgress',
  'home.hengLinkedSuggestImportant',
  'home.hengLinkedSuggestSources',
] as const;

function LinkedTopicChip({
  topicId,
  title,
  t,
}: {
  topicId: string;
  title: string;
  t: TFunction;
}) {
  const label = t('home.hengLinkedTopicAbout', { title: title || t('nav.hengChats') });
  return (
    <Link
      to={`/app/topics/${encodeURIComponent(topicId)}`}
      className="inline-flex min-w-0 max-w-[min(100%,18rem)] items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-[12px] font-medium text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-900"
      aria-label={label}
      title={label}
    >
      <Tag className="size-3 shrink-0 text-neutral-400" aria-hidden />
      <span className="truncate">{label}</span>
    </Link>
  );
}

/** Full-page Heng chat. No session: centered compose; with session: transcript + bottom reply. */
export function HengPageConversation({ inputId }: { inputId: string }) {
  const {
    t,
    session,
    live,
    draft,
    setDraft,
    busy,
    restoring,
    topicPreview,
    bottomRef,
    submit,
    applySuggest,
    onComposerKeyDown,
    onSubmit,
    errorMessage,
  } = useHengConversation();

  const linkedActive = Boolean(topicPreview && !topicPreview.deleted);
  const emptyLinked =
    Boolean(session) && session!.messages.length === 0 && !live && linkedActive;
  const composerPlaceholder = linkedActive
    ? t('home.hengLinkedInputPlaceholder')
    : session
      ? t('home.agentReplyPlaceholder')
      : t('home.focusPlaceholder');

  if (!session && !restoring) {
    return (
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="min-h-0 flex-1 overflow-y-auto bg-white"
      >
        <div className="mx-auto w-full max-w-[52rem] px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
          <div className="flex items-center justify-center gap-2.5">
            <img src="/clueark-icon.svg" alt="" className="size-7 rounded-[7px]" />
            <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em] text-neutral-950">
              {t('home.hengComposerTitle')}
            </h1>
          </div>

          <div className="mt-8 rounded-[28px] border border-neutral-200 bg-white">
            <label htmlFor={inputId} className="sr-only">
              {t('home.focusSubjectLabel')}
            </label>
            <textarea
              id={inputId}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onComposerKeyDown}
              placeholder={t('home.focusPlaceholder')}
              rows={2}
              autoFocus
              className="min-h-[4.75rem] w-full resize-none bg-transparent px-5 pt-3.5 text-[15px] leading-6 text-neutral-950 outline-none placeholder:text-neutral-400"
            />
            <div className="flex justify-end px-3 pb-3">
              <button
                type="submit"
                disabled={!draft.trim() || busy}
                className="btn-primary inline-flex size-9 items-center justify-center rounded-full disabled:cursor-not-allowed"
                aria-label={busy ? t('common.sending') : t('home.agentSend')}
              >
                {busy ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <ArrowUp className="size-4" aria-hidden />
                )}
              </button>
            </div>
          </div>

          {errorMessage ? (
            <p className="mt-3 text-[13px] leading-5 text-[#B85C4B]" role="alert">
              {errorMessage}
            </p>
          ) : null}

          <div className="mt-10">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-0.5">
              <p className="text-[13px] font-semibold text-neutral-950">{t('home.hengExamples')}</p>
              <p className="text-[12px] leading-5 text-neutral-400">{t('home.hengExamplesHint')}</p>
            </div>
            <ul className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100">
              {EXAMPLES.map((example) => {
                const Icon = example.icon;
                return (
                  <li key={example.title}>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(t(example.prompt));
                        document.getElementById(inputId)?.focus();
                      }}
                      className="flex w-full items-start gap-3 py-3.5 text-left transition hover:bg-neutral-50/70"
                    >
                    <Icon className="mt-0.5 size-4 shrink-0 text-neutral-400" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-neutral-400">
                        {t(example.category)}
                      </p>
                      <p className="mt-0.5 text-[13.5px] font-medium leading-5 tracking-[-0.01em] text-neutral-900">
                        {t(example.title)}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-5 text-neutral-500">
                        {t(example.desc)}
                      </p>
                    </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </form>
    );
  }

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="flex min-h-0 flex-1 flex-col bg-white px-5 pb-5 sm:px-8"
    >
      <div className="min-h-0 flex-1 overflow-y-auto py-6">
        {restoring && !session ? (
          <div className="flex h-full items-center justify-center gap-2 text-[14px] text-neutral-500">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t('common.loading')}
          </div>
        ) : session ? (
          <>
            {emptyLinked && topicPreview ? (
              <div className="mx-auto w-full max-w-2xl">
                <div className="flex flex-col items-center text-center">
                  <img src="/clueark-icon.svg" alt="" className="size-8 rounded-[8px]" />
                  <p className="mt-4 text-[15px] font-medium text-neutral-900">
                    {t('home.hengLinkedTopicAbout', {
                      title: topicPreview.title || t('nav.hengChats'),
                    })}
                  </p>
                  <p className="mt-1.5 max-w-md text-[13px] leading-5 text-neutral-500">
                    {t('home.hengLinkedTopicLead')}
                  </p>
                </div>
                <ul className="mt-6 space-y-2.5">
                  {LINKED_TOPIC_SUGGESTS.map((key) => {
                    const prompt = t(key);
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          disabled={busy || session.status === 'failed'}
                          onClick={() => {
                            applySuggest(prompt);
                            document.getElementById(inputId)?.focus();
                          }}
                          className="w-full rounded-2xl border border-neutral-200 bg-neutral-50/80 px-4 py-3.5 text-left text-[14px] font-medium leading-5 text-neutral-900 transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {prompt}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <>
                <HengChatTranscript
                  messages={session.messages}
                  live={live}
                  busy={busy}
                  wide
                  canAnswer={!busy && session.status !== 'failed'}
                  topicPreview={topicPreview}
                  onChoose={(answer) => void submit(answer)}
                />
                <div ref={bottomRef} />
              </>
            )}
          </>
        ) : null}
      </div>

      {errorMessage ? (
        <p className="mx-auto mb-2 w-full max-w-2xl text-[14px] leading-6 text-[#B85C4B]" role="alert">
          {errorMessage}
        </p>
      ) : null}

      <div className="mx-auto w-full max-w-2xl rounded-[28px] border border-neutral-200 bg-white">
        <label htmlFor={inputId} className="sr-only">
          {t('home.agentReplyLabel')}
        </label>
        <textarea
          id={inputId}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onComposerKeyDown}
          placeholder={composerPlaceholder}
          rows={2}
          disabled={restoring || session?.status === 'failed'}
          className="min-h-[4.5rem] w-full resize-none bg-transparent px-5 pt-4 text-[15px] leading-7 text-neutral-950 outline-none placeholder:text-neutral-400 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <div className="flex items-center justify-between gap-3 px-3 pb-3">
          {linkedActive && topicPreview ? (
            <LinkedTopicChip topicId={topicPreview.id} title={topicPreview.title} t={t} />
          ) : (
            <span className="min-w-0 flex-1" />
          )}
          <button
            type="submit"
            disabled={!draft.trim() || busy || restoring || session?.status === 'failed'}
            className="btn-primary inline-flex size-9 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed"
            aria-label={busy ? t('common.sending') : t('home.agentSend')}
          >
            {busy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ArrowUp className="size-4" aria-hidden />
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
