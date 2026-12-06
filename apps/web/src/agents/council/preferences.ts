import type { Stage } from "./contracts";

export type CouncilPreferences = {
  models: Record<Stage, string>;
  feeBps: number;
  slippageBps: number;
  modelCostPerCallUsd: number;
};
const defaults: CouncilPreferences = {
  models: { scout: "", analyst: "", skeptic: "", "portfolio-manager": "" },
  feeBps: 10,
  slippageBps: 5,
  modelCostPerCallUsd: 0.01,
};
export class CouncilPreferencesStore {
  #value = structuredClone(defaults);
  #listeners = new Set<() => void>();
  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem">) {
    const raw = storage.getItem("swarmex:council:preferences:v1");
    if (raw) {
      const parsed = JSON.parse(raw);
      this.#validate(parsed);
      this.#value = parsed;
    }
  }
  current = () => this.#value;
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };
  save(value: CouncilPreferences): void {
    this.#validate(value);
    this.storage.setItem(
      "swarmex:council:preferences:v1",
      JSON.stringify(value),
    );
    this.#value = structuredClone(value);
    for (const listener of this.#listeners) listener();
  }
  #validate(value: CouncilPreferences): void {
    if (
      !value ||
      !value.models ||
      Object.keys(defaults.models).some(
        (role) =>
          typeof value.models[role as Stage] !== "string" ||
          value.models[role as Stage].length > 200,
      ) ||
      ![value.feeBps, value.slippageBps].every(
        (n) => Number.isFinite(n) && n >= 0 && n <= 100,
      ) ||
      !Number.isFinite(value.modelCostPerCallUsd) ||
      value.modelCostPerCallUsd < 0 ||
      value.modelCostPerCallUsd > 100
    )
      throw new Error("Invalid council models or cost assumptions.");
  }
}
