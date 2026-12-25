import {
  ASSISTANT_COVER_GEAR_LABELS,
  ASSISTANT_COVER_PALETTE_LABELS,
  ASSISTANT_COVER_PALETTES,
  ASSISTANT_COVER_RESET_LABELS,
  ASSISTANT_COVER_STYLE_LABELS,
  ASSISTANT_COVER_TITLE_MAX_LENGTH,
  assistantCoverPaint,
  assistantCoverPalette,
  type AssistantCoverPalette,
  assistantCoverRole,
  BEANIE_TONE_OPTIONS,
  parseBeanieTone,
  shuffleAssistantCover,
  suggestAssistantCover,
  withAssistantCoverTitle,
} from "@t3tools/client-runtime/assistant-cover";
import {
  type AssistantCover,
  AssistantCoverGear,
  AssistantCoverStyle,
} from "@t3tools/contracts/assistantCover";
import { T, useGT, useMessages } from "gt-react";
import { BanIcon, PipetteIcon, RotateCcwIcon, ShuffleIcon } from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import readersIconUrl from "../../assets/skip/readers.webp";
import scoutIconUrl from "../../assets/skip/scout.webp";
import shadesIconUrl from "../../assets/skip/shades.webp";
import studioIconUrl from "../../assets/skip/studio.webp";
import { hexToHsv, hsvToHex, type HsvColor } from "@t3tools/client-runtime/hsv-color";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { ColorHueSlider, ColorSaturationValuePlane } from "../ui/color-picker";
import { Input } from "../ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import { AssistantCoverAvatar } from "./AssistantCoverAvatar";

const GEAR_ICON_URLS = {
  plain: null,
  scout: scoutIconUrl,
  readers: readersIconUrl,
  studio: studioIconUrl,
  shades: shadesIconUrl,
} as const satisfies Record<AssistantCoverGear, string | null>;

// A line on the edge and a gap inside it, which show up against any swatch color.
const SWATCH_INDICATOR =
  "outline-none aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-background aria-pressed:ring-offset-2 aria-pressed:ring-offset-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-background focus-visible:ring-offset-2 focus-visible:ring-offset-ring";

const isPalette = (value: string | undefined): value is AssistantCoverPalette =>
  value === "bright" || value === "professional";

function EditorSection(props: {
  readonly title: ReactNode;
  readonly trailing?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <section className="grid gap-2">
      <div className="flex min-h-6 items-center justify-between gap-2 text-sm font-medium text-foreground">
        {props.title}
        {props.trailing}
      </div>
      {props.children}
    </section>
  );
}

function CustomTonePanel(props: {
  readonly tone: string;
  readonly onChange: (tone: string) => void;
}) {
  const gt = useGT();
  // Black and grays have no hue in hex, so the picker keeps its own position while it is open.
  const [hsv, setHsv] = useState(() => hexToHsv(props.tone));
  const [hexDraft, setHexDraft] = useState<string | null>(null);
  const change = (next: HsvColor) => {
    setHsv(next);
    setHexDraft(null);
    props.onChange(hsvToHex(next.h, next.s, next.v));
  };
  return (
    <div className="w-56">
      <ColorSaturationValuePlane
        label={gt`Beanie color`}
        value={hsv}
        onChange={change}
        variant="edge"
      />
      <div className="grid gap-3 p-3">
        <ColorHueSlider
          label={gt`Beanie color hue`}
          value={hsv.h}
          onChange={(h) => change({ ...hsv, h })}
        />
        <Input
          nativeInput
          size="compact"
          font="mono"
          spellCheck={false}
          aria-label={gt`Custom hex beanie color`}
          value={hexDraft ?? props.tone}
          onChange={(event) => {
            const text = event.currentTarget.value;
            setHexDraft(text);
            const tone = parseBeanieTone(text);
            if (tone === null) return;
            setHsv(hexToHsv(tone));
            props.onChange(tone);
          }}
          onBlur={() => setHexDraft(null)}
        />
      </div>
    </div>
  );
}

/**
 * Edits a draft of `cover` and hands it over on save; the caller stores it with
 * `threadEnvironment.updateMetadata` and closes the editor. It reads `cover` once, so key it by the
 * assistant's id. Offer it only where the server has the `assistantCovers` capability.
 */
export function AssistantCoverEditor(props: {
  /** The assistant's name, which the lettering follows until it gets a title of its own. */
  readonly name: string;
  readonly cover: AssistantCover;
  readonly saving?: boolean;
  readonly onCancel: () => void;
  readonly onSave: (cover: AssistantCover) => void;
  readonly className?: string;
}) {
  const gt = useGT();
  const m = useMessages();
  const titleId = useId();
  const [look, setLook] = useState(props.cover);
  const [title, setTitle] = useState(props.cover.title ?? props.name);
  const draft = withAssistantCoverTitle(look, title, props.name);
  const edit = (change: Partial<AssistantCover>) =>
    setLook((current) => ({ ...current, ...change }));
  const palette = assistantCoverPalette(look.background);
  const paints = ASSISTANT_COVER_PALETTES[palette];
  const isCustomTone = !BEANIE_TONE_OPTIONS.some((option) => option.tone === look.tone);
  const toneLabel = BEANIE_TONE_OPTIONS.find((option) => option.tone === look.tone)?.label;

  return (
    <form
      className={cn("flex flex-col gap-5", props.className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (props.saving !== true) props.onSave(draft);
      }}
    >
      <div className="relative flex justify-center rounded-xl border border-border bg-muted p-3">
        <AssistantCoverAvatar cover={draft} name={props.name} size={202} alt={gt`Cover preview`} />
        <div className="absolute end-2 bottom-2">
          <Button
            type="button"
            size="icon-sm"
            variant="glass"
            aria-label={gt`Shuffle look`}
            onClick={() => setLook(shuffleAssistantCover(look))}
          >
            <ShuffleIcon aria-hidden />
          </Button>
        </div>
      </div>

      <EditorSection
        title={
          <label htmlFor={titleId}>
            <T>Cover title</T>
          </label>
        }
      >
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <Input
              id={titleId}
              maxLength={ASSISTANT_COVER_TITLE_MAX_LENGTH}
              placeholder={props.name}
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
            />
          </div>
          <Select
            value={look.style}
            items={AssistantCoverStyle.literals.map((style) => ({
              value: style,
              label: m(ASSISTANT_COVER_STYLE_LABELS[style]),
            }))}
            onValueChange={(style) => {
              if (style !== null) edit({ style });
            }}
          >
            <div className="w-28 shrink-0">
              <SelectTrigger variant="default" aria-label={gt`Lettering`} className="min-w-0">
                <SelectValue />
              </SelectTrigger>
            </div>
            <SelectPopup>
              {AssistantCoverStyle.literals.map((style) => (
                <SelectItem key={style} value={style}>
                  {m(ASSISTANT_COVER_STYLE_LABELS[style])}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </div>
      </EditorSection>

      <EditorSection
        title={<T>Background</T>}
        trailing={
          <span className="text-xs font-normal text-muted-foreground">
            {m(assistantCoverPaint(look.background).label)}
          </span>
        }
      >
        <ToggleGroup
          aria-label={gt`Color palette`}
          value={[palette]}
          onValueChange={([next]) => {
            if (!isPalette(next)) return;
            const position = paints.findIndex((paint) => paint.background === look.background);
            edit({ background: ASSISTANT_COVER_PALETTES[next][position]!.background });
          }}
        >
          {(["bright", "professional"] as const).map((option) => (
            <ToggleGroupItem key={option} value={option}>
              {m(ASSISTANT_COVER_PALETTE_LABELS[option])}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div
          role="group"
          aria-label={gt`Background color`}
          className="grid grid-cols-6 gap-2.5 p-1"
        >
          {paints.map((paint) => (
            <button
              key={paint.background}
              type="button"
              aria-label={m(paint.label)}
              aria-pressed={look.background === paint.background}
              className={cn(
                "h-7 cursor-pointer rounded-md forced-color-adjust-none",
                SWATCH_INDICATOR,
              )}
              style={{ backgroundColor: paint.fill }}
              onClick={() => edit({ background: paint.background })}
            />
          ))}
        </div>
      </EditorSection>

      <EditorSection
        title={<T>Accessory</T>}
        trailing={
          <span className="text-xs font-normal text-muted-foreground">
            {m(ASSISTANT_COVER_GEAR_LABELS[look.gear])}
          </span>
        }
      >
        <div role="group" aria-label={gt`Accessory`} className="grid grid-cols-5 gap-2.5 p-1">
          {AssistantCoverGear.literals.map((gear) => {
            const iconUrl = GEAR_ICON_URLS[gear];
            return (
              <button
                key={gear}
                type="button"
                aria-label={m(ASSISTANT_COVER_GEAR_LABELS[gear])}
                aria-pressed={look.gear === gear}
                // The accessories are nearly black, so their tile stays light in dark themes.
                className={cn(
                  "flex aspect-square cursor-pointer items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground hover:bg-accent dark:bg-foreground/60 dark:text-background dark:hover:bg-foreground/70",
                  SWATCH_INDICATOR,
                )}
                onClick={() => edit({ gear })}
              >
                {iconUrl === null ? (
                  <BanIcon aria-hidden className="size-5" />
                ) : (
                  <img src={iconUrl} alt="" draggable={false} className="size-4/5 object-contain" />
                )}
              </button>
            );
          })}
        </div>
      </EditorSection>

      <EditorSection
        title={<T>Beanie</T>}
        trailing={
          <div className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
            {look.hat ? toneLabel === undefined ? <T>Custom</T> : m(toneLabel) : null}
            <Switch
              size="sm"
              aria-label={gt`Beanie`}
              checked={look.hat}
              onCheckedChange={(hat) => edit({ hat })}
            />
          </div>
        }
      >
        {look.hat ? (
          <div role="group" aria-label={gt`Beanie color`} className="grid grid-cols-8 gap-2.5 p-1">
            {BEANIE_TONE_OPTIONS.map((option) => (
              <button
                key={option.tone}
                type="button"
                aria-label={m(option.label)}
                aria-pressed={look.tone === option.tone}
                className={cn(
                  "aspect-square max-w-7 cursor-pointer rounded-full forced-color-adjust-none",
                  SWATCH_INDICATOR,
                )}
                style={{ backgroundColor: option.tone }}
                onClick={() => edit({ tone: option.tone })}
              />
            ))}
            <Popover>
              <PopoverTrigger
                render={
                  <button
                    type="button"
                    aria-label={gt`Custom beanie color`}
                    aria-pressed={isCustomTone}
                    className={cn(
                      "flex aspect-square max-w-7 cursor-pointer items-center justify-center rounded-full border border-border bg-muted text-muted-foreground forced-color-adjust-none hover:text-foreground",
                      SWATCH_INDICATOR,
                    )}
                    style={isCustomTone ? { backgroundColor: look.tone } : undefined}
                  />
                }
              >
                {isCustomTone ? null : <PipetteIcon aria-hidden className="size-3.5" />}
              </PopoverTrigger>
              <PopoverPopup side="bottom" align="end" padding="none">
                <CustomTonePanel tone={look.tone} onChange={(tone) => edit({ tone })} />
              </PopoverPopup>
            </Popover>
          </div>
        ) : null}
      </EditorSection>

      <div>
        <Button
          type="button"
          size="sm"
          variant="ghost-muted"
          onClick={() => {
            setLook(suggestAssistantCover(props.name));
            setTitle(props.name);
          }}
        >
          <RotateCcwIcon aria-hidden />
          {m(ASSISTANT_COVER_RESET_LABELS[assistantCoverRole(props.name)])}
        </Button>
      </div>

      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={props.onCancel}>
          <T>Cancel</T>
        </Button>
        <div className="grid min-w-0 flex-1">
          <Button type="submit" disabled={props.saving === true}>
            <T>Save cover</T>
          </Button>
        </div>
      </div>
    </form>
  );
}
