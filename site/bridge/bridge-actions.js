// Shared read-only actions exposed to other Open Agentic Web sites via the bridge.
// Runs in a hidden frame without the main page DOM; fetches index.html only for page facts.
import { LingoData } from "../js/lingo-data.js";
import { trustedHtml } from "../runtime/trusted-types.js";

class BridgeActions {
  // Public catalog of supported languages and page facts: safe to share with every site.
  static EVERY_SITE = ["*"];

  static PAGE = new URL("../index.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.getSupportedLanguagesAction());
  }

  static getSupportedLanguagesAction() {
    return {
      name: "get_supported_languages",
      description: "Read supported language codes, register styles, privacy policy, and partner links on Lingo Bridge. Changes nothing. Call it before answering about supported languages or capabilities.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readSupportedLanguages,
    };
  }

  static async readSupportedLanguages() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    const partnerLink = page.querySelector("#partner-link");
    return {
      supportedLanguages: LingoData.LANGUAGES.map((l) => ({ ...l })),
      registerStyles: LingoData.REGISTER_STYLES.map((r) => ({ ...r })),
      pageFacts: {
        privacy: page.querySelector("#privacy-note")?.textContent.trim() || "",
        supportedLanguages: page.querySelector("#supported-languages-note")?.textContent.trim() || "",
        peerEndpoint: page.querySelector("#peer-endpoint-note")?.textContent.trim() || "",
        partner: page.querySelector("#partner-note")?.textContent.trim() || "",
        partnerLink: partnerLink
          ? { name: partnerLink.textContent.trim(), href: partnerLink.href || "" }
          : null,
      },
    };
  }

  static async readPage(url) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
