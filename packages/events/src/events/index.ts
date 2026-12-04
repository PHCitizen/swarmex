import * as t from "@sinclair/typebox";

import {
  type Events as CharacterEvents,
  eventValidation as characterValidation,
} from "./character-actions";
import {
  type Events as ChatCompletionEvents,
  eventValidation as chatCompletionValidation,
} from "./chat-completion";
import {
  type Events as CouncilEvents,
  eventValidation as councilValidation,
} from "./council";

export const eventValidation = t.Union([
  councilValidation,
  characterValidation,
  chatCompletionValidation,
]);
export type Events = CouncilEvents | CharacterEvents | ChatCompletionEvents;
