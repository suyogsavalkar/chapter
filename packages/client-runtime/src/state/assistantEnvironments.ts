/**
 * The machines that can give a new assistant a folder of its own, the current one first. The
 * assistant and its files stay on the machine it was created on, so `named` marks an entry that
 * must say which machine it is: there is a choice, or it is not the one the user is working on.
 */
export function listAssistantEnvironments<
  Environment extends { readonly environmentId: string },
>(input: {
  /** The machine on screen, else the desktop app's own. */
  readonly current: Environment["environmentId"] | null;
  /** Every machine the user has, connected or not. */
  readonly environments: ReadonlyArray<Environment>;
  readonly canCreate: (environment: Environment) => boolean;
}): ReadonlyArray<{ readonly environment: Environment; readonly named: boolean }> {
  const { environments } = input;
  const current =
    input.current ?? (environments.length === 1 ? environments[0]!.environmentId : null);
  const isCurrent = ({ environmentId }: Environment) => environmentId === current;
  const eligible = environments.filter(input.canCreate);
  return [
    ...eligible.filter(isCurrent),
    ...eligible.filter((environment) => !isCurrent(environment)),
  ].map((environment) => ({
    environment,
    named: eligible.length > 1 || !isCurrent(environment),
  }));
}
