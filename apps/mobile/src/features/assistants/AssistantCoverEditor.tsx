import {
  ASSISTANT_COVER_GEAR_LABELS,
  ASSISTANT_COVER_PALETTE_LABELS,
  ASSISTANT_COVER_PALETTES,
  ASSISTANT_COVER_RESET_LABELS,
  ASSISTANT_COVER_STYLE_LABELS,
  ASSISTANT_COVER_TITLE_MAX_LENGTH,
  assistantCoverPaint,
  assistantCoverPalette,
  assistantCoverRole,
  BEANIE_TONE_OPTIONS,
  parseBeanieTone,
  shuffleAssistantCover,
  suggestAssistantCover,
  withAssistantCoverTitle,
} from "@t3tools/client-runtime/assistant-cover";
import { hexToHsv, type HsvColor, hsvToHex } from "@t3tools/client-runtime/hsv-color";
import {
  type AssistantCover,
  AssistantCoverGear,
  AssistantCoverStyle,
} from "@t3tools/contracts/assistantCover";
import { Image } from "expo-image";
import { useGT, useMessages } from "gt-react-native";
import { type ReactNode, useState } from "react";
import { Pressable, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText, AppTextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { SliderRow } from "../../components/ui/SliderRow";
import { ThemedSwitch } from "../../components/ui/ThemedSwitch";
import { useControlTheme } from "../../components/ui/useControlTheme";
import { cn } from "../../lib/cn";
import { AssistantCoverAvatar } from "./AssistantCoverAvatar";
import { GEAR_ICONS } from "./coverAssets";

const INPUT_CLASS_NAME = "min-h-12 rounded-xl bg-subtle px-4 text-base";

function EditorSection(props: {
  readonly title: string;
  readonly value?: string;
  readonly trailing?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <View className="gap-3">
      <View className="min-h-8 flex-row items-center gap-3">
        <AppText className="flex-1 font-t3-medium text-foreground">{props.title}</AppText>
        {props.value === undefined ? null : (
          <AppText className="text-sm text-foreground-muted">{props.value}</AppText>
        )}
        {props.trailing}
      </View>
      {props.children}
    </View>
  );
}

/** A color to pick. The line around the picked one shows up against any color. */
function Swatch(props: {
  readonly label: string;
  readonly color: string | null;
  readonly selected: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: props.selected }}
      className="size-[44px] items-center justify-center active:opacity-70"
      onPress={props.onPress}
    >
      <View
        className={cn(
          "size-9 items-center justify-center rounded-full border-2",
          props.selected ? "border-foreground" : "border-transparent",
        )}
      >
        <View
          className="size-7 items-center justify-center rounded-full bg-subtle-strong"
          style={props.color === null ? undefined : { backgroundColor: props.color }}
        >
          {props.color === null ? (
            <SymbolView
              name="slider.horizontal.3"
              size={14}
              tintColorClassName="accent-icon-muted"
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function CustomToneFields(props: {
  readonly tone: string;
  readonly onChange: (tone: string) => void;
}) {
  const gt = useGT();
  // Black and grays have no hue in hex, so the sliders keep their own position.
  const [hsv, setHsv] = useState(() => hexToHsv(props.tone));
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const change = (next: HsvColor) => {
    setHsv(next);
    setHexDraft(null);
    props.onChange(hsvToHex(next.h, next.s, next.v));
  };
  const percent = (value: number) => Math.round(value * 100);
  return (
    <View className="rounded-2xl bg-subtle">
      <SliderRow
        icon="circle.dashed"
        label={gt({ context: "color hue" })`Hue`}
        valueLabel={`${Math.round(hsv.h)}°`}
        min={0}
        max={359}
        step={1}
        value={Math.round(hsv.h)}
        onChange={(h) => change({ ...hsv, h })}
      />
      <SliderRow
        icon="circle.inset.filled"
        label={gt`Saturation`}
        valueLabel={`${percent(hsv.s)}%`}
        min={0}
        max={100}
        step={1}
        value={percent(hsv.s)}
        onChange={(s) => change({ ...hsv, s: s / 100 })}
      />
      <SliderRow
        icon="sun.max"
        label={gt`Brightness`}
        valueLabel={`${percent(hsv.v)}%`}
        min={0}
        max={100}
        step={1}
        value={percent(hsv.v)}
        onChange={(v) => change({ ...hsv, v: v / 100 })}
      />
      <AppTextInput
        className={INPUT_CLASS_NAME}
        accessibilityLabel={gt`Custom hex beanie color`}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={7}
        value={hexDraft ?? props.tone}
        onChangeText={(text) => {
          setHexDraft(text);
          const tone = parseBeanieTone(text);
          if (tone === null) return;
          setHsv(hexToHsv(tone));
          props.onChange(tone);
        }}
        onBlur={() => setHexDraft(null)}
      />
    </View>
  );
}

/**
 * Edits a draft of `cover` and hands it over on save; the caller stores it with
 * `threadEnvironment.updateMetadata` and closes the editor. It reads `cover` once, so key it by the
 * assistant's id, and put it in a scrolling sheet or screen. Offer it only where the server has the
 * `assistantCovers` capability.
 */
export function AssistantCoverEditor(props: {
  /** The assistant's name, which the lettering follows until it gets a title of its own. */
  readonly name: string;
  readonly cover: AssistantCover;
  readonly saving?: boolean;
  readonly onCancel: () => void;
  readonly onSave: (cover: AssistantCover) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { colorScheme } = useControlTheme();
  const [look, setLook] = useState(props.cover);
  const [title, setTitle] = useState(props.cover.title ?? props.name);
  const [customToneOpen, setCustomToneOpen] = useState(false);
  const draft = withAssistantCoverTitle(look, title, props.name);
  const edit = (change: Partial<AssistantCover>) =>
    setLook((current) => ({ ...current, ...change }));
  const palette = assistantCoverPalette(look.background);
  const paints = ASSISTANT_COVER_PALETTES[palette];
  const pickedTone = BEANIE_TONE_OPTIONS.find((option) => option.tone === look.tone);

  return (
    <View className="gap-6">
      <View className="items-center rounded-2xl border border-border bg-subtle p-3">
        <AssistantCoverAvatar
          cover={draft}
          name={props.name}
          size={202}
          accessibilityLabel={gt`Cover preview`}
        />
        <View className="absolute bottom-2 right-2">
          <IconButton
            icon="shuffle"
            variant="tonal"
            accessibilityLabel={gt`Shuffle look`}
            onPress={() => {
              setLook(shuffleAssistantCover(look));
              setCustomToneOpen(false);
            }}
          />
        </View>
      </View>

      <EditorSection title={gt`Cover title`}>
        <AppTextInput
          className={INPUT_CLASS_NAME}
          accessibilityLabel={gt`Cover title`}
          maxLength={ASSISTANT_COVER_TITLE_MAX_LENGTH}
          placeholder={props.name}
          value={title}
          onChangeText={setTitle}
        />
        <SegmentedControl
          options={AssistantCoverStyle.literals.map((style) => ({
            value: style,
            label: m(ASSISTANT_COVER_STYLE_LABELS[style]),
          }))}
          selected={look.style}
          onSelect={(style) => edit({ style })}
        />
      </EditorSection>

      <EditorSection title={gt`Background`} value={m(assistantCoverPaint(look.background).label)}>
        <SegmentedControl
          options={(["bright", "professional"] as const).map((option) => ({
            value: option,
            label: m(ASSISTANT_COVER_PALETTE_LABELS[option]),
          }))}
          selected={palette}
          onSelect={(next) => {
            const position = paints.findIndex((paint) => paint.background === look.background);
            edit({ background: ASSISTANT_COVER_PALETTES[next][position]!.background });
          }}
        />
        <View className="flex-row justify-between">
          {paints.map((paint) => (
            <Swatch
              key={paint.background}
              label={m(paint.label)}
              color={paint.fill}
              selected={look.background === paint.background}
              onPress={() => edit({ background: paint.background })}
            />
          ))}
        </View>
      </EditorSection>

      <EditorSection title={gt`Accessory`} value={m(ASSISTANT_COVER_GEAR_LABELS[look.gear])}>
        <View className="flex-row gap-2">
          {AssistantCoverGear.literals.map((gear) => (
            <Pressable
              key={gear}
              accessibilityRole="button"
              accessibilityLabel={m(ASSISTANT_COVER_GEAR_LABELS[gear])}
              accessibilityState={{ selected: look.gear === gear }}
              className={cn(
                "aspect-square flex-1 items-center justify-center rounded-xl border-2 active:opacity-70",
                // The accessories are nearly black, so their tile stays light in dark themes.
                colorScheme === "dark" ? "bg-foreground/60" : "bg-subtle",
                look.gear === gear ? "border-primary" : "border-transparent",
              )}
              onPress={() => edit({ gear })}
            >
              {GEAR_ICONS[gear] === null ? (
                <SymbolView
                  name="slash.circle"
                  size={22}
                  tintColorClassName={
                    colorScheme === "dark" ? "accent-screen" : "accent-icon-muted"
                  }
                />
              ) : (
                <Image
                  source={GEAR_ICONS[gear]}
                  contentFit="contain"
                  style={{ width: "80%", height: "80%" }}
                />
              )}
            </Pressable>
          ))}
        </View>
      </EditorSection>

      <EditorSection
        title={gt`Beanie`}
        {...(look.hat
          ? {
              value:
                pickedTone === undefined
                  ? gt({ context: "a color of the user's own" })`Custom`
                  : m(pickedTone.label),
            }
          : {})}
        trailing={
          <ThemedSwitch
            accessibilityLabel={gt`Beanie`}
            value={look.hat}
            onValueChange={(hat) => edit({ hat })}
          />
        }
      >
        {look.hat ? (
          <>
            <View className="flex-row flex-wrap">
              {BEANIE_TONE_OPTIONS.map((option) => (
                <Swatch
                  key={option.tone}
                  label={m(option.label)}
                  color={option.tone}
                  selected={look.tone === option.tone}
                  onPress={() => {
                    edit({ tone: option.tone });
                    setCustomToneOpen(false);
                  }}
                />
              ))}
              <Swatch
                label={gt`Custom beanie color`}
                color={pickedTone === undefined ? look.tone : null}
                selected={pickedTone === undefined}
                onPress={() => setCustomToneOpen(!customToneOpen)}
              />
            </View>
            {customToneOpen ? (
              <CustomToneFields tone={look.tone} onChange={(tone) => edit({ tone })} />
            ) : null}
          </>
        ) : null}
      </EditorSection>

      <Button
        tone="text"
        size="compact"
        icon="arrow.uturn.backward"
        label={m(ASSISTANT_COVER_RESET_LABELS[assistantCoverRole(props.name)])}
        onPress={() => {
          setLook(suggestAssistantCover(props.name));
          setTitle(props.name);
          setCustomToneOpen(false);
        }}
      />

      <View className="flex-row gap-3">
        <Button label={gt`Cancel`} onPress={props.onCancel} />
        <View className="flex-1">
          <Button
            fullWidth
            tone="primary"
            label={gt`Save cover`}
            loading={props.saving === true}
            onPress={() => props.onSave(draft)}
          />
        </View>
      </View>
    </View>
  );
}
