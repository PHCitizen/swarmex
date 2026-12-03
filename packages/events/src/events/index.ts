import * as t from "@sinclair/typebox";

import {
  type Events as CharacterEvents,
  eventValidation as characterValidation,
} from "./character-actions";
import {
  type Events as CouncilEvents,
  eventValidation as councilValidation,
} from "./council";

export const eventValidation = t.Union([
  councilValidation,
  characterValidation,
]);
export type Events = CouncilEvents | CharacterEvents;
