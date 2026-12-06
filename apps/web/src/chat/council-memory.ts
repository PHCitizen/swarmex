import type { AppSettings } from "../settings/app-settings";

export function createCouncilMemoryHandler(settings: AppSettings) {
  const accountId = settings.signing.current().accountId;
  const read = (agent: "tess" | "ward") =>
    agent === "tess"
      ? settings.readTessMemory(accountId)
      : settings.readWardMemory(accountId);
  const observed = new Map<string, string | null>();
  return async (args: {
    agent: "tess" | "ward";
    operation: "read" | "write";
    note?: string;
  }): Promise<string> => {
    if (!/^0\.0\.\d+$/.test(accountId))
      throw new Error(
        "Select a valid Hedera testnet wallet in Settings first.",
      );
    if (settings.signing.current().accountId !== accountId)
      throw new Error("The selected wallet changed. Try again.");
    const current = read(args.agent);
    if (args.operation === "read") {
      observed.set(args.agent, current);
      return JSON.stringify({ agent: args.agent, untrustedNote: current });
    }
    if (!observed.has(args.agent) || observed.get(args.agent) !== current)
      throw new Error("Read the current memory before editing it.");
    if (typeof args.note !== "string" || args.note.length > 8000)
      throw new Error("Provide a memory note of at most 8000 characters.");
    settings.writeCouncilMemory(args.agent, accountId, args.note);
    observed.set(args.agent, read(args.agent));
    return `${args.agent} memory saved.`;
  };
}
