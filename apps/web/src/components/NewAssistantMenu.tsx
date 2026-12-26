import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import type { ReactElement } from "react";

import { Menu, MenuItem, MenuPopup } from "./ui/menu";

/** The assistant stays on the machine it starts on, so a choice of machines is the user's. */
export function NewAssistantMenu<
  Environment extends { readonly environmentId: EnvironmentId; readonly label: string },
>(props: {
  readonly environments: readonly Environment[];
  /** A `MenuTrigger`. */
  readonly trigger: ReactElement;
  readonly align?: "start" | "end";
  readonly onChoose: (environment: Environment) => void;
}) {
  const gt = useGT();
  return (
    <Menu>
      {props.trigger}
      <MenuPopup align={props.align ?? "start"}>
        {props.environments.map((environment) => (
          <MenuItem key={environment.environmentId} onClick={() => props.onChoose(environment)}>
            {gt`On ${{ environment: environment.label }}`}
          </MenuItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}
