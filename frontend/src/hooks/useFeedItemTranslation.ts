import { useCallback, useEffect, useState } from 'react';
import { getFeedItemTranslation } from '@/api/feedItems';

export function useFeedItemTranslation(feedItemId: string | null | undefined) {
  const [showTranslation, setShowTranslation] = useState(false);
  const [translatedTitle, setTranslatedTitle] = useState('');
  const [translatedSummary, setTranslatedSummary] = useState('');
  const [translating, setTranslating] = useState(false);

  useEffect(() => {
    setShowTranslation(false);
    setTranslatedTitle('');
    setTranslatedSummary('');
    setTranslating(false);
  }, [feedItemId]);

  const toggleTranslation = useCallback(async () => {
    if (!feedItemId) return;
    if (showTranslation) {
      setShowTranslation(false);
      return;
    }
    setTranslating(true);
    try {
      const res = await getFeedItemTranslation(feedItemId);
      setTranslatedTitle(res.title);
      setTranslatedSummary(res.summary);
      setShowTranslation(true);
    } catch {
      // keep original
    } finally {
      setTranslating(false);
    }
  }, [feedItemId, showTranslation]);

  const resolveTitle = useCallback(
    (original: string) => (showTranslation && translatedTitle ? translatedTitle : original),
    [showTranslation, translatedTitle],
  );

  const resolveSummary = useCallback(
    (original: string) => (showTranslation && translatedSummary ? translatedSummary : original),
    [showTranslation, translatedSummary],
  );

  return {
    showTranslation,
    translating,
    toggleTranslation,
    resolveTitle,
    resolveSummary,
  };
}
