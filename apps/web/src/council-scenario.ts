import type { Events } from "@swarmex/events";

export type ScenarioEntry = Events | Readonly<{ type: "sleep"; ms: number }>;

// biome-ignore format: Keep one scenario cue, delay, or line per row.
export const councilScenario: readonly ScenarioEntry[] = [
  { type: "council:start" },
  { type: "sleep", ms: 6_000 },
  { type: "character:speak", agentId: "mira", text: "Welcome." },
  { type: "character:speak", agentId: "sable", text: "The gold is secure." },
  { type: "sleep", ms: 2_600 },
  { type: "character:speak", agentId: "orin", text: "Ledger next." },
];
