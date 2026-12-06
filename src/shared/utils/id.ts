import { nanoid } from 'nanoid';
import type { ID } from '../model/types';

export type IdGenerator = () => ID;

export const newId: IdGenerator = () => nanoid();
