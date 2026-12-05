import type { ChangeEvent, ComponentProps, ReactNode } from "react";
import { Glyph, type GlyphName, PixelIcon } from "./icons";
import "../pixel/pixel.css";
import "./workbench.css";

type ButtonProps = ComponentProps<"button"> & {
  kind?: "primary" | "accent" | "secondary" | "outline" | "ghost" | "danger";
  size?: "m" | "s";
  icon?: GlyphName | undefined;
  /** Spins a loader in place of the icon and disables the button. */
  loading?: boolean | undefined;
};

/** Button (Figma 607:419). */
export function Button({
  kind = "secondary",
  size = "m",
  icon,
  loading = false,
  type = "button",
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const glyph = loading ? "loader" : icon;
  return (
    <button
      {...props}
      type={type}
      className={join("wb-button", className)}
      data-kind={kind}
      data-size={size}
      data-loading={loading ? "" : undefined}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
    >
      {glyph ? <Glyph name={glyph} size={size === "s" ? 14 : 16} /> : null}
      {children}
    </button>
  );
}

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  icon: GlyphName;
  /** The accessible name; the button shows only the icon. */
  label: string;
  kind?:
    | "ghost"
    | "secondary"
    | "soft"
    | "primary"
    | "accent"
    | "outline"
    | "raised";
  /** Spins a loader in place of the icon and disables the button. */
  loading?: boolean | undefined;
};

/** IconButton (Figma 607:526). "raised" is the outline kind. */
export function IconButton({
  icon,
  label,
  kind = "ghost",
  loading = false,
  type = "button",
  className,
  disabled,
  ...props
}: IconButtonProps) {
  return (
    <button
      {...props}
      type={type}
      aria-label={label}
      className={join("wb-icon-button", className)}
      data-kind={kind}
      data-loading={loading ? "" : undefined}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
    >
      <Glyph name={loading ? "loader" : icon} size={20} />
    </button>
  );
}

type ToggleProps = Omit<
  ComponentProps<"button">,
  "onChange" | "children" | "role"
> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

/** Toggle (Figma 609:493). Name it with aria-label or aria-labelledby. */
export function Toggle({
  checked,
  onCheckedChange,
  className,
  onClick,
  ...props
}: ToggleProps) {
  return (
    <button
      {...props}
      type="button"
      role="switch"
      aria-checked={checked}
      className={join("wb-toggle", className)}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onCheckedChange(!checked);
      }}
    />
  );
}

type CheckboxProps = Omit<
  ComponentProps<"input">,
  "type" | "onChange" | "children"
> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** The visible label. Without it, name the box with aria-label. */
  children?: ReactNode;
};

/** Checkbox (Figma 609:452). A native checkbox sits over the drawn box at
    full size, so clicks, keyboard and form semantics stay the browser's. */
export function Checkbox({
  checked,
  onCheckedChange,
  className,
  children,
  ...props
}: CheckboxProps) {
  const change = (event: ChangeEvent<HTMLInputElement>) =>
    onCheckedChange(event.target.checked);
  const mark = (
    <span className="wb-checkbox-mark" aria-hidden="true">
      {checked ? <PixelIcon name="check" size={18} /> : null}
    </span>
  );
  return children === undefined ? (
    <span className={join("wb-checkbox", className)}>
      <span className="wb-checkbox-box">
        <input {...props} type="checkbox" checked={checked} onChange={change} />
        {mark}
      </span>
    </span>
  ) : (
    <label className={join("wb-checkbox", className)}>
      <span className="wb-checkbox-box">
        <input {...props} type="checkbox" checked={checked} onChange={change} />
        {mark}
      </span>
      <span className="wb-checkbox-label">{children}</span>
    </label>
  );
}

type ChipProps = {
  label: string;
  onRemove?: (() => void) | undefined;
  removeLabel?: string | undefined;
};

/** Chip (Figma 609:515). */
export function Chip({ label, onRemove, removeLabel }: ChipProps) {
  return (
    <span className="wb-chip">
      {label}
      {onRemove ? (
        <button
          type="button"
          className="wb-chip-remove"
          aria-label={removeLabel ?? `Remove ${label}`}
          onClick={onRemove}
        >
          <PixelIcon name="x" size={16} />
        </button>
      ) : null}
    </span>
  );
}

type FilterChipProps = Omit<ComponentProps<"button">, "aria-pressed"> & {
  selected: boolean;
};

/** FilterChip (Figma 609:515): a selected chip is lime and shows a check. */
export function FilterChip({
  selected,
  type = "button",
  className,
  children,
  ...props
}: FilterChipProps) {
  return (
    <button
      {...props}
      type={type}
      aria-pressed={selected}
      className={join("wb-filter-chip", className)}
    >
      {selected ? <PixelIcon name="check" size={16} /> : null}
      {children}
    </button>
  );
}

/** StatusPill (Figma 611:434). The label states the status in words. */
export function StatusPill({
  status,
  children,
}: {
  status: "live" | "draft" | "issue" | "pending";
  children: ReactNode;
}) {
  return (
    <span className="wb-status" data-status={status}>
      {children}
    </span>
  );
}

type SectionRowProps = Omit<ComponentProps<"button">, "children"> & {
  name: string;
  /** The line icon shown when the row has no sprite. */
  icon: GlyphName;
  /** A section sprite (a pixel-town image URL) shown in place of the icon. */
  sprite?: string | undefined;
  meta?: ReactNode | undefined;
  selected?: boolean | undefined;
  /** The row is being dragged: it lifts on a hard shadow. */
  dragging?: boolean | undefined;
  /** The mark at the end of the row; the eye is decoration, not a control. */
  trail?: "chevron" | "eye" | "eye-off" | undefined;
  /** Shows the issue dot; the text is read by assistive technology. */
  issueLabel?: string | undefined;
};

/** SectionRow (Figma 611:538). */
export function SectionRow({
  name,
  icon,
  sprite,
  meta,
  selected = false,
  dragging = false,
  trail = "chevron",
  issueLabel,
  type = "button",
  className,
  ...props
}: SectionRowProps) {
  return (
    <button
      {...props}
      type={type}
      aria-current={selected ? "true" : undefined}
      data-dragging={dragging ? "" : undefined}
      className={join("wb-section-row", className)}
    >
      <span className="wb-section-row-grip">
        <PixelIcon name="grip" size={16} />
      </span>
      {sprite ? (
        // biome-ignore lint/performance/noImgElement: A fixed 32 px pixel sprite from public/landing/town.
        <img
          className="wb-section-row-sprite"
          src={sprite}
          alt=""
          width={32}
          height={32}
        />
      ) : (
        <span className="wb-section-row-tile">
          <Glyph name={icon} size={18} />
        </span>
      )}
      <span className="wb-section-row-name">{name}</span>
      {meta === undefined ? null : (
        <span className="wb-section-row-meta">{meta}</span>
      )}
      {issueLabel ? (
        <span className="wb-section-row-issue">
          <span className="wb-visually-hidden">{issueLabel}</span>
        </span>
      ) : null}
      {trail === "eye" ? (
        <PixelIcon name="eye" size={16} />
      ) : trail === "eye-off" ? (
        <Glyph name="eye-off" size={16} />
      ) : (
        <PixelIcon name="chevron-right" size={16} />
      )}
    </button>
  );
}

function join(...names: (string | undefined)[]) {
  return names.filter(Boolean).join(" ");
}
