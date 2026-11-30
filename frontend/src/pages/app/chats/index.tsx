import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HengPageConversation } from '@/components/heng/HengPageConversation';
import { useHengChatStore } from '@/stores/hengChatStore';

/**
 * Routed Heng chat page: /app/chats (new) and /app/chats/:sessionId.
 */
export function HengChatRoutePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { sessionId } = useParams<{ sessionId?: string }>();
  const session = useHengChatStore((s) => s.session);
  const restoring = useHengChatStore((s) => s.restoring);
  const error = useHengChatStore((s) => s.error);
  const loadSession = useHengChatStore((s) => s.loadSession);
  const resetSession = useHengChatStore((s) => s.resetSession);

  useEffect(() => {
    if (!sessionId) {
      const state = useHengChatStore.getState();
      const draft = typeof state.draft === 'string' ? state.draft : '';
      if (!state.busy && !draft.trim()) resetSession();
      return;
    }
    void loadSession(sessionId);
  }, [sessionId, loadSession, resetSession]);

  useEffect(() => {
    if (sessionId || !session?.id) return;
    navigate(`/app/chats/${encodeURIComponent(session.id)}`, { replace: true });
  }, [sessionId, session?.id, navigate]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      <header className="flex shrink-0 items-center px-3 pt-3 sm:px-5 sm:pt-4">
        <Link
          to="/app/home"
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[13px] text-neutral-400 transition hover:bg-neutral-50 hover:text-neutral-700"
          aria-label={t('home.hengBackHome')}
          title={t('home.hengBackHome')}
        >
          <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden />
          <span>{t('common.back')}</span>
        </Link>
      </header>

      {error && sessionId && !session && !restoring ? (
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-10">
          <p className="text-[14px] text-[#B85C4B]" role="alert">
            {t('home.hengSessionMissing')}
          </p>
          <Link
            to="/app/chats"
            className="mt-4 inline-flex w-fit rounded-full bg-[#5C6B5A] px-4 py-2 text-[13px] font-medium text-white"
          >
            {t('home.hengNewChat')}
          </Link>
        </div>
      ) : (
        <HengPageConversation inputId="heng-route-input" />
      )}
    </div>
  );
}
