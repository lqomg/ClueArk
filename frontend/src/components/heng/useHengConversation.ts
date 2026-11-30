import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { mergeHengMonitorPreview } from '@/lib/hengLinkedTopic';
import { useHengChatStore } from '@/stores/hengChatStore';
import { isBaselineOrganizing } from './HengChatTranscript';

export function useHengConversation() {
  const { t } = useTranslation();
  const session = useHengChatStore((s) => s.session);
  const linkedTopic = useHengChatStore((s) => s.linkedTopic);
  const live = useHengChatStore((s) => s.live);
  const draftRaw = useHengChatStore((s) => s.draft);
  const draft = typeof draftRaw === 'string' ? draftRaw : '';
  const busy = useHengChatStore((s) => s.busy);
  const restoring = useHengChatStore((s) => s.restoring);
  const error = useHengChatStore((s) => s.error);
  const setDraft = useHengChatStore((s) => s.setDraft);

  useEffect(() => {
    if (typeof draftRaw === 'string') return;
    setDraft('');
  }, [draftRaw, setDraft]);
  const resetSession = useHengChatStore((s) => s.resetSession);
  const sendMessage = useHengChatStore((s) => s.sendMessage);
  const refreshOpenSession = useHengChatStore((s) => s.refreshOpenSession);
  const pollBaselineProgress = useHengChatStore((s) => s.pollBaselineProgress);

  const topicPreview = mergeHengMonitorPreview(session, linkedTopic);
  const organizing = topicPreview ? isBaselineOrganizing(topicPreview) : false;
  const bottomRef = useRef<HTMLDivElement>(null);
  const liveText = live?.text ?? '';
  const liveSteps = live?.activities.length ?? 0;
  const liveProgress = live?.activities.map((row) => row.summary).join('\n') ?? '';
  const baselineRunning =
    live?.activities.some((row) => row.tool === 'organize_baseline' && row.phase !== 'done') ??
    false;
  const liveQuestions = live?.questions.length ?? 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [
    session?.messages.length,
    liveText,
    liveSteps,
    liveProgress,
    liveQuestions,
    busy,
    topicPreview?.id,
    topicPreview?.baselineStatus,
    organizing,
  ]);

  useEffect(() => {
    if (!organizing || !session?.id || busy) return;
    let cancelled = false;
    const tick = () => {
      if (!cancelled) void refreshOpenSession();
    };
    tick();
    const timer = window.setInterval(tick, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [organizing, session?.id, busy, refreshOpenSession]);

  useEffect(() => {
    if (!baselineRunning || !session?.id) return;
    let cancelled = false;
    const tick = () => {
      if (!cancelled) void pollBaselineProgress();
    };
    tick();
    const timer = window.setInterval(tick, 800);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [baselineRunning, session?.id, pollBaselineProgress]);

  async function submit(text?: string) {
    await sendMessage(t('home.agentFailed'), text);
  }

  function applySuggest(text: string) {
    if (busy || restoring || session?.status === 'failed') return;
    setDraft(text);
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!draft.trim() || busy || restoring || session?.status === 'failed') return;
    void submit();
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await submit();
  }

  const errorMessage = !error
    ? ''
    : error === 'heng_rate_limited'
      ? t('home.hengRateLimited')
      : error === 'heng_turn_in_progress'
        ? t('home.hengTurnInProgress')
        : error === 'heng_turn_timeout'
          ? t('home.hengTurnTimeout')
          : error === 'heng_agent_failed' || error === 'heng_llm_not_configured'
            ? t('home.agentFailed')
            : error;

  return {
    t,
    session,
    live,
    draft,
    setDraft,
    busy,
    restoring,
    topicPreview,
    bottomRef,
    resetSession,
    submit,
    applySuggest,
    onComposerKeyDown,
    onSubmit,
    errorMessage,
  };
}
