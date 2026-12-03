import "../pixel/pixel.css";
import "./workbench.css";

type ProgressProps = {
  /** Names the bar for assistive technology. */
  label: string;
  /** How many steps are done. */
  value: number;
  /** How many steps there are. */
  max: number;
  /** The spoken value; defaults to "<value> of <max>". */
  valueText?: string | undefined;
};

/**
 * Progress (Figma 611:435): one segment per step. Done steps are ink, the
 * current one is lime inside an ink edge, and the rest are fill.
 */
export function Progress({ label, value, max, valueText }: ProgressProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText ?? `${value} of ${max}`}
      className="wb-progress"
    >
      {Array.from({ length: max }, (_, index) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: The segments are fixed positions that never reorder.
          key={index}
          className="wb-progress-segment"
          data-state={
            index < value ? "done" : index === value ? "current" : undefined
          }
        />
      ))}
    </div>
  );
}
