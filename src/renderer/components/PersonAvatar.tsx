import { contrastTextColor } from '@shared/utils/color';

export interface PersonAvatarProps {
  initials: string;
  color: string;
  textColor?: string | undefined;
  /** Diameter in CSS pixels. */
  size?: number;
  outlined?: boolean;
}

/** HTML version of a stage marker: coloured circle with centred initials. */
export function PersonAvatar({ initials, color, textColor, size = 28, outlined = false }: PersonAvatarProps) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{
        width: size,
        height: size,
        fontSize: size * (initials.length >= 3 ? 0.3 : 0.36),
        background: color,
        color: textColor ?? contrastTextColor(color),
        boxShadow: outlined ? 'inset 0 0 0 2px rgba(0,0,0,0.85)' : undefined,
      }}
    >
      {initials}
    </span>
  );
}
