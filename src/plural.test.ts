import { expect, it } from 'vitest';
import { plural } from './plural';

it('uses the single word for one only', () => {
  expect(plural(1, 'note')).toBe('1 note');
  expect(plural(0, 'note')).toBe('0 notes');
  expect(plural(2, 'person', 'people')).toBe('2 people');
});
