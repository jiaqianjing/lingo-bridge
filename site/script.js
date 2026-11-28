// Lingo Bridge page logic: language catalog, local phrase deck, and form handlers.
// Both the page's own UI and site-actions.js call the same methods on App.page.
import { LingoData } from "./js/lingo-data.js";

export class App {
  static STORAGE_KEY = "lingo_bridge_deck_v1";

  static FACTS = {
    privacy: "privacy-note",
    supportedLanguages: "supported-languages-note",
    peerEndpoint: "peer-endpoint-note",
    partner: "partner-note",
  };

  static page = null;

  constructor() {
    this.version = 0;
    this.latestCardId = null;
    this.deck = this.loadStoredDeck();

    this.languageList = document.querySelector("#language-list");
    this.form = document.querySelector("#card-form");
    this.phraseInput = document.querySelector("#card-phrase");
    this.translationInput = document.querySelector("#card-translation");
    this.languageSelect = document.querySelector("#card-language");
    this.registerInput = document.querySelector("#card-register");
    this.exampleInput = document.querySelector("#card-example");
    this.formError = document.querySelector("#form-error");
    this.deckCountEl = document.querySelector("#deck-count");
    this.emptyDeckEl = document.querySelector("#empty-deck");
    this.deckList = document.querySelector("#deck-list");
    this.clearDeckBtn = document.querySelector("#clear-deck-btn");
    this.deckStatus = document.querySelector("#deck-status");
    this.peerSnippet = document.querySelector("#peer-snippet");
    this.partnerLink = document.querySelector("#partner-link");

    this.factElements = {
      privacy: document.querySelector("#privacy-note"),
      supportedLanguages: document.querySelector("#supported-languages-note"),
      peerEndpoint: document.querySelector("#peer-endpoint-note"),
      partner: document.querySelector("#partner-note"),
    };
  }

  static factsIn(doc, partnerLinkEl) {
    const facts = {};
    for (const [key, id] of Object.entries(App.FACTS)) {
      const el = doc.querySelector(`#${id}`);
      facts[key] = el ? el.textContent.trim() : "";
    }
    const link = partnerLinkEl || doc.querySelector("#partner-link");
    if (link) {
      facts.partnerLink = {
        name: link.textContent.trim(),
        href: link.getAttribute("href") || link.href || "",
      };
    }
    return facts;
  }

  loadStoredDeck() {
    if (typeof localStorage === "undefined") {
      return [];
    }
    try {
      const raw = localStorage.getItem(App.STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  persistDeck() {
    if (typeof localStorage === "undefined") {
      return;
    }
    try {
      localStorage.setItem(App.STORAGE_KEY, JSON.stringify(this.deck));
    } catch {
      // Ignore quota errors in constrained browsers.
    }
  }

  init() {
    this.renderLanguages();
    this.renderDeck();
    this.updatePeerSnippet();
    this.bindHandlers();
  }

  updatePeerSnippet() {
    if (typeof window !== "undefined" && window.location?.origin && this.peerSnippet) {
      const origin = window.location.origin;
      this.peerSnippet.textContent =
        `Network URL: ${origin}/lingo_bridge\nBridge read action: get_supported_languages (allowed for "*")`;
    }
  }

  renderLanguages() {
    if (this.languageList) {
      const items = [];
      for (const lang of LingoData.LANGUAGES) {
        const li = document.createElement("li");
        const strong = document.createElement("strong");
        strong.textContent = `${lang.name} (${lang.code})`;
        const span = document.createElement("span");
        span.textContent = `${lang.nativeName} · ${lang.notes}`;
        li.append(strong, span);
        items.push(li);
      }
      this.languageList.replaceChildren(...items);
    }
    if (this.languageSelect) {
      const opts = LingoData.LANGUAGES.map((lang) => new Option(`${lang.name} (${lang.code})`, lang.code));
      this.languageSelect.replaceChildren(...opts);
      this.languageSelect.value = "zh-CN";
    }
  }

  renderDeck() {
    const count = this.deck.length;
    if (this.deckCountEl) this.deckCountEl.textContent = String(count);
    if (this.emptyDeckEl) this.emptyDeckEl.hidden = count > 0;
    if (this.clearDeckBtn) this.clearDeckBtn.disabled = count === 0;
    if (!this.deckList) return;

    const nodes = [];
    for (const card of this.deck) {
      const li = document.createElement("li");
      li.className = "deck-card";

      const head = document.createElement("div");
      head.className = "deck-card-head";
      const phraseEl = document.createElement("strong");
      phraseEl.textContent = card.phrase;
      const badge = document.createElement("span");
      badge.className = "deck-badge";
      badge.textContent = card.language;
      head.append(phraseEl, badge);

      const trans = document.createElement("p");
      trans.className = "deck-translation";
      trans.textContent = card.translation;

      const note = document.createElement("p");
      note.className = "deck-note";
      note.textContent = `Register: ${card.register_note}`;

      li.append(head, trans, note);
      if (card.example) {
        const ex = document.createElement("p");
        ex.className = "deck-example";
        ex.textContent = `Example: ${card.example}`;
        li.append(ex);
      }
      nodes.push(li);
    }
    this.deckList.replaceChildren(...nodes);
  }

  clearFormError() {
    if (this.formError) {
      this.formError.textContent = "";
      this.formError.hidden = true;
    }
    if (this.phraseInput) this.phraseInput.setCustomValidity("");
    if (this.translationInput) this.translationInput.setCustomValidity("");
    if (this.registerInput) this.registerInput.setCustomValidity("");
    if (this.exampleInput) this.exampleInput.setCustomValidity("");
  }

  showFormError(reason, field) {
    if (this.formError) {
      this.formError.textContent = reason;
      this.formError.hidden = false;
    }
    const map = {
      phrase: this.phraseInput,
      translation: this.translationInput,
      language: this.languageSelect,
      register_note: this.registerInput,
      example: this.exampleInput,
    };
    const target = map[field];
    if (target) {
      target.setCustomValidity(reason);
    }
  }

  bindHandlers() {
    if (this.form) {
      this.form.addEventListener("submit", (event) => {
        event.preventDefault();
        const result = this.savePhraseCard({
          phrase: this.phraseInput?.value || "",
          translation: this.translationInput?.value || "",
          language: this.languageSelect?.value || "",
          register_note: this.registerInput?.value || "",
          example: this.exampleInput?.value || "",
        });
        if (!result.ok) {
          this.showFormError(result.reason, result.field);
          const fieldMap = {
            phrase: this.phraseInput,
            translation: this.translationInput,
            language: this.languageSelect,
            register_note: this.registerInput,
            example: this.exampleInput,
          };
          fieldMap[result.field]?.focus();
          return;
        }
        this.form.reset();
        if (this.languageSelect) this.languageSelect.value = "zh-CN";
        this.phraseInput?.focus();
      });
    }

    if (this.clearDeckBtn) {
      this.clearDeckBtn.addEventListener("click", () => {
        const result = this.clearDeck({ expectedVersion: this.version });
        if (!result.ok && this.deckStatus) {
          this.deckStatus.textContent = result.reason;
        }
      });
    }
  }

  languageCodes() {
    return LingoData.languageCodes();
  }

  getSupportedLanguages() {
    return {
      supportedLanguages: LingoData.LANGUAGES.map((l) => ({ ...l })),
      registerStyles: LingoData.REGISTER_STYLES.map((r) => ({ ...r })),
      pageFacts: App.factsIn(document, this.partnerLink),
    };
  }

  getDeck() {
    return {
      version: this.version,
      deckCount: this.deck.length,
      latestCardId: this.latestCardId,
      deck: this.deck.map((c) => ({ ...c })),
    };
  }

  getState() {
    return {
      ...this.getSupportedLanguages(),
      ...this.getDeck(),
    };
  }

  checkSavePhraseCard(args) {
    if (this.deck.length >= LingoData.MAX_DECK_SIZE) {
      return {
        ok: false,
        reason: `Deck is full (${LingoData.MAX_DECK_SIZE} cards max). Clear the deck before adding more.`,
        field: "phrase",
      };
    }
    return LingoData.validateCardInput(args);
  }

  savePhraseCard(args) {
    const check = this.checkSavePhraseCard(args);
    if (!check.ok) {
      return check;
    }
    this.clearFormError();
    this.version += 1;
    const id = `card-${this.version}-${this.deck.length + 1}`;
    const card = {
      id,
      ...check.card,
    };
    this.deck.unshift(card);
    this.latestCardId = id;
    this.persistDeck();
    this.renderDeck();
    if (this.deckStatus) {
      this.deckStatus.textContent = `Saved "${card.phrase}" (${card.language}).`;
    }
    return {
      ok: true,
      card: { ...card },
      version: this.version,
      deckCount: this.deck.length,
    };
  }

  checkClearDeck(args) {
    if (this.deck.length === 0) {
      return { ok: false, reason: "Your phrase deck is already empty." };
    }
    const expected = args?.expectedVersion;
    if (!Number.isInteger(expected) || expected !== this.version) {
      return {
        ok: false,
        reason: "The phrase deck changed since it was read. Read the deck again and retry.",
      };
    }
    return {
      ok: true,
      count: this.deck.length,
      version: this.version,
    };
  }

  clearDeck(args) {
    const check = this.checkClearDeck(args);
    if (!check.ok) {
      return check;
    }
    this.clearFormError();
    const clearedCount = this.deck.length;
    this.deck = [];
    this.latestCardId = null;
    this.version += 1;
    this.persistDeck();
    this.renderDeck();
    if (this.deckStatus) {
      this.deckStatus.textContent = `Cleared ${clearedCount} phrase card(s).`;
    }
    return {
      ok: true,
      clearedCount,
      version: this.version,
      deckCount: 0,
    };
  }
}

App.page = new App();
App.page.init();
