// The card's labels, in the host's language when the plugin has it (English and Japanese), else in
// English. createUseT follows the host's locale as it changes.

import { createUseT } from "gui-chat-protocol/vue";
import en from "./en";
import ja from "./ja";

export const useT = createUseT({ en, ja });
