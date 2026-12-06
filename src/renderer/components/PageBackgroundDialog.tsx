import { useId } from 'react';
import { BackgroundEditor } from './BackgroundEditor';
import { Button, Modal } from './ui/Modal';
import { format, t } from '../i18n';
import { useDialogStore } from '../store/dialogStore';
import { useSongStore } from '../store/songStore';

export function PageBackgroundDialogHost() {
  const pageId = useDialogStore((s) => s.pageBackgroundDialog);
  const close = (): void => useDialogStore.getState().setPageBackgroundDialog(null);
  return pageId ? <PageBackgroundDialog pageId={pageId} onClose={close} /> : null;
}

/** A page's own background: either the song's or one of its own. Changes apply right away. */
function PageBackgroundDialog({ pageId, onClose }: { pageId: string; onClose: () => void }) {
  const song = useSongStore((s) => s.song);
  const setPageBackground = useSongStore((s) => s.setPageBackground);
  const radioName = useId();
  const index = song.pages.findIndex((p) => p.id === pageId);
  const page = song.pages[index];
  if (!page) return null;
  const own = page.backgroundOverride;

  return (
    <Modal
      title={format(t.background.pageTitle, { number: index + 1 })}
      onClose={onClose}
      widthClass="w-[560px]"
      footer={
        <Button variant="primary" onClick={onClose}>
          {t.background.done}
        </Button>
      }
    >
      <div className="space-y-4">
        <label className="flex items-center gap-2.5">
          <input
            type="radio"
            name={radioName}
            checked={!own}
            onChange={() => setPageBackground(pageId, null)}
            className="accent-[#8AB4FF]"
          />
          {t.background.useSongBackground}
        </label>
        <label className="flex items-center gap-2.5">
          <input
            type="radio"
            name={radioName}
            checked={!!own}
            onChange={() => setPageBackground(pageId, song.settings.background)}
            className="accent-[#8AB4FF]"
          />
          {t.background.ownBackground}
        </label>
        {own && (
          <div className="pl-6">
            <BackgroundEditor
              value={own}
              assets={song.assets}
              onChange={(background, asset) => setPageBackground(pageId, background, asset)}
            />
          </div>
        )}
      </div>
    </Modal>
  );
}
