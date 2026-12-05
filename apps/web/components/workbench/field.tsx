import { type ComponentProps, type ReactNode, useId } from "react";
import { Icon, type IconName, PixelIcon } from "./icons";
import "../pixel/pixel.css";
import "./workbench.css";

type FieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
  lead?: IconName | undefined;
  trail?: ReactNode | undefined;
  error?: string | undefined;
};

/** Field (Figma 394:102): Default, Focus and Error states. */
export function Field({
  label,
  lead,
  trail,
  error,
  "aria-describedby": describedBy,
  ...props
}: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="wb-field" data-invalid={error ? "" : undefined}>
      <label className="wb-field-label" htmlFor={id}>
        {label}
      </label>
      <div className="wb-field-box">
        {lead ? <Icon name={lead} size={16} /> : null}
        <input
          {...props}
          id={id}
          className="wb-field-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [describedBy, error ? errorId : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        {trail === undefined ? null : (
          <span className="wb-field-trail">{trail}</span>
        )}
      </div>
      {error ? (
        <p className="wb-field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

type AreaProps = Omit<ComponentProps<"textarea">, "id" | "value"> & {
  label: string;
  value: string;
  error?: string | undefined;
};

/** Area (Figma 394:115). With maxLength it shows the live count. */
export function Area({
  label,
  value,
  error,
  maxLength,
  rows = 2,
  "aria-describedby": describedBy,
  ...props
}: AreaProps) {
  const id = useId();
  const counterId = `${id}-count`;
  // An empty area showing a placeholder has nothing of its own to count.
  const counted =
    maxLength !== undefined && !(value === "" && props.placeholder);
  const errorId = `${id}-error`;
  return (
    <div className="wb-field" data-invalid={error ? "" : undefined}>
      <label className="wb-field-label" htmlFor={id}>
        {label}
      </label>
      <div className="wb-field-box" data-multiline="">
        <textarea
          {...props}
          id={id}
          rows={rows}
          value={value}
          maxLength={maxLength}
          className="wb-field-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [
              describedBy,
              counted ? counterId : undefined,
              error ? errorId : undefined,
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
        />
        {counted ? (
          <span className="wb-field-counter" id={counterId}>
            {value.length}/{maxLength}
          </span>
        ) : null}
      </div>
      {error ? (
        <p className="wb-field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

type SelectProps = Omit<ComponentProps<"select">, "id" | "multiple"> & {
  label: string;
  /** Keeps the label for screen readers only, for a compact select in a
      toolbar. */
  hideLabel?: boolean | undefined;
  error?: string | undefined;
};

/** Select: the Field box around a native select, with a pixel chevron. The
    browser's own list keeps keyboard, touch and screen reader behavior. */
export function Select({
  label,
  hideLabel = false,
  error,
  className,
  children,
  "aria-describedby": describedBy,
  ...props
}: SelectProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div
      className={["wb-field", className].filter(Boolean).join(" ")}
      data-invalid={error ? "" : undefined}
    >
      <label
        className={hideLabel ? "wb-visually-hidden" : "wb-field-label"}
        htmlFor={id}
      >
        {label}
      </label>
      <div className="wb-field-box wb-select">
        <select
          {...props}
          id={id}
          className="wb-field-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [describedBy, error ? errorId : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
        >
          {children}
        </select>
        <PixelIcon name="chevron-down" size={16} />
      </div>
      {error ? (
        <p className="wb-field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
