import { cls } from '@fluxio/core/html/cls';
import { useState } from 'preact/hooks';
import { EyeIcon, EyeOffIcon, UploadIcon, XIcon } from 'lucide-preact';
import { useMemo, useEffect } from 'preact/hooks';
import { jsonParse, jsonStringify } from '@fluxio/core/string/json';
import { toFloat, toInt } from '@fluxio/core/cast/toNumber';
import { toString } from '@fluxio/core/cast/toString';
import { toBoolean } from '@fluxio/core/cast/toBoolean';
import { isFile } from '@fluxio/core/check/isFileOrBlob';
import { flux, type Flux } from '@fluxio/core/flux/Flux';
import { useFlux } from '../hooks/useFlux';
import { comp, type Comp } from '../utils/comp';
import { type ElProps } from './types';
import { debounce } from '@fluxio/core/async/debounce';
import { toVoid } from '@fluxio/core/cast/toVoid';
import { getInputValue } from '@fluxio/core/html/getInputValue';
import { SelectInput } from './SelectInput';
import { stopEvent } from '@fluxio/core/html';
import { logger } from '@fluxio/core/logger';
import { useConstant } from '../hooks';
import { defer } from '@fluxio/core/async';
import { FieldPad, type NumberOptions } from './FieldPad';
import './Field.css';

const log = logger('Field');

export type InputType =
  | 'select'
  | 'text'
  | 'multiline'
  | 'password'
  | 'email'
  | 'int'
  | 'float'
  | 'json'
  | 'checkbox'
  | 'toggle'
  | 'color'
  | 'date'
  | 'datetime'
  | 'time'
  | 'month'
  | 'week'
  | 'file';

export interface FluxInputOptions<T extends InputType | undefined = undefined> {
  delay?: number;
  type?: T;
}

// file : le File passe tel quel
const valueToRaw = (value: any, type: InputType): string =>
  type === 'file' ? value
  : type === 'json' ? jsonStringify(value)
  : toString(value);

const rawToValue = (raw: string, type: InputType): any =>
  type === 'file' ? raw
  : type === 'int' ? toInt(raw)
  : type === 'float' ? toFloat(raw)
  : type === 'checkbox' || type === 'toggle' ?
    raw === '' ?
      null
    : toBoolean(raw)
  : type === 'json' ? jsonParse(raw)
  : raw;

const useFluxInput = (type: InputType, v$: Flux<any>, delay = 200) => {
  const raw$ = useMemo(() => flux(valueToRaw(v$.get(), type)), [v$]);

  const last = useConstant(() => [null] as [any]);

  useEffect(() => {
    raw$.set(valueToRaw(v$.get(), type));
    return v$.on((value) => {
      if (value === last[0]) return;
      raw$.set(valueToRaw(value, type));
    });
  }, [v$, raw$, type]);

  useEffect(
    () =>
      raw$.debounce(delay).on((raw) => {
        v$.set((last[0] = rawToValue(raw, type)));
      }),
    [raw$, v$],
  );

  const value = useFlux(raw$);
  log.d('render', name, type, value);

  const onValue = (value: any) => raw$.set(value);

  return {
    type,
    value,
    onValue,
  };
};

interface InputProps {
  type?: InputType;
  placeholder?: string;
  items?: [any, Comp][];
  // string => bordure rouge + message sous le champ ; true => bordure rouge seule
  error?: string | boolean;
  icon?: Comp;
  prefix?: Comp;
  suffix?: Comp;
  onChange?: (e: Event) => void;
  onInput?: (e: Event) => void;
  onValue?: (value: any, e?: Event) => void;
  onOpen?: () => void;
  value?: any;
  name?: string;
  readonly?: boolean;
  required?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  sm?: boolean;
  xs?: boolean;
  // int / float : joystick (glisser, molette) et ↑ / ↓, sans delay — voir NumberOptions
  number?: boolean | NumberOptions;
  // file : types acceptés par le sélecteur, ex : 'image/*,.svg'
  accept?: string;
}

interface FieldInputProps extends InputProps {
  class?: string;
  label?: Comp;
  help?: string;
  delay?: number;
  row?: boolean;
}

const PasswordInput = (props: ElProps['input']) => {
  const [showPassword, setShowPassword] = useState(false);
  const Icon = showPassword ? EyeOffIcon : EyeIcon;
  return (
    <>
      <input class="PasswordInput" {...props} type={showPassword ? 'text' : 'password'} />
      <button
        type="button"
        class="PasswordToggleBtn"
        onClick={(e) => {
          stopEvent(e);
          setShowPassword((v) => !v);
        }}
      >
        <Icon class="PasswordToggleIcon" />
      </button>
    </>
  );
};

interface CheckboxInputProps extends InputProps {
  onValue?: (value: any, e?: Event) => void;
}

const CheckboxInput = ({
  error,
  icon,
  prefix,
  suffix,
  type,
  value,
  onChange,
  onInput,
  onValue,
  sm,
  xs,
  ...iProps
}: CheckboxInputProps) => {
  log.d('CheckboxInput render', { value, iProps });
  const handleClick = (e: Event) => {
    stopEvent(e);
    defer(() => {
      const el = e.target as HTMLInputElement;
      const prev = el.checked;
      const next = !prev;
      console.debug('CheckboxInput handleClick', prev, next, el, e);
      el.checked = next;
      // el.indeterminate = false;
      // indeterminate={isEmpty(value)}
      if (onValue) onValue(next, e);
    });
  };

  console.debug('CheckboxInput render', value); // {...iProps}

  return (
    <label class={cls('CheckboxLabel', error && 'input-error')}>
      {icon && comp(icon, { class: 'CheckboxIcon' })}
      {prefix && <span class="CheckboxPrefix">{comp(prefix)}</span>}
      <input
        {...iProps}
        type="checkbox"
        class={cls('CheckboxInput', type === 'toggle' && 'CheckboxInput-toggle')}
        checked={toBoolean(value)}
        indeterminate={false}
        onClick={handleClick}
      />
      {suffix && <span class="CheckboxSuffix">{comp(suffix)}</span>}
    </label>
  );
};

/** Valeur `File | undefined` : clic ou glisser-déposer pour importer, ✕ pour retirer. */
const FileInput = ({
  error,
  icon,
  prefix,
  suffix,
  sm,
  xs,
  value,
  onValue,
  accept,
  placeholder,
  disabled,
}: InputProps) => {
  const [over, setOver] = useState(false);
  const file = isFile(value) ? value : undefined;
  const pick = (f?: File) => f && onValue?.(f);
  return (
    <label
      class={cls(
        'FieldInput FieldFile',
        sm && 'input-sm',
        xs && 'input-xs',
        error && 'input-error',
        over && 'FieldFile-over',
      )}
      onDragOver={(e) => {
        stopEvent(e);
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
      onDrop={(e) => {
        stopEvent(e);
        setOver(false);
        if (!disabled) pick(e.dataTransfer?.files[0]);
      }}
    >
      {comp(icon || UploadIcon, { class: 'FieldIcon' })}
      {prefix && <span class="FieldPrefix">{comp(prefix)}</span>}
      <span class={cls('FieldFileName', !file && 'FieldFileName-empty')}>
        {file ? file.name : placeholder || 'Importer…'}
      </span>
      <input
        type="file"
        class="hidden"
        accept={accept}
        disabled={disabled}
        onChange={(e) => {
          pick(e.currentTarget.files?.[0]);
          e.currentTarget.value = '';
        }}
      />
      {suffix && <span class="FieldSuffix">{comp(suffix)}</span>}
      {file && !disabled && (
        <button
          type="button"
          class="FieldFileClear"
          title="Retirer"
          onClick={(e) => {
            stopEvent(e);
            onValue?.(undefined);
          }}
        >
          <XIcon class="FieldFileClearIcon" />
        </button>
      )}
    </label>
  );
};

// const hasPickerList = ['date', 'datetime', 'time', 'month', 'week'];
// const hasPickerMap = by(hasPickerList, toMe, toTrue);
// const hasPicker = (type?: string) => (type && hasPickerMap[type]) || false;

const handleLabelClick = (e: MouseEvent) => {
  console.debug('handleLabelClick', e);
  const input = (e.currentTarget as HTMLLabelElement).querySelector('input');
  if (!input) return;
  if (!input.showPicker) return;
  input.showPicker();
  stopEvent(e);
};

const TextInput = ({ error, icon, prefix, suffix, type, sm, xs, number, ...iProps }: InputProps) => {
  const inputType = type === 'datetime' ? 'datetime-local' : type || 'text';
  return (
    <label
      class={cls('FieldInput', sm && 'input-sm', xs && 'input-xs', error && 'input-error')}
      onClick={handleLabelClick}
    >
      {icon && comp(icon, { class: 'FieldIcon' })}
      {prefix && <span class="FieldPrefix">{comp(prefix)}</span>}
      {type === 'password' ?
        <PasswordInput {...iProps} />
      : type === 'multiline' ?
        <textarea class="FieldTextarea" {...iProps} />
      : <input class="FieldText" type={inputType} {...iProps} />}
      {suffix && <span class="FieldSuffix">{comp(suffix)}</span>}
      {number && (type === 'int' || type === 'float') && <FieldPad type={type} options={number} />}
    </label>
  );
};

const FieldInput = (props: FieldInputProps) => {
  const { label, help, class: className, row, onValue, delay = 400, value: propValue, required, ...inputProps } = props;
  const { type, error } = inputProps;

  // Pas de delay pour les checkboxes, select, file et champs `number` (interactions instantanées)
  const effectiveDelay =
    type === 'checkbox' || type === 'toggle' || type === 'select' || type === 'file' || props.number ? 0 : delay;

  // Si on a un delay, on gère un état local pour la saisie
  const [localValue, setLocalValue] = useState(propValue);

  log.d('FieldInput', props.name, props.value, localValue);

  // Synchroniser localValue avec propValue quand il change (mais pas pendant la saisie)
  useEffect(() => {
    setLocalValue(propValue);
  }, [propValue]);

  const debouncedOnValue = useMemo(
    () => (onValue && effectiveDelay > 0 ? debounce((value: any) => onValue(value), effectiveDelay) : onValue),
    [onValue, effectiveDelay],
  );

  // Utiliser localValue si on a un delay, sinon propValue
  const displayValue = onValue && effectiveDelay > 0 ? localValue : propValue;
  (inputProps as any).value = displayValue;

  if (debouncedOnValue) {
    const onChange = inputProps.onChange || toVoid;
    const onInput = inputProps.onInput || toVoid;

    inputProps.onChange = (e: Event) => {
      const newValue = getInputValue(e);
      if (effectiveDelay > 0) setLocalValue(newValue);
      onChange(e);
      debouncedOnValue(newValue);
    };
    inputProps.onInput = (e: Event) => {
      const newValue = getInputValue(e);
      if (effectiveDelay > 0) setLocalValue(newValue);
      onInput(e);
      debouncedOnValue(newValue);
    };
  }

  return (
    <label class={cls('Field', `Field-${type || 'text'}`, row && 'Field-row', className)}>
      {label && (
        <div class="FieldLabel">
          <span class="FieldLabelText">
            {comp(label)}
            {required ? ' *' : ''}
          </span>
        </div>
      )}
      {type === 'select' ?
        <SelectInput {...inputProps} onValue={onValue} />
      : type === 'checkbox' || type === 'toggle' ?
        <CheckboxInput {...inputProps} onValue={onValue} />
      : type === 'file' ?
        <FileInput {...inputProps} onValue={onValue} />
      : <TextInput type={type} {...inputProps} />}
      {((typeof error === 'string' && error) || help) && (
        <div class="FieldAlt">
          <span class={error ? 'FieldError' : 'FieldHelp'}>{(typeof error === 'string' && error) || help}</span>
        </div>
      )}
    </label>
  );
};

interface FieldFluxProps extends FieldInputProps {
  v$: Flux;
  delay?: number;
}

const FieldFlux = ({ v$, type, delay, ...rest }: FieldFluxProps) => {
  const inputProps = useFluxInput(type || 'text', v$, rest.number ? 0 : delay);
  log.d('FieldFlux', rest.name, type, inputProps);
  // Le delay est déjà géré par useFluxInput via flux.debounce()
  // On ne passe pas le delay à FieldInput pour éviter un double debounce
  return <FieldInput {...rest} {...inputProps} delay={0} />;
};

export interface FieldProps extends FieldInputProps {
  v$?: Flux;
  delay?: number;
}

export const Field = ({ v$, ...rest }: FieldProps) => (v$ ? <FieldFlux v$={v$} {...rest} /> : <FieldInput {...rest} />);
