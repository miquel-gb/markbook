import { t } from '../i18n';

/** Temporary content for views that land in later phases (Cast, Settings). */
export function PlaceholderView({ title }: { title: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted">
      <h1 className="text-xl font-semibold text-fg">{title}</h1>
      <p>{t.placeholder.comingSoon}</p>
    </div>
  );
}
