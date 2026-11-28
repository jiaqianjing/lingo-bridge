// Shared language catalog, register styles, and validation helpers for Lingo Bridge.
// Kept DOM-free so both script.js and bridge/bridge-actions.js can import it safely.

export class LingoData {
  static LANGUAGES = [
    { code: "zh-CN", name: "Chinese (Simplified)", nativeName: "简体中文", notes: "Mainland China everyday & tech phrasing" },
    { code: "en", name: "English", nativeName: "English", notes: "Natural international & US/UK idioms" },
    { code: "ja", name: "Japanese", nativeName: "日本語", notes: "Polite (desu/masu) vs casual register" },
    { code: "ko", name: "Korean", nativeName: "한국어", notes: "Honorifics (jondaetmal) vs casual" },
    { code: "es", name: "Spanish", nativeName: "Español", notes: "Neutral Latin American & Iberian options" },
    { code: "fr", name: "French", nativeName: "Français", notes: "Tu/vous register & idiomatic clarity" },
    { code: "de", name: "German", nativeName: "Deutsch", notes: "Du/Sie formality & compound clarity" },
    { code: "pt", name: "Portuguese", nativeName: "Português", notes: "Brazilian & European nuance notes" },
  ];

  static REGISTER_STYLES = [
    { id: "casual", label: "Casual / Conversational", description: "Natural everyday speech among friends or peers." },
    { id: "business", label: "Business / Polite", description: "Clear, respectful phrasing for colleagues, clients, or emails." },
    { id: "idiomatic", label: "Idiomatic / Cultural", description: "Focuses on idioms, slang, and non-literal meaning." },
    { id: "technical", label: "Technical / Docs", description: "Preserves API names, code identifiers, URLs, and precision." },
  ];

  static MAX_DECK_SIZE = 50;

  static languageCodes() {
    return LingoData.LANGUAGES.map((lang) => lang.code);
  }

  static findLanguage(code) {
    return LingoData.LANGUAGES.find((lang) => lang.code === code) || null;
  }

  /**
   * Validate inputs for saving a phrase card without mutating any state.
   */
  static validateCardInput(args) {
    if (!args || typeof args !== "object") {
      return { ok: false, reason: "Provide phrase card details.", field: "phrase" };
    }
    const phrase = typeof args.phrase === "string" ? args.phrase.trim() : "";
    if (!phrase) {
      return { ok: false, reason: "Enter the original phrase or expression.", field: "phrase" };
    }
    if (phrase.length > 300) {
      return { ok: false, reason: "Phrase must be 300 characters or fewer.", field: "phrase" };
    }

    const translation = typeof args.translation === "string" ? args.translation.trim() : "";
    if (!translation) {
      return { ok: false, reason: "Enter the translation or localized meaning.", field: "translation" };
    }
    if (translation.length > 600) {
      return { ok: false, reason: "Translation must be 600 characters or fewer.", field: "translation" };
    }

    const language = typeof args.language === "string" ? args.language.trim() : "";
    if (!LingoData.findLanguage(language)) {
      return {
        ok: false,
        reason: `Choose a supported language code (${LingoData.languageCodes().join(", ")}).`,
        field: "language",
      };
    }

    const registerNote = typeof args.register_note === "string" ? args.register_note.trim() : "";
    if (!registerNote) {
      return { ok: false, reason: "Add a short register or cultural nuance note.", field: "register_note" };
    }
    if (registerNote.length > 300) {
      return { ok: false, reason: "Register note must be 300 characters or fewer.", field: "register_note" };
    }

    const example = typeof args.example === "string" ? args.example.trim() : "";
    if (example.length > 400) {
      return { ok: false, reason: "Example sentence must be 400 characters or fewer.", field: "example" };
    }

    return {
      ok: true,
      card: {
        phrase,
        translation,
        language,
        register_note: registerNote,
        example,
      },
    };
  }
}
