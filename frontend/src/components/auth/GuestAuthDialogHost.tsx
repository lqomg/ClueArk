import { useCallback } from 'react';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';

/** Guest login: in-place dialog, run callback on success, no redirect or full reload */
export function GuestAuthDialogHost() {
  const intent = useGuestAuthDialogStore((s) => s.intent);
  const closeGuestAuth = useGuestAuthDialogStore((s) => s.closeGuestAuth);
  const consumeSuccess = useGuestAuthDialogStore((s) => s.consumeSuccess);

  const handleComplete = useCallback(async () => {
    const onSuccess = consumeSuccess();
    closeGuestAuth();
    if (onSuccess) await onSuccess();
  }, [closeGuestAuth, consumeSuccess]);

  return <AuthDialog intent={intent} onClose={closeGuestAuth} onComplete={handleComplete} />;
}
