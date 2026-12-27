import { useAtom, useAtomValue } from "@effect/atom-react";
import {
  ASSISTANT_BRAIN_FILE_DESCRIPTIONS,
  ASSISTANT_BRAIN_FILE_LABELS,
  ASSISTANT_BRAIN_FILES,
  type AssistantBrainFileName,
} from "@t3tools/client-runtime/assistant-brain";
import {
  atomCommandFailureMessage,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { ProjectWriteFileError } from "@t3tools/contracts/project";
import * as Schema from "effect/Schema";
import * as Haptics from "expo-haptics";
import { useGT, useMessages } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import * as Dialog from "../../components/ui/Dialog";
import { ListInputRow } from "../../components/ui/ListInputRow";
import { ListRow } from "../../components/ui/ListRow";
import { ListSection } from "../../components/ui/ListSection";
import { appAtomRegistry } from "../../state/atom-registry";
import { projectEnvironment } from "../../state/projects";
import { useEnvironmentQuery } from "../../state/query";
import {
  assistantBrainDraftAtom,
  assistantBrainFileAtom,
  type AssistantBrainFileTarget,
  initializeAssistantBrain,
  saveAssistantBrainFile,
} from "./assistantBrainFiles";

const isProjectWriteFileError = Schema.is(ProjectWriteFileError);

/** The files an assistant learns in, each opening on a page of its own. */
export function AssistantBrainSection(props: {
  readonly onOpenFile: (name: AssistantBrainFileName) => void;
}) {
  const gt = useGT();
  const m = useMessages();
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
  readonly assistantName: string;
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
  const [busy, setBusy] = useState(false);
  const entry = ASSISTANT_BRAIN_FILES.find((candidate) => candidate.name === name)!;
  const description = m(ASSISTANT_BRAIN_FILE_DESCRIPTIONS[entry.key]);

  const alertFailure = (title: string, result: Parameters<typeof squashAtomCommandFailure>[0]) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    Dialog.alert(title, atomCommandFailureMessage(result, m));
  };

  const initialize = async () => {
    if (busy) return;
    setBusy(true);
    const failure = await initializeAssistantBrain({ environmentId, cwd }, props.assistantName);
    setBusy(false);
    file.refresh();
    if (failure !== null && !isAtomCommandInterrupted(failure)) {
      alertFailure(gt`Could not initialize brain`, failure);
    }
  };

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
    const error = squashAtomCommandFailure(result);
    if (!isProjectWriteFileError(error) || error.failure !== "changed_on_disk") {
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
          {canWrite
            ? gt`This assistant has no ${{ name }} yet. Initializing adds AGENTS.md, CLAUDE.md, ROLE.md, TASTE.md, PLAYBOOK.md and JOURNAL.md to ${{ folder: cwd }}. Files that are already there stay as they are.`
            : gt`This assistant has no ${{ name }} yet.`}
        </Text>
        {canWrite ? (
          <Button
            tone="primary"
            label={gt`Initialize brain`}
            loading={busy || file.isPending}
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
              setDraft(next === base ? null : { base, text: next });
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
