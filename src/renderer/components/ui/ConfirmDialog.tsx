import { t } from '../../i18n';
import { useDialogStore } from '../../store/dialogStore';
import { Button, Modal } from './Modal';

/** Renders the pending `askConfirm()` request, if any. */
export function ConfirmDialog() {
  const request = useDialogStore((s) => s.confirm);
  const resolve = useDialogStore((s) => s.resolveConfirm);
  if (!request) return null;
  return (
    <Modal
      title={request.title}
      onClose={() => resolve(false)}
      footer={
        <>
          <Button onClick={() => resolve(false)}>{t.common.cancel}</Button>
          <Button
            variant={request.danger ? 'danger' : 'primary'}
            onClick={() => resolve(true)}
            data-autofocus
          >
            {request.confirmLabel}
          </Button>
        </>
      }
    >
      <p className="leading-relaxed text-muted">{request.message}</p>
    </Modal>
  );
}
