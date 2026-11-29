import { useCallback } from 'react';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { useGuestAuthDialogStore } from '@/stores/guestAuthDialogStore';

/** 访客触发登录：就地弹层，登录成功后执行回调，不跳转、不刷新 */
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
