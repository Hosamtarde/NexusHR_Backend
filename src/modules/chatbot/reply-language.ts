/** The languages the fixed chatbot replies are written in. */
export type ReplyLanguage = 'en' | 'ar';

/** Any character of the Arabic block (U+0600 to U+06FF). */
const ARABIC = /[\u0600-\u06FF]/;

/**
 * The language for a fixed reply to this message: Arabic when the text
 * contains any Arabic character, otherwise English.
 */
export function detectLanguage(text: string | null | undefined): ReplyLanguage {
  return typeof text === 'string' && ARABIC.test(text) ? 'ar' : 'en';
}
