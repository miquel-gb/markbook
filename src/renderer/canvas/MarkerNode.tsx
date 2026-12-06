import { memo } from 'react';
import { Circle, Group, Text } from 'react-konva';
import type { MarkerStyle, Person } from '@shared/model/types';
import { contrastTextColor, printColor } from '@shared/utils/color';
import { CANVAS_FONT } from './fonts';

export interface MarkerNodeProps {
  person: Person;
  x: number;
  y: number;
  size: number;
  markerStyle: MarkerStyle;
  /** Thumbnails draw plain dots: initials would be unreadable at that scale. */
  simplified?: boolean;
  /** Printing on white: dark outline, light colours darkened. */
  print?: boolean;
}

const PRINT_OUTLINE = '#1F2329';

/** A person placed on the stage: coloured circle with centred initials (or coloured initials only). */
export const MarkerNode = memo(function MarkerNode({
  person,
  x,
  y,
  size,
  markerStyle,
  simplified = false,
  print = false,
}: MarkerNodeProps) {
  const radius = size / 2;

  if (simplified) {
    return (
      <Circle x={x} y={y} radius={radius} fill={person.color} listening={false} perfectDrawEnabled={false} />
    );
  }

  const label = person.initials;
  if (markerStyle === 'text') {
    return (
      <Text
        x={x - size}
        y={y - radius}
        width={size * 2}
        height={size}
        text={label}
        align="center"
        verticalAlign="middle"
        fontFamily={CANVAS_FONT}
        fontStyle="bold"
        fontSize={size * 0.5}
        fill={print ? printColor(person.color) : person.color}
        listening={false}
      />
    );
  }

  const fontSize = label.length >= 3 ? size * 0.3 : size * 0.36;
  return (
    <Group x={x} y={y} listening={false}>
      <Circle
        radius={radius}
        fill={person.color}
        perfectDrawEnabled={false}
        {...(print ? { stroke: PRINT_OUTLINE, strokeWidth: Math.max(2, size * 0.04) } : {})}
      />
      <Text
        x={-radius}
        y={-radius}
        width={size}
        height={size}
        text={label}
        align="center"
        verticalAlign="middle"
        fontFamily={CANVAS_FONT}
        fontStyle="bold"
        fontSize={fontSize}
        fill={person.textColor ?? contrastTextColor(person.color)}
      />
    </Group>
  );
});
