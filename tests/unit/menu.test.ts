import { describe, expect, it } from 'vitest';
import { fileMenuItems } from '../../src/main/menuItems';

describe('macOS File menu', () => {
  it('sends each song command to the renderer, with the app shortcuts', () => {
    const sent: string[] = [];
    const send = (command: string): void => {
      sent.push(command);
    };
    const { file, help } = fileMenuItems(send);
    const commands = [...file, ...help].filter((i) => i.click);
    for (const item of commands) (item.click as unknown as () => void)();
    expect(sent).toEqual([
      'newSong',
      'open',
      'save',
      'saveAs',
      'exportPdf',
      'exportImages',
      'present',
      'close',
      'manual',
    ]);
    expect(file.find((i) => i.label === 'Guardar')?.accelerator).toBe('CmdOrCtrl+S');
    expect(file.some((i) => i.label === 'Deshacer')).toBe(false);
  });
});
