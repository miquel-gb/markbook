import { createDemoSong } from '@shared/fixtures/demoSong';
import { format, t } from './i18n';
import { formatRelativeTime } from './relativeTime';
import { loadDocument, openPathAtStartup } from './documentActions';
import { askChoice } from './store/dialogStore';
import { useFileStore } from './store/fileStore';
import { useLibraryStore } from './store/libraryStore';

/**
 * Chooses the start-up document:
 * 1. unsaved work left by a crash (if the user wants it back),
 * 2. a .coreo file the app was launched with (double click),
 * 3. the most recent song that still exists,
 * 4. otherwise the demo song (first run).
 */
export async function bootstrap(): Promise<void> {
  const api = window.coreo;
  void useLibraryStore.getState().load();
  try {
    const recovery = await api.readRecovery();
    if (recovery) {
      const r = t.files.recovery;
      const answer = await askChoice({
        title: r.title,
        message: format(r.message, {
          title: recovery.song.title || t.topBar.untitledSong,
          time: formatRelativeTime(Date.parse(recovery.savedAt), Date.now()),
        }),
        choices: [
          { id: 'discard', label: r.discard, variant: 'danger' },
          { id: 'recover', label: r.recover, variant: 'primary' },
        ],
      });
      if (answer === 'recover') {
        loadDocument(recovery.song, { path: recovery.path, clean: false });
        return;
      }
      await api.clearRecovery();
    }

    const startupFile = await api.getStartupFile();
    if (startupFile && (await openPathAtStartup(startupFile, { quiet: false }))) return;

    const recent = (await api.listRecent()).find((r) => r.exists);
    if (recent && (await openPathAtStartup(recent.path, { quiet: true }))) return;

    loadDocument(createDemoSong(), { path: null, clean: true });
  } finally {
    useFileStore.setState({ ready: true });
  }
}
