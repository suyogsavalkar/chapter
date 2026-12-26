import type { NewAssistantModel } from "@t3tools/client-runtime/state/new-assistant-form";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { foldSearchText } from "@t3tools/shared/path";
import { T, useGT } from "gt-react";
import { useState } from "react";

import type { NewAssistantProviderEntry } from "../../lib/newAssistant";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxTrigger,
} from "../ui/combobox";
import {
  Select,
  SelectButton,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

/** The row that leaves the model to Chapter. No model has an empty slug. */
const DEFAULT_MODEL_VALUE = "";
/** Some providers list hundreds of models, and the list draws every row it has. */
const SHOWN_MODELS = 100;

function ProviderLabel({ provider }: { readonly provider: NewAssistantProviderEntry }) {
  const { entry, label } = provider;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <ProviderInstanceIcon
        driverKind={entry.driverKind}
        displayName={entry.displayName}
        accentColor={entry.accentColor}
        acpRegistryAgentId={entry.acpRegistryAgentId}
        acpRegistryIconUrl={entry.acpRegistryIconUrl}
        iconClassName="size-4"
      />
      <span className="truncate">{label}</span>
    </span>
  );
}

/** A provider, and beside it one of its models or the default Chapter picks. */
export function NewAssistantModelFields(props: {
  readonly providers: ReadonlyArray<NewAssistantProviderEntry>;
  readonly provider: NewAssistantProviderEntry | null;
  /** Null while the model is left to Chapter. */
  readonly model: NewAssistantModel | null;
  readonly defaultModel: NewAssistantModel | null;
  readonly disabled: boolean;
  readonly onChange: (provider: ProviderInstanceId, model: string | null) => void;
}) {
  const gt = useGT();
  const { providers, provider } = props;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Select
        value={provider?.instanceId ?? null}
        items={providers.map(({ instanceId, label }) => ({ value: instanceId, label }))}
        disabled={props.disabled || providers.length === 0}
        onValueChange={(instanceId) => {
          if (instanceId !== null && instanceId !== provider?.instanceId) {
            props.onChange(instanceId, null);
          }
        }}
      >
        <SelectTrigger aria-label={gt`Provider`} className="min-w-0">
          <SelectValue placeholder={gt`Default provider`}>
            {provider === null ? null : <ProviderLabel provider={provider} />}
          </SelectValue>
        </SelectTrigger>
        <SelectPopup>
          {providers.map((option) => (
            <SelectItem key={option.instanceId} value={option.instanceId}>
              <ProviderLabel provider={option} />
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
      <ModelField
        models={provider?.models ?? []}
        model={props.model}
        defaultModel={props.defaultModel}
        disabled={props.disabled || provider === null}
        onChange={(model) => {
          if (provider !== null) props.onChange(provider.instanceId, model);
        }}
      />
    </div>
  );
}

function ModelField(props: {
  readonly models: ReadonlyArray<NewAssistantModel>;
  readonly model: NewAssistantModel | null;
  readonly defaultModel: NewAssistantModel | null;
  readonly disabled: boolean;
  readonly onChange: (model: string | null) => void;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };
  const needle = foldSearchText(query.trim());
  const defaultLabel = gt`Default model`;
  const rows = [
    { slug: DEFAULT_MODEL_VALUE, name: defaultLabel, subProvider: props.defaultModel?.name },
    ...props.models,
  ].filter(({ slug, name, subProvider }) =>
    foldSearchText(`${name} ${subProvider ?? ""} ${slug}`).includes(needle),
  );
  const shown = rows.slice(0, SHOWN_MODELS);
  const items = shown.map(({ slug }) => slug);
  const label = props.model?.name ?? defaultLabel;
  return (
    <Combobox
      items={items}
      filteredItems={items}
      filter={null}
      autoHighlight
      open={open && !props.disabled}
      onOpenChange={changeOpen}
      value={props.model?.slug ?? DEFAULT_MODEL_VALUE}
      onValueChange={(slug) => {
        if (slug !== null) props.onChange(slug === DEFAULT_MODEL_VALUE ? null : slug);
        changeOpen(false);
      }}
    >
      <ComboboxTrigger
        aria-label={gt`Model: ${{ model: label }}`}
        disabled={props.disabled}
        render={<SelectButton />}
      >
        {label}
      </ComboboxTrigger>
      <ComboboxPopup align="end" className="w-72">
        <ComboboxSearchInput
          aria-label={gt`Search models`}
          placeholder={gt`Search models`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <ComboboxEmpty>
          <T>No models match.</T>
        </ComboboxEmpty>
        <ComboboxList scrollAreaClassName="max-h-64">
          {shown.map(({ slug, name, subProvider }, index) => (
            <ComboboxItem key={slug} index={index} value={slug}>
              <span className="flex min-w-0 items-baseline justify-between gap-3">
                <span className="truncate" dir="auto">
                  {name}
                </span>
                {subProvider ? (
                  <span className="truncate text-xs text-muted-foreground" dir="auto">
                    {subProvider}
                  </span>
                ) : null}
              </span>
            </ComboboxItem>
          ))}
        </ComboboxList>
        {rows.length > shown.length ? (
          <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
            <T>Search to find more models.</T>
          </p>
        ) : null}
      </ComboboxPopup>
    </Combobox>
  );
}
