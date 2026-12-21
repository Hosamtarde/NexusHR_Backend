import { detectLanguage } from './reply-language';

// Arabic test strings are written as escapes: the repository is English only.
const MARHABA = '\u0645\u0631\u062D\u0628\u0627';

describe('detectLanguage', () => {
  it('is Arabic for an Arabic message', () => {
    expect(detectLanguage(MARHABA)).toBe('ar');
  });

  it('is English for an English message', () => {
    expect(detectLanguage('How many leave days do I have?')).toBe('en');
  });

  it('is Arabic for a mixed message with any Arabic character', () => {
    expect(detectLanguage(`NexusHR ${MARHABA} leave`)).toBe('ar');
    expect(detectLanguage('payslip \u0600')).toBe('ar');
    expect(detectLanguage('payslip \u06FF')).toBe('ar');
  });

  it('is English for an empty or missing text', () => {
    expect(detectLanguage('')).toBe('en');
    expect(detectLanguage(undefined)).toBe('en');
    expect(detectLanguage(null)).toBe('en');
  });

  it('is English for characters just outside the Arabic block', () => {
    expect(detectLanguage('\u05FF \u0700')).toBe('en');
  });
});
