import { describe, expect, it } from 'vitest';
import { atRisk, isAppleMobile } from './keepData';
const base = { persisted: false, installed: false, appleMobile: false, syncing: false };
describe('keeping the phone\'s data', () => {
    it('warns in Safari on iPhone unless the app is on the Home Screen or syncing', () => {
        expect(atRisk({ ...base, appleMobile: true })).toBe(true);
        expect(atRisk({ ...base, appleMobile: true, persisted: true })).toBe(true);
        expect(atRisk({ ...base, appleMobile: true, installed: true })).toBe(false);
        expect(atRisk({ ...base, appleMobile: true, syncing: true })).toBe(false);
    });
    it('elsewhere, warns only when the browser would not promise to keep the data', () => {
        expect(atRisk({ ...base })).toBe(true);
        expect(atRisk({ ...base, persisted: true })).toBe(false);
    });
    it('knows iPhones and iPads, including iPads that call themselves a Mac', () => {
        expect(isAppleMobile('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
        expect(isAppleMobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
        expect(isAppleMobile('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
        expect(isAppleMobile('Mozilla/5.0 (Linux; Android 15)', 5)).toBe(false);
    });
});
