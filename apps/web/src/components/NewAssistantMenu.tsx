import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { T, useGT } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "./ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "./ui/menu";

/** The assistant stays on the machine it starts on, so a choice of machines is the user's. */
export function NewAssistantMenu<
  Environment extends { readonly environmentId: EnvironmentId; readonly label: string },
>(props: {
  readonly environments: readonly Environment[];
  readonly size: "xs" | "sm";
  readonly icon: ReactNode;
  readonly onChoose: (environment: Environment) => void;
}) {
  const gt = useGT();
  return (
    <Menu>
      <MenuTrigger render={<Button size={props.size} variant="outline" />}>
        {props.icon}
        <T>New assistant</T>
        <ChevronDownIcon aria-hidden className="size-3 shrink-0" />
      </MenuTrigger>
      <MenuPopup align="start">
        {props.environments.map((environment) => (
          <MenuItem key={environment.environmentId} onClick={() => props.onChoose(environment)}>
            {gt`On ${{ environment: environment.label }}`}
          </MenuItem>
        ))}
      </MenuPopup>
    </Menu>
  );
}
