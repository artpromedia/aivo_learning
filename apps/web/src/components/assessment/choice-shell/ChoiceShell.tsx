"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, Volume2 } from "lucide-react";
import { cn } from "@/lib/cn";
import styles from "./choice-shell.module.css";

/** Threshold above which the grid switches to a single column so labels are never squeezed. */
export const CHOICE_SHELL_LONG_LABEL_CHARS = 28;

const DEFAULT_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

export interface ChoiceShellImage {
  src: string;
  alt: string;
}

export interface ChoiceShellOption {
  id: string;
  label: string;
  /** Optional explicit letter badge override (defaults to A, B, C, D...). */
  letter?: string;
  /** Optional decorative icon or emoji node (rendered with aria-hidden). */
  icon?: React.ReactNode;
  /** Optional picture choice (future contract extension; RenderChoice stays unchanged). */
  image?: ChoiceShellImage;
  /** Per-option disabled override. */
  disabled?: boolean;
  /** Preserved test id for the choice control (e.g. baseline-choice-<id>). */
  testId?: string;
  /** Preserved test id for the sibling speaker button (e.g. baseline-choice-speak-<id>). */
  speakTestId?: string;
  /** Caller-provided aria-label for the sibling speaker button. */
  speakAriaLabel?: string;
  /** Extra classes for action-mode callers (e.g. lesson feedback tones). */
  buttonClassName?: string;
  /** Extra inline styles for action-mode callers (e.g. tutor focus ring color). */
  buttonStyle?: React.CSSProperties;
  /** Extra data-* attributes forwarded to the choice button. */
  dataAttributes?: Record<string, string | undefined>;
}

export interface ChoiceShellOptionDecoratorProps {
  option: ChoiceShellOption;
  index: number;
  disabled: boolean;
  onActivate: () => void;
  children: (extra: {
    ref?: React.RefCallback<HTMLButtonElement>;
    highlighted?: boolean;
  }) => React.ReactNode;
}

export interface ChoiceShellProps {
  options: ReadonlyArray<ChoiceShellOption>;
  /** Currently selected choice id (radio mode). */
  selectedId?: string | null;
  /** Choice id held while reconnecting after a lost connection. */
  heldId?: string | null;
  /** Called when a choice is activated (click, Space, Enter, or number key 1-4). */
  onSelect: (id: string) => void;
  /** Optional per-choice read-aloud handler. Renders a sibling speaker button when provided. */
  onSpeak?: (option: ChoiceShellOption) => void;
  /** Disables all choice buttons (e.g. while submitting). */
  disabled?: boolean;
  /** Disables selection transition animations. */
  reducedMotion?: boolean;
  /**
   * Interaction semantics:
   * - "radio" (default): role="radiogroup" + role="radio" + aria-checked + roving tabindex + arrow/Space/Enter/1-4 keys + A-D badges.
   * - "action": role="group" + native buttons for immediate-submit lesson choices (compatible with AAC switch scanning).
   */
  mode?: "radio" | "action";
  /** ID of the prompt heading/element that names the radiogroup (aria-labelledby). */
  labelledBy?: string;
  /** Accessible name fallback when labelledBy is not supplied. */
  ariaLabel?: string;
  /** Whether to show A-D letter badges (defaults to true in radio mode, false in action mode). */
  showLetterBadges?: boolean;
  /** Force single-column layout regardless of label length. */
  singleColumn?: boolean;
  /** Larger target sizing for accessibility accommodations. */
  largeText?: boolean;
  /** Optional class on the outer container-query shell. */
  className?: string;
  /** Optional class on the grid container. */
  gridClassName?: string;
  /** Optional per-option button ref callback. */
  getOptionRef?: (id: string) => React.RefCallback<HTMLButtonElement> | undefined;
  /** Optional wrapper component per option button (used by lesson ChoiceGrid for useAACTarget). */
  OptionDecorator?: React.ComponentType<ChoiceShellOptionDecoratorProps>;
  /** Extra classes added to the choice button when OptionDecorator marks it highlighted. */
  highlightedClassName?: string;
  /** Whether number keys 1-4 also select choices when focus is outside the radiogroup (radio mode only). */
  globalNumberShortcuts?: boolean;
  /** Optional trailing feedback indicator rendered inside the button (used by lesson ChoiceGrid). */
  renderFeedbackBadge?: (option: ChoiceShellOption) => React.ReactNode;
  /** Optional aria-pressed value per option in action mode (e.g. lesson draft continuity). */
  getActionAriaPressed?: (option: ChoiceShellOption) => boolean | undefined;
}

export function shouldUseSingleColumn(
  options: ReadonlyArray<Pick<ChoiceShellOption, "label">>,
  forceSingleColumn = false,
): boolean {
  if (forceSingleColumn) return true;
  return options.some(
    (option) =>
      option.label.trim().length > CHOICE_SHELL_LONG_LABEL_CHARS ||
      /[\r\n]/.test(option.label),
  );
}

function letterForIndex(index: number, override?: string): string {
  if (override) return override;
  return DEFAULT_LETTERS[index] ?? String(index + 1);
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function isRtlElement(el: HTMLElement | null): boolean {
  if (!el || typeof window === "undefined") return false;
  return window.getComputedStyle(el).direction === "rtl";
}

export function ChoiceShell({
  options,
  selectedId = null,
  heldId = null,
  onSelect,
  onSpeak,
  disabled = false,
  reducedMotion = false,
  mode = "radio",
  labelledBy,
  ariaLabel,
  showLetterBadges,
  singleColumn = false,
  largeText = false,
  className,
  gridClassName,
  getOptionRef,
  OptionDecorator,
  highlightedClassName,
  globalNumberShortcuts = true,
  renderFeedbackBadge,
  getActionAriaPressed,
}: ChoiceShellProps): React.JSX.Element {
  const t = useTranslations("choiceShell");
  const isRadio = mode === "radio";
  const showBadges = showLetterBadges ?? isRadio;
  const forceOneCol = shouldUseSingleColumn(options, singleColumn);

  const groupRef = React.useRef<HTMLDivElement | null>(null);
  const buttonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  buttonRefs.current.length = options.length;

  const firstEnabledIndex = React.useMemo(
    () => options.findIndex((opt) => !(disabled || opt.disabled)),
    [options, disabled],
  );

  const selectedIndex = React.useMemo(
    () => (selectedId != null ? options.findIndex((opt) => opt.id === selectedId) : -1),
    [options, selectedId],
  );

  const [focusedIndex, setFocusedIndex] = React.useState<number>(() =>
    selectedIndex >= 0 ? selectedIndex : Math.max(0, firstEnabledIndex),
  );

  React.useEffect(() => {
    if (selectedIndex >= 0) {
      setFocusedIndex(selectedIndex);
    } else if (focusedIndex < 0 || focusedIndex >= options.length) {
      setFocusedIndex(Math.max(0, firstEnabledIndex));
    }
  }, [selectedIndex, focusedIndex, options.length, firstEnabledIndex]);

  const moveFocusToIndex = React.useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= options.length) return;
      const opt = options[nextIndex];
      if (!opt || disabled || opt.disabled) return;
      setFocusedIndex(nextIndex);
      buttonRefs.current[nextIndex]?.focus();
    },
    [options, disabled],
  );

  const findNextEnabledIndex = React.useCallback(
    (fromIndex: number, step: 1 | -1): number => {
      const len = options.length;
      if (len === 0) return -1;
      for (let offset = 1; offset <= len; offset += 1) {
        const candidate = (fromIndex + step * offset + len) % len;
        if (!disabled && !options[candidate]?.disabled) return candidate;
      }
      return -1;
    },
    [options, disabled],
  );

  const selectByNumberIndex = React.useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt || disabled || opt.disabled) return false;
      setFocusedIndex(index);
      buttonRefs.current[index]?.focus();
      onSelect(opt.id);
      return true;
    },
    [options, disabled, onSelect],
  );

  const handleGroupKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isRadio || disabled || options.length === 0) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const currentIdx = buttonRefs.current.findIndex((el) => el === target);

      if (/^[1-4]$/.test(event.key)) {
        const numIdx = Number(event.key) - 1;
        if (numIdx < options.length && !options[numIdx]?.disabled) {
          event.preventDefault();
          selectByNumberIndex(numIdx);
        }
        return;
      }

      if (currentIdx < 0) return;

      const rtl = isRtlElement(groupRef.current);
      const nextKeys = rtl ? ["ArrowDown", "ArrowLeft"] : ["ArrowDown", "ArrowRight"];
      const prevKeys = rtl ? ["ArrowUp", "ArrowRight"] : ["ArrowUp", "ArrowLeft"];

      if (nextKeys.includes(event.key)) {
        event.preventDefault();
        moveFocusToIndex(findNextEnabledIndex(currentIdx, 1));
        return;
      }
      if (prevKeys.includes(event.key)) {
        event.preventDefault();
        moveFocusToIndex(findNextEnabledIndex(currentIdx, -1));
        return;
      }
      if (event.key === "Home") {
        event.preventDefault();
        if (firstEnabledIndex >= 0) moveFocusToIndex(firstEnabledIndex);
        return;
      }
      if (event.key === "End") {
        event.preventDefault();
        for (let i = options.length - 1; i >= 0; i -= 1) {
          if (!options[i]?.disabled) {
            moveFocusToIndex(i);
            break;
          }
        }
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        const opt = options[currentIdx];
        if (opt && !opt.disabled) {
          event.preventDefault();
          onSelect(opt.id);
        }
      }
    },
    [
      isRadio,
      disabled,
      options,
      selectByNumberIndex,
      moveFocusToIndex,
      findNextEnabledIndex,
      firstEnabledIndex,
      onSelect,
    ],
  );

  // Number keys 1-4 also work when the learner hasn't focused inside the radiogroup yet.
  React.useEffect(() => {
    if (!isRadio || !globalNumberShortcuts || disabled || options.length === 0) return;
    if (typeof window === "undefined") return;

    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!/^[1-4]$/.test(event.key)) return;
      if (isEditableTarget(event.target)) return;
      if (groupRef.current && event.target instanceof Node && groupRef.current.contains(event.target)) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      const numIdx = Number(event.key) - 1;
      if (numIdx < options.length && !options[numIdx]?.disabled) {
        event.preventDefault();
        selectByNumberIndex(numIdx);
      }
    };

    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [isRadio, globalNumberShortcuts, disabled, options, selectByNumberIndex]);

  const activeRovingIndex = React.useMemo(() => {
    if (!isRadio) return -1;
    if (focusedIndex >= 0 && focusedIndex < options.length && !disabled && !options[focusedIndex]?.disabled) {
      return focusedIndex;
    }
    if (selectedIndex >= 0 && !disabled && !options[selectedIndex]?.disabled) {
      return selectedIndex;
    }
    return firstEnabledIndex;
  }, [isRadio, focusedIndex, selectedIndex, firstEnabledIndex, options, disabled]);

  const fallbackGroupLabel = ariaLabel ?? t("groupLabel");
  const heldHintId = React.useId();

  return (
    <div className={cn(styles.shell, reducedMotion && styles.reducedMotion, className)}>
      <div
        ref={groupRef}
        role={isRadio ? "radiogroup" : "group"}
        aria-labelledby={labelledBy || undefined}
        aria-label={labelledBy ? undefined : fallbackGroupLabel}
        onKeyDown={isRadio ? handleGroupKeyDown : undefined}
        data-choice-shell-columns={forceOneCol ? "single" : "auto"}
        className={cn(styles.grid, forceOneCol && styles.gridSingleColumn, gridClassName)}
      >
        {options.map((option, index) => {
          const isDisabled = disabled || Boolean(option.disabled);
          const isSelected = isRadio && selectedId === option.id;
          const isHeld = isRadio && heldId !== null && heldId === option.id;
          const letter = letterForIndex(index, option.letter);
          const hasSpeaker = Boolean(onSpeak && option.label);
          const hasLeading = showBadges || Boolean(option.icon) || Boolean(option.image);
          const feedbackBadge = !isRadio ? renderFeedbackBadge?.(option) : null;
          const hasTrailing = isRadio ? isSelected || isHeld : Boolean(feedbackBadge);
          const callerRef = getOptionRef?.(option.id);
          const speakLabel =
            option.speakAriaLabel ?? t("speakChoice", { letter, label: option.label });

          const setButtonNode = (node: HTMLButtonElement | null) => {
            buttonRefs.current[index] = node;
            callerRef?.(node);
          };

          const radioTabIndex = isRadio
            ? isDisabled
              ? -1
              : index === activeRovingIndex
                ? 0
                : -1
            : undefined;

          const activateOption = () => {
            if (isDisabled) return;
            if (isRadio) setFocusedIndex(index);
            onSelect(option.id);
          };

          const renderButton = (extra?: {
            ref?: React.RefCallback<HTMLButtonElement>;
            highlighted?: boolean;
          }) => (
            <button
              ref={(node) => {
                setButtonNode(node);
                extra?.ref?.(node);
              }}
              type="button"
              role={isRadio ? "radio" : undefined}
              aria-checked={isRadio ? isSelected : undefined}
              aria-pressed={!isRadio ? getActionAriaPressed?.(option) : undefined}
              aria-describedby={isHeld ? heldHintId : undefined}
              tabIndex={radioTabIndex}
              disabled={isDisabled}
              data-testid={option.testId}
              data-held={isHeld ? "true" : undefined}
              data-selected={isSelected ? "true" : undefined}
              data-aac-highlighted={extra?.highlighted || undefined}
              onFocus={() => {
                if (isRadio && !isDisabled) setFocusedIndex(index);
              }}
              onClick={activateOption}
              className={
                isRadio
                  ? cn(
                      styles.radio,
                      !hasLeading && !hasTrailing && styles.radioLabelOnly,
                      !hasLeading && hasTrailing && styles.radioNoLeading,
                      hasLeading && !hasTrailing && styles.radioNoTrailing,
                      largeText && styles.radioLarge,
                      isSelected && styles.radioSelected,
                      isHeld && styles.radioHeld,
                      extra?.highlighted && highlightedClassName,
                      option.buttonClassName,
                    )
                  : cn(
                      styles.actionTile,
                      !hasLeading && !hasTrailing && styles.actionTileLabelOnly,
                      !hasLeading && hasTrailing && styles.actionTileNoLeading,
                      hasLeading && !hasTrailing && styles.actionTileNoTrailing,
                      extra?.highlighted && highlightedClassName,
                      option.buttonClassName,
                    )
              }
              style={option.buttonStyle}
              {...option.dataAttributes}
            >
              {hasLeading && (
                <span className={styles.leading}>
                  {showBadges && (
                    <span
                      className={cn(styles.badge, (isSelected || isHeld) && styles.badgeSelected)}
                      aria-hidden="true"
                    >
                      {letter}
                    </span>
                  )}
                  {option.image && (
                    <img
                      src={option.image.src}
                      alt={option.image.alt}
                      className={styles.imageSlot}
                    />
                  )}
                  {option.icon && (
                    <span className={styles.iconSlot} aria-hidden="true">
                      {option.icon}
                    </span>
                  )}
                </span>
              )}

              <span
                data-choice-label={option.id}
                className={isRadio ? styles.label : styles.labelAction}
              >
                {option.label}
              </span>

              {hasTrailing && (
                <span className={styles.trailing}>
                  {isRadio && isHeld && (
                    <span className={styles.heldPill} data-testid="choice-shell-held-badge">
                      {t("heldBadge")}
                    </span>
                  )}
                  {isRadio && (isSelected || isHeld) && (
                    <span className={styles.checkBadge} aria-hidden="true">
                      <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                    </span>
                  )}
                  {feedbackBadge}
                </span>
              )}
            </button>
          );

          return (
            <div
              key={option.id}
              data-choice-row={option.id}
              className={cn(styles.row, hasSpeaker && styles.rowWithSpeaker)}
            >
              {OptionDecorator ? (
                <OptionDecorator
                  option={option}
                  index={index}
                  disabled={isDisabled}
                  onActivate={activateOption}
                >
                  {(extra) => renderButton(extra)}
                </OptionDecorator>
              ) : (
                renderButton()
              )}

              {hasSpeaker && (
                <button
                  type="button"
                  data-testid={option.speakTestId}
                  aria-label={speakLabel}
                  onClick={() => onSpeak?.(option)}
                  className={styles.speakButton}
                >
                  <Volume2 className="size-5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {isRadio && heldId !== null && (
        <span id={heldHintId} className="sr-only">
          {t("heldHint")}
        </span>
      )}
    </div>
  );
}

export interface ChoiceShellCardProps extends React.HTMLAttributes<HTMLDivElement> {
  reducedMotion?: boolean;
}

/** Inviting, rounded container-query card for assessment items (no XP, stars, or timers). */
export function ChoiceShellCard({
  reducedMotion = false,
  className,
  children,
  ...rest
}: ChoiceShellCardProps): React.JSX.Element {
  return (
    <div
      className={cn(styles.card, reducedMotion && styles.reducedMotion, className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface ChoiceShellPromptProps {
  id: string;
  children: React.ReactNode;
  /** Optional calm companion badge beside the prompt (purely decorative). */
  showCompanion?: boolean;
  companionSrc?: string;
  className?: string;
}

/** Container-scaled prompt heading that names the ChoiceShell radiogroup via aria-labelledby. */
export function ChoiceShellPrompt({
  id,
  children,
  showCompanion = false,
  companionSrc = "/assets/cloud-coach/icon.svg",
  className,
}: ChoiceShellPromptProps): React.JSX.Element {
  return (
    <div
      className={cn(
        styles.promptHeader,
        showCompanion && styles.promptHeaderWithCompanion,
        className,
      )}
    >
      {showCompanion && (
        <span className={styles.companion} aria-hidden="true">
          <img src={companionSrc} alt="" className={styles.companionImg} />
        </span>
      )}
      <div id={id} className={styles.prompt}>
        {children}
      </div>
    </div>
  );
}
