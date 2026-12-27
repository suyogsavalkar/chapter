import { useAtom, useAtomValue } from "@effect/atom-react";
import {
  ASSISTANT_BRAIN_FILE_DESCRIPTIONS,
  ASSISTANT_BRAIN_FILE_LABELS,
  ASSISTANT_BRAIN_FILES,
  type AssistantBrainFileName,
  isAssistantBrainConflict,
} from "@t3tools/client-runtime/assistant-brain";
import {
  atomCommandFailureMessage,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import { ASSISTANT_BRAIN_POINTER_FILE } from "@t3tools/shared/assistant-brain";
import * as Haptics from "expo-haptics";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import * as Dialog from "../../components/ui/Dialog";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { ListInputRow } from "../../components/ui/ListInputRow";
import { ListRow } from "../../components/ui/ListRow";
import { ListSection } from "../../components/ui/ListSection";
import { appAtomRegistry } from "../../state/atom-registry";
import { projectEnvironment } from "../../state/projects";
import { type EnvironmentQueryView, useEnvironmentQuery } from "../../state/query";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import {
  assistantBrainDraftAtom,
  assistantBrainFileAtom,
  type AssistantBrainFileTarget,
  type AssistantFolder,
  saveAssistantBrainFile,
} from "./assistantBrainFiles";

function useAlertFailure() {
  const m = useMessages();
  return (title: string, result: Parameters<typeof squashAtomCommandFailure>[0]) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    Dialog.alert(title, atomCommandFailureMessage(result, m));
  };
}

/** Has the server add the files the assistant is missing. The ones that are there stay. */
function useInitializeAssistantBrain(
  environmentId: AssistantFolder["environmentId"],
  threadId: ThreadId,
  onSettled: () => void,
) {
  const gt = useGT();
  const alertFailure = useAlertFailure();
  const run = useAtomCommand(threadEnvironment.initializeAssistantBrain, { reportFailure: false });
  const [initializing, setInitializing] = useState(false);
  const initialize = async () => {
    if (initializing) return;
    setInitializing(true);
    const result = await run({ environmentId, input: { threadId } });
    setInitializing(false);
    onSettled();
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      alertFailure(gt`Could not initialize brain`, result);
    }
  };
  return { initializing, initialize };
}

/** An empty file counts, since the server fills it too. */
const isMissing = ({
  data,
}: EnvironmentQueryView<{ readonly exists?: boolean | undefined; readonly contents: string }>) =>
  data !== null && (data.exists === false || data.contents === "");

/** The files an assistant learns in, each opening on a page of its own. */
export function AssistantBrainSection(props: {
  readonly folder: AssistantFolder;
  readonly threadId: ThreadId;
  readonly canOperate: boolean;
  readonly onOpenFile: (name: AssistantBrainFileName) => void;
}) {
  const { folder } = props;
  const gt = useGT();
  const m = useMessages();
  // Without these no provider loads the files below, and they have no page that would show it.
  const agents = useEnvironmentQuery(
    assistantBrainFileAtom({ ...folder, name: ASSISTANT_BRAIN_POINTER_FILE }),
  );
  const claude = useEnvironmentQuery(assistantBrainFileAtom({ ...folder, name: "CLAUDE.md" }));
  const { initializing, initialize } = useInitializeAssistantBrain(
    folder.environmentId,
    props.threadId,
    () => {
      agents.refresh();
      claude.refresh();
    },
  );
  return (
    <ListSection
      separated
      title={gt`Living brain`}
      footer={gt`The assistant reads these files before it works and updates them as it learns.`}
    >
      {ASSISTANT_BRAIN_FILES.map(({ key, name }) => (
        <ListRow
          key={key}
          label={m(ASSISTANT_BRAIN_FILE_LABELS[key])}
          description={m(ASSISTANT_BRAIN_FILE_DESCRIPTIONS[key])}
          onPress={() => props.onOpenFile(name)}
        />
      ))}
      {props.canOperate && (isMissing(agents) || isMissing(claude)) ? (
        <ListActionRow
          label={gt`Initialize brain`}
          description={gt`Adds the files that are missing. Files that are already there stay as they are.`}
          loading={initializing}
          onPress={() => void initialize()}
        />
      ) : null}
    </ListSection>
  );
}

/** Runs `leave` once an unsaved edit of the file, if there is one, may be dropped. */
export function useLeaveAssistantBrainFile() {
  const gt = useGT();
  return (target: AssistantBrainFileTarget, leave: () => void) => {
    const draftAtom = assistantBrainDraftAtom(target);
    if (appAtomRegistry.get(draftAtom) === null) {
      leave();
      return;
    }
    Dialog.alert(gt`Discard changes?`, gt`Your unsaved changes will be lost.`, [
      { text: gt`Keep editing`, style: "cancel" },
      {
        text: gt`Discard changes`,
        style: "destructive",
        onPress: () => {
          appAtomRegistry.set(draftAtom, null);
          leave();
        },
      },
    ]);
  };
}

/** Shows one of the files, and edits it where `canOperate` and the connection allow. */
export function AssistantBrainFileEditor(props: {
  readonly target: AssistantBrainFileTarget;
  readonly threadId: ThreadId;
  readonly canOperate: boolean;
  readonly onSaved: () => void;
}) {
  const { target } = props;
  const { environmentId, cwd, name } = target;
  const gt = useGT();
  const m = useMessages();
  const file = useEnvironmentQuery(assistantBrainFileAtom(target));
  const [draft, setDraft] = useAtom(assistantBrainDraftAtom(target));
  const canWrite =
    useAtomValue(projectEnvironment.writeFile.permissionAtom(environmentId)) && props.canOperate;
  const alertFailure = useAlertFailure();
  const [busy, setBusy] = useState(false);
  const { initializing, initialize } = useInitializeAssistantBrain(
    environmentId,
    props.threadId,
    file.refresh,
  );
  const entry = ASSISTANT_BRAIN_FILES.find((candidate) => candidate.name === name)!;
  const description = m(ASSISTANT_BRAIN_FILE_DESCRIPTIONS[entry.key]);

  const save = async (overwrite: boolean) => {
    if (busy || draft === null) return;
    setBusy(true);
    const result = await saveAssistantBrainFile(target, draft, overwrite);
    setBusy(false);
    if (result._tag === "Success") {
      void Haptics.selectionAsync();
      file.refresh();
      props.onSaved();
      return;
    }
    if (isAtomCommandInterrupted(result)) return;
    if (!isAssistantBrainConflict(squashAtomCommandFailure(result))) {
      alertFailure(gt`Could not save file`, result);
      return;
    }
    Dialog.alert(
      gt`${{ name }} changed`,
      gt`The file changed while you were editing. Replacing it removes what was added since.`,
      [
        { text: gt`Keep editing`, style: "cancel" },
        {
          text: gt`Load new version`,
          onPress: () => {
            setDraft(null);
            file.refresh();
          },
        },
        { text: gt`Replace`, style: "destructive", onPress: () => void save(true) },
      ],
    );
  };

  const saved = file.data;
  if (draft === null && saved === null) {
    return file.error === null ? (
      <Text className="text-center text-foreground-muted">{gt`Loading…`}</Text>
    ) : (
      <View className="gap-4">
        <Text className="text-danger-foreground">{file.error}</Text>
        <Button label={gt`Retry`} onPress={file.refresh} />
      </View>
    );
  }
  if (draft === null && saved?.exists === false) {
    return (
      <View className="gap-4">
        <Text className="text-foreground-muted">{description}</Text>
        <Text className="text-foreground-muted">
          {props.canOperate
            ? gt`This assistant has no ${{ name }} yet. Initializing adds AGENTS.md, CLAUDE.md, ROLE.md, TASTE.md, PLAYBOOK.md and JOURNAL.md to ${{ folder: cwd }}. Files that are already there stay as they are.`
            : gt`This assistant has no ${{ name }} yet.`}
        </Text>
        {props.canOperate ? (
          <Button
            tone="primary"
            label={gt`Initialize brain`}
            loading={initializing || file.isPending}
            onPress={() => void initialize()}
          />
        ) : null}
      </View>
    );
  }

  const locked =
    saved?.truncated === true
      ? gt`This file is too large to edit here.`
      : saved?.readOnly === true
        ? gt`This file is a link to one outside the assistant's folder, so it can't be edited here.`
        : null;
  const editable = canWrite && locked === null;
  const text = draft?.text ?? saved?.contents ?? "";
  return (
    <>
      <ListSection footer={locked ?? description}>
        {editable ? (
          <ListInputRow
            accessibilityLabel={name}
            value={text}
            multiline
            // Until the read settles, this can be an older copy that an edit must not start from.
            disabled={busy || (draft === null && file.isPending)}
            onChangeText={(next) => {
              const base = draft?.base ?? saved?.contents ?? "";
              // Back at the base, an earlier save that got no answer may still have to be undone.
              setDraft(
                next === base && !draft?.unconfirmed ? null : { ...draft, base, text: next },
              );
            }}
          />
        ) : (
          <Text selectable textRole="body" className="p-4 text-foreground">
            {text}
          </Text>
        )}
      </ListSection>
      {editable ? (
        <Button
          fullWidth
          tone="primary"
          label={gt({ context: "verb, confirm button" })`Save`}
          disabled={draft === null}
          loading={busy}
          onPress={() => void save(false)}
        />
      ) : null}
    </>
  );
}
