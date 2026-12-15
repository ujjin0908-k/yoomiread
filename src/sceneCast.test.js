import { describe, expect, it } from 'vitest';
import { sceneCast } from './sceneCast';
describe('the scene cast row', () => {
    const named = [['a'], [], ['b'], ['a', 'c'], [], [], [], [], [], [], [], ['d']];
    const speakers = [undefined, 'a', undefined, undefined, 'b', undefined, undefined, undefined, undefined, undefined, undefined, undefined];
    it('holds everyone named or speaking on screen and just before, in the order they came in', () => {
        expect(sceneCast(named, speakers, 2, { onScreen: 3, before: 2 })).toEqual({ ids: ['a', 'b', 'c'], speaking: 'b' });
    });
    it('lets people go once the scene has moved on', () => {
        expect(sceneCast(named, speakers, 11, { onScreen: 3, before: 2 }).ids).toEqual(['d']);
    });
    it('keeps the most recently named when there are too many', () => {
        expect(sceneCast([['a'], ['b'], ['c']], [], 0, { onScreen: 3, before: 0, max: 2 }).ids).toEqual(['b', 'c']);
    });
    it('marks only a speaker on screen', () => {
        expect(sceneCast(named, speakers, 3, { onScreen: 1, before: 3 }).speaking).toBeUndefined();
    });
    it('is empty for an empty chapter', () => {
        expect(sceneCast([], [], 0)).toEqual({ ids: [] });
    });
});
