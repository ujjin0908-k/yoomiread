import { describe, expect, it } from 'vitest';
import { LINK_DONTS, LINK_DOS } from './LinkGuide';
describe('the web link guide', () => {
    it('stays small: a few short lines of each', () => {
        for (const lines of [LINK_DOS, LINK_DONTS]) {
            expect(lines.length).toBeLessThanOrEqual(5);
            for (const line of lines)
                expect(line.length).toBeLessThanOrEqual(80);
        }
    });
    it('warns about locked chapters and sharing', () => {
        expect(LINK_DONTS.join(' ')).toMatch(/locked/);
        expect(LINK_DONTS.join(' ')).toMatch(/Share/);
    });
});
