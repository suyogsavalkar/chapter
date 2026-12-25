/**
 * The machines that can give a new assistant a folder of its own, `preferred` first. Each is
 * offered by name, because the assistant and its files stay on the machine it was created on.
 */
export function listAssistantEnvironments<Id extends string>(input: {
  /** The machine on screen, else the desktop app's own. */
  readonly preferred: Id | null;
  readonly connected: ReadonlyArray<Id>;
  readonly canCreate: (environmentId: Id) => boolean;
}): ReadonlyArray<Id> {
  const eligible = input.connected.filter(input.canCreate);
  return [
    ...eligible.filter((id) => id === input.preferred),
    ...eligible.filter((id) => id !== input.preferred),
  ];
}
