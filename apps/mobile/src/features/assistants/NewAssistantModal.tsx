import { useAtomValue } from "@effect/atom-react";
import {
  ASSISTANT_COVER_ROLE_LABELS,
  ASSISTANT_COVER_ROLES,
  canEditAssistantCover,
} from "@t3tools/client-runtime/assistant-cover";
import {
  EMPTY_NEW_ASSISTANT_FORM,
  NEW_ASSISTANT_INSTRUCTIONS_MAX_LENGTH,
  NEW_ASSISTANT_NAME_MAX_LENGTH,
  newAssistantCover,
  type NewAssistantForm,
  newAssistantLook,
  resolveNewAssistantModel,
} from "@t3tools/client-runtime/state/new-assistant-form";
import { useGT, useMessages } from "gt-react-native";
import { type ReactNode, useRef, useState } from "react";
import { Keyboard, View } from "react-native";

import { ProviderIcon, ProviderInstanceIcon } from "../../components/ProviderIcon";
import * as Dialog from "../../components/ui/Dialog";
import { ListChoiceRow } from "../../components/ui/ListChoiceRow";
import { ListInputRow } from "../../components/ui/ListInputRow";
import { ListRow } from "../../components/ui/ListRow";
import { ListSection } from "../../components/ui/ListSection";
import { Sheet, type SheetProps } from "../../components/ui/Sheet";
import { type SheetFormHandle, SheetFormScrollView } from "../../components/ui/SheetFormScrollView";
import type { ModelOption } from "../../lib/modelOptions";
import { appAtomRegistry } from "../../state/atom-registry";
import { useEnvironmentServerConfig } from "../../state/entities";
import { CatalogPicker } from "../settings/CatalogPicker";
import {
  createAssistant,
  listNewAssistantProviders,
  type NewAssistantRequest,
  newAssistantRequestAtom,
  readAssistantDefaults,
} from "../threads/assistantThreads";
import { watchShownPage } from "../threads/threadForkNavigation";
import { AssistantCoverAvatar } from "./AssistantCoverAvatar";

/** The row that leaves the model to Chapter. No model has an empty slug. */
const DEFAULT_MODEL_ID = "";

type Page = "look" | "provider" | "model";

/** Mounted by `RootSheets`. */
export function NewAssistantSheetHost() {
  const request = useAtomValue(newAssistantRequestAtom);
  return request === null ? null : <NewAssistantModal key={request.threadId} request={request} />;
}

function ProviderMark({ option }: { readonly option: ModelOption }) {
  const badge = option.providerBadge;
  return badge?.showBadge ? (
    <ProviderInstanceIcon
      iconUrl={option.providerIconUrl}
      provider={option.providerDriver}
      displayName={badge.displayName}
      accentColor={badge.accentColor}
      badgeText={badge.initials}
      showBadge
      surfaceClassName="border-grouped-card"
      size={20}
    />
  ) : (
    <ProviderIcon iconUrl={option.providerIconUrl} provider={option.providerDriver} size={20} />
  );
}

/** The form behind New assistant: a name, a look, what runs it and what it should keep in mind. */
function NewAssistantModal({ request }: { readonly request: NewAssistantRequest }) {
  const gt = useGT();
  const m = useMessages();
  const config = useEnvironmentServerConfig(request.environmentId);
  const [form, setForm] = useState(EMPTY_NEW_ASSISTANT_FORM);
  const [page, setPage] = useState<Page | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** What to do once the sheet has left. Null while it is open or canceled. */
  const [created, setCreated] = useState<{ readonly afterClose: () => void } | null>(null);
  const scroll = useRef<SheetFormHandle>(null);

  const update = (change: Partial<NewAssistantForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const pick = (change: Partial<NewAssistantForm>) => {
    update(change);
    setPage(null);
  };
  const title = form.name.trim();
  const look = newAssistantLook(form);
  const providers = listNewAssistantProviders(request, config);
  const { provider, model, defaultModel } = resolveNewAssistantModel({
    form,
    providers,
    defaultSelection: readAssistantDefaults(request, config ?? undefined)?.modelSelection ?? null,
  });

  const submit = async () => {
    if (busy || created !== null || title === "") return;
    Keyboard.dismiss();
    setBusy(true);
    setProblem(null);
    const stillOnSourcePage = watchShownPage();
    const result = await createAssistant(request, form);
    setBusy(false);
    if (result.kind === "failed") {
      setProblem(result.problem);
      scroll.current?.scrollToSection(0);
      return;
    }
    const { environmentId, threadId, openThread } = request;
    setCreated({
      afterClose: () => {
        if (!result.listed) {
          Dialog.alert(
            gt`Assistant created`,
            gt`Its thread data did not reach this client. Reconnect and try opening it from the thread list.`,
          );
        } else if (stillOnSourcePage()) {
          openThread({ name: "Thread", params: { environmentId, threadId } });
        }
      },
    });
  };

  const defaultModelLabel = gt`Default model`;
  const pageContents: Record<Page, { readonly title: string; readonly children: ReactNode }> = {
    look: {
      title: gt`Suggested look`,
      children: (
        <ListSection separated>
          {ASSISTANT_COVER_ROLES.map((role) => (
            <ListChoiceRow
              key={role}
              label={m(ASSISTANT_COVER_ROLE_LABELS[role])}
              selected={role === look}
              onPress={() => pick({ look: role })}
            />
          ))}
        </ListSection>
      ),
    },
    provider: {
      title: gt`Provider`,
      children: (
        <ListSection separated>
          {providers.map(({ instanceId, label, option }) => (
            <ListChoiceRow
              key={instanceId}
              label={label}
              leading={<ProviderMark option={option} />}
              selected={instanceId === provider?.instanceId}
              onPress={() =>
                pick(
                  instanceId === provider?.instanceId ? {} : { provider: instanceId, model: null },
                )
              }
            />
          ))}
        </ListSection>
      ),
    },
    model: {
      title: gt`Model`,
      children: (
        <CatalogPicker
          items={[
            { id: DEFAULT_MODEL_ID, name: defaultModelLabel, detail: defaultModel?.name },
            ...(provider?.models ?? []).map(({ slug, name, subProvider }) => ({
              id: slug,
              name,
              detail: subProvider,
            })),
          ]}
          value={model?.slug ?? DEFAULT_MODEL_ID}
          describe={({ detail }) => detail}
          searchLabel={gt`Search models`}
          placeholder={gt`Search models`}
          empty={gt`No models match.`}
          showAllLabel={(count) => gt`Show all ${{ count }} models`}
          onChange={({ id }) =>
            pick({
              provider: provider?.instanceId ?? null,
              model: id === DEFAULT_MODEL_ID ? null : id,
            })
          }
        />
      ),
    },
  };
  const pages: SheetProps["pages"] =
    page === null
      ? []
      : [
          {
            key: page,
            title: pageContents[page].title,
            // iOS also reports a page that left because of a pick, maybe after another one opened.
            onBack: () => setPage((current) => (current === page ? null : current)),
            children: <SheetFormScrollView>{pageContents[page].children}</SheetFormScrollView>,
          },
        ];

  return (
    <Sheet
      title={gt`New assistant`}
      fullHeight
      open={created === null}
      dismissDisabled={busy}
      confirm={{
        label: gt`Create assistant`,
        disabled: title === "",
        loading: busy,
        onPress: () => void submit(),
      }}
      pages={pages}
      onClose={() => {
        if (appAtomRegistry.get(newAssistantRequestAtom) === request) {
          appAtomRegistry.set(newAssistantRequestAtom, null);
        }
        created?.afterClose();
      }}
    >
      <SheetFormScrollView ref={scroll}>
        <View className="items-center">
          <AssistantCoverAvatar
            cover={newAssistantCover(form)}
            name={title || gt({ context: "lettering on a cover with no name yet" })`Assistant`}
            size={94}
            accessibilityLabel={gt`Cover preview`}
          />
        </View>
        <ListSection
          separated
          problem={problem ?? undefined}
          footer={gt`An assistant keeps its name and stays in your list until you archive it.`}
        >
          <ListInputRow
            label={gt({ context: "an assistant's name" })`Name`}
            accessibilityLabel={gt`Assistant name`}
            placeholder={gt({ context: "example of an assistant's name" })`VC Scout`}
            value={form.name}
            maxLength={NEW_ASSISTANT_NAME_MAX_LENGTH}
            autoFocus
            returnKeyType="done"
            disabled={busy}
            onChangeText={(name) => update({ name })}
          />
          {canEditAssistantCover(config?.environment.capabilities) ? (
            <ListRow
              label={gt`Suggested look`}
              detail={m(ASSISTANT_COVER_ROLE_LABELS[look])}
              disabled={busy}
              onPress={() => setPage("look")}
            />
          ) : null}
        </ListSection>
        <ListSection separated title={gt`Provider and model`}>
          <ListRow
            label={gt`Provider`}
            detail={provider?.label ?? gt`Default provider`}
            {...(provider && { leading: <ProviderMark option={provider.option} /> })}
            disabled={busy || providers.length === 0}
            onPress={() => setPage("provider")}
          />
          <ListRow
            label={gt`Model`}
            detail={model?.name ?? defaultModelLabel}
            {...(model === null && defaultModel ? { description: defaultModel.name } : {})}
            disabled={busy || provider === null}
            onPress={() => setPage("model")}
          />
        </ListSection>
        <ListSection
          title={gt`Instructions (optional)`}
          footer={gt`Waits in the chat as your first message, ready to edit and send.`}
        >
          <ListInputRow
            accessibilityLabel={gt`Instructions (optional)`}
            placeholder={gt`What should this assistant keep in mind?`}
            value={form.instructions}
            maxLength={NEW_ASSISTANT_INSTRUCTIONS_MAX_LENGTH}
            multiline
            disabled={busy}
            onChangeText={(instructions) => update({ instructions })}
          />
        </ListSection>
      </SheetFormScrollView>
    </Sheet>
  );
}
