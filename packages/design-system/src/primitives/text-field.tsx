/**
 * TextField (SPEC-029 SG-UI-021..023; SPEC-025 SG-ERR-020..022, SG-ERR-028). It never loses typed text: the
 * text is the field's own state (see use-draft.ts), there is no hard `maxLength` that could cut a paste, and an
 * error is shown beside the text, never instead of it. Over the soft limit the field shows the count and keeps
 * every character. The label is visible and is the field's accessible name; errors are an icon plus words.
 */
import { forwardRef, useImperativeHandle, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Icon } from '../icon/icon';
import { useTheme } from '../theme/theme-provider';
import { MIN_TARGET, RADIUS, SPACE } from '../tokens/space';
import { TYPE_SCALE } from '../tokens/type';
import { Text, typeStyle } from './text';
import { useDraft, type DraftBinding } from './use-draft';

export interface TextFieldProps {
  readonly label: string;
  readonly initialValue?: string;
  readonly onChangeText?: (text: string) => void;
  readonly placeholder?: string;
  /** Help under the field; replaced visually (not in the name) by an error while one is shown. */
  readonly hint?: string;
  /** Plain words from the error-copy catalogue; null or undefined for none. */
  readonly error?: string | null;
  /** Show a count from `countFrom` characters and mark it above the soft limit; nothing is ever cut. */
  readonly softLimit?: number;
  readonly countFrom?: number;
  readonly formatCount?: (count: number, limit: number) => string;
  readonly multiline?: boolean;
  readonly draft?: DraftBinding;
  readonly onSubmitEditing?: () => void;
  readonly testID?: string;
}

export interface TextFieldHandle {
  readonly focus: () => void;
  /** Discard the text and its draft: only for the caller's commit (SPEC-025 SG-ERR-024). */
  readonly clear: () => void;
  /** Save the draft now (e.g. before navigating). */
  readonly flush: () => void;
  readonly value: () => string;
}

/** Edge colour and width: a problem outranks focus, focus outranks rest. */
function edgeFor(
  c: {
    readonly feedback: { readonly problem: string };
    readonly line: { readonly focus: string; readonly control: string };
  },
  hasError: boolean,
  focused: boolean,
): { readonly borderColor: string; readonly borderWidth: number } {
  if (hasError) return { borderColor: c.feedback.problem, borderWidth: 2 };
  if (focused) return { borderColor: c.line.focus, borderWidth: 2 };
  return { borderColor: c.line.control, borderWidth: 1 };
}

/** The error (or else the hint) is read after the label; an empty object when there is neither. */
function hintProps(error: string | null, hint: string | undefined): { accessibilityHint?: string } {
  const h = error ?? hint;
  return h === undefined ? {} : { accessibilityHint: h };
}

const defaultCount = (n: number, limit: number): string =>
  `${n.toLocaleString()} / ${limit.toLocaleString()}`;

function Counter({ count, props }: { readonly count: number; readonly props: TextFieldProps }) {
  const { softLimit, countFrom, formatCount = defaultCount } = props;
  if (softLimit === undefined || count < (countFrom ?? Math.floor(softLimit * 0.875))) return null;
  return (
    <Text variant="tabular" tone={count > softLimit ? 'problem' : 'secondary'}>
      {formatCount(count, softLimit)}
    </Text>
  );
}

function Message({ error, hint }: { readonly error: string | null; readonly hint: string | undefined }) {
  if (error !== null) {
    return (
      <View style={styles.message} accessibilityLiveRegion="polite">
        <Icon name="info" size={16} tone="problem" />
        <Text variant="body" tone="problem" style={styles.messageText}>
          {error}
        </Text>
      </View>
    );
  }
  if (hint === undefined) return null;
  return (
    <Text variant="caption" tone="secondary" decorative>
      {hint}
    </Text>
  );
}

export const TextField = forwardRef<TextFieldHandle, TextFieldProps>(function TextField(props, ref) {
  const { label, initialValue = '', onChangeText, placeholder, hint, multiline = false, testID } = props;
  const theme = useTheme();
  const c = theme.color;
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const { text, change, flush, clear } = useDraft(props.draft, initialValue);
  const error = props.error ?? null;
  useImperativeHandle(ref, () => ({ focus: () => input.current?.focus(), clear, flush, value: () => text }), [
    clear,
    flush,
    text,
  ]);
  return (
    <View style={styles.root}>
      <Text variant="label" tone="secondary" decorative>
        {label}
      </Text>
      <TextInput
        ref={input}
        accessibilityLabel={label}
        {...hintProps(error, hint)}
        allowFontScaling
        maxFontSizeMultiplier={TYPE_SCALE.body.maxScale}
        multiline={multiline}
        onBlur={() => {
          setFocused(false);
          flush();
        }}
        onChangeText={(t) => {
          change(t);
          onChangeText?.(t);
        }}
        onFocus={() => {
          setFocused(true);
        }}
        {...(props.onSubmitEditing === undefined ? {} : { onSubmitEditing: props.onSubmitEditing })}
        {...(placeholder === undefined ? {} : { placeholder })}
        placeholderTextColor={c.text.tertiary}
        selectionColor={c.accent.primary}
        style={[
          typeStyle('body', theme.fontsLoaded),
          styles.input,
          multiline ? styles.multiline : null,
          edgeFor(c, error !== null, focused),
          { backgroundColor: c.surface.sunken, color: c.text.primary },
        ]}
        testID={testID}
        value={text}
      />
      <View style={styles.footer}>
        <View style={styles.messageSlot}>
          <Message error={error} hint={hint} />
        </View>
        <Counter count={text.length} props={props} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: SPACE.xs },
  input: {
    borderRadius: RADIUS.control,
    minHeight: MIN_TARGET,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
  },
  multiline: { minHeight: MIN_TARGET * 2, textAlignVertical: 'top' },
  footer: { flexDirection: 'row', gap: SPACE.sm, justifyContent: 'space-between' },
  messageSlot: { flex: 1 },
  message: { alignItems: 'center', flexDirection: 'row', gap: SPACE.xs },
  messageText: { flex: 1 },
});
