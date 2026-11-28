// Registers Lingo Bridge's operations with the agent runtime.
// Only the names in agent-manifest.json -> actions.agentTools become website_* tools.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getSupportedLanguagesAction());
    actions.register(SiteActions.getDeckAction());
    actions.register(SiteActions.savePhraseCardAction());
    actions.register(SiteActions.clearDeckAction());
  }

  static getSupportedLanguagesAction() {
    return {
      name: "get_supported_languages",
      description: "Read supported language codes, register styles, privacy policy, and partner links on this page. Changes nothing. Call it before answering about supported languages, capabilities, or partners.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getSupportedLanguages(),
    };
  }

  static getDeckAction() {
    return {
      name: "get_deck",
      description: "Read the visitor's saved phrase cards, card count, and current deck version. Call it before answering about saved cards, and again in the same turn right before calling website_clear_deck.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getDeck(),
    };
  }

  static savePhraseCardAction() {
    return {
      name: "save_phrase_card",
      description: "Call it only when the visitor asks to save a phrase card to their visible local deck. Adds one card with phrase, translation, target language, register note, and optional example. Returns the saved card and updated version, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["phrase", "translation", "language", "register_note"],
        properties: {
          phrase: {
            type: "string",
            minLength: 1,
            maxLength: 300,
            description: "Original phrase or expression.",
          },
          translation: {
            type: "string",
            minLength: 1,
            maxLength: 600,
            description: "Localized translation.",
          },
          language: {
            type: "string",
            enum: App.page.languageCodes(),
            description: "Target language code from website_get_supported_languages.",
          },
          register_note: {
            type: "string",
            minLength: 1,
            maxLength: 300,
            description: "Short register, tone, or cultural nuance note.",
          },
          example: {
            type: "string",
            maxLength: 400,
            description: "Optional natural example sentence.",
          },
        },
      },
      execute: (args) => App.page.savePhraseCard(args),
    };
  }

  static clearDeckAction() {
    return {
      name: "clear_deck",
      description: "Permanently clear every saved phrase card from the visitor's local deck. In the turn you call it, first call website_get_deck and wait for its result so you pass the current expectedVersion. The browser asks the visitor to confirm.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: {
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Current deck version from website_get_deck in this turn.",
          },
        },
      },
      execute: (args) => App.page.clearDeck(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
