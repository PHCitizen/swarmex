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
import {
  type Events as MarketEvents,
  eventValidation as marketValidation,
} from "./market";
import {
  type Events as NewsEvents,
  eventValidation as newsValidation,
} from "./news";

export const eventValidation = t.Union([
  councilValidation,
  characterValidation,
  chatCompletionValidation,
  newsValidation,
  marketValidation,
]);
export type Events =
  | CouncilEvents
  | CharacterEvents
  | ChatCompletionEvents
  | NewsEvents
  | MarketEvents;
