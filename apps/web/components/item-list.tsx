"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useFlip } from "./use-flip";
import { Glyph, IconButton, Menu, MenuItem } from "./workbench";
import "./item-list.css";

export type ListItem = {
  id: string;
  /** The title, and the name in "Move … up", "Drag …" and the menu. */
  label: string;
  /** A short note after the title, such as a count. */
  detail?: string;
  /** A sprite or logo before the title. */
  lead?: ReactNode;
  /** Data attributes for the row, such as `data-skill-id`. */
  attributes?: Record<`data-${string}`, string>;
  /** The Remove menu item's name, such as "Remove skill". */
  removeLabel: string;
  onRemove(): void;
  /** Shows a checkbox on the row for bulk actions. */
  select?: { selected: boolean; onChange(selected: boolean): void };
  /** The item's fields, shown while the row is open. */
  children: ReactNode;
};

const OPEN_LIMIT = 3;

// A list of collapsible rows (grip, lead, title, chevron, menu). Lists of
// more than OPEN_LIMIT rows start closed; a row added after the list mounts
// opens so its fields can take focus. Bodies stay mounted while closed so an upload inside keeps going.
export function ItemList({
  label,
  items,
  disabled,
  open: forced,
  autoOpen = true,
  onMove,
}: {
  label: string;
  items: ListItem[];
  disabled: boolean;
  /** A row to open, such as the target of a publication correction. */
  open?: string | null | undefined;
  /** False keeps every row closed until the owner opens it. */
  autoOpen?: boolean;
  onMove(id: string, targetId: string): void;
}) {
  const [announcement, setAnnouncement] = useState("");
  const list = useRef<HTMLOListElement>(null);
  const dragged = useRef(false);
  useFlip(list, items.map((item) => item.id).join(" "), dragged);
  const known = useRef<Set<string> | null>(null);
  known.current ??= new Set(items.map((item) => item.id));
  // A short list opens whole; a long one starts closed so it stays scannable.
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        autoOpen && items.length <= OPEN_LIMIT
          ? items.map((item) => item.id)
          : forced
            ? [forced]
            : [],
      ),
  );
  const ids = items.map((item) => item.id).join(" ");
  // biome-ignore lint/correctness/useExhaustiveDependencies: ids stands for items.
  useLayoutEffect(() => {
    const seen = known.current;
    if (!seen) return;
    const added = items.filter((item) => !seen.has(item.id));
    if (!added.length) return;
    for (const item of added) seen.add(item.id);
    if (!autoOpen) return;
    setOpen((current) => new Set([...current, ...added.map((i) => i.id)]));
  }, [ids]);
  useEffect(() => {
    if (forced) setOpen((current) => new Set([...current, forced]));
  }, [forced]);
  const toggle = (id: string, next: boolean) =>
    setOpen((current) => {
      const copy = new Set(current);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      scrollBehavior: "auto",
    }),
  );
  function move(id: string, targetId: string) {
    if (disabled) return;
    const index = items.findIndex((item) => item.id === targetId);
    const item = items.find((item) => item.id === id);
    if (!item || index < 0) return;
    onMove(id, targetId);
    setAnnouncement(
      `${item.label} moved to position ${index + 1} of ${items.length}.`,
    );
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over && over.id !== active.id) {
          dragged.current = true;
          move(String(active.id), String(over.id));
        }
      }}
    >
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        <ol className="item-list" aria-label={label} ref={list}>
          {items.map((item, index) => (
            <Row
              key={item.id}
              item={item}
              disabled={disabled}
              open={open.has(item.id)}
              onToggle={(next) => toggle(item.id, next)}
              up={items[index - 1]?.id}
              down={items[index + 1]?.id}
              onMove={move}
            />
          ))}
        </ol>
      </SortableContext>
      <p role="status" className="item-list-status">
        {announcement}
      </p>
    </DndContext>
  );
}

function Row({
  item,
  disabled,
  open,
  onToggle,
  up,
  down,
  onMove,
}: {
  item: ListItem;
  disabled: boolean;
  open: boolean;
  onToggle(open: boolean): void;
  up: string | undefined;
  down: string | undefined;
  onMove(id: string, targetId: string): void;
}) {
  const body = useId();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled, transition: null });
  return (
    <li
      ref={setNodeRef}
      {...item.attributes}
      className="item-list-row"
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-order-id={item.id}
      data-open={open ? "" : undefined}
      data-dragging={isDragging ? "" : undefined}
    >
      <div className="item-list-head">
        {item.select && (
          <input
            type="checkbox"
            className="item-list-check"
            aria-label={`Select ${item.label}`}
            checked={item.select.selected}
            disabled={disabled}
            onChange={(event) => item.select?.onChange(event.target.checked)}
          />
        )}
        <button
          type="button"
          className="item-list-grip"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag ${item.label}`}
          disabled={disabled}
        >
          <Glyph name="grip" size={16} />
        </button>
        <button
          type="button"
          className="item-list-title"
          aria-expanded={open}
          aria-controls={body}
          onClick={() => onToggle(!open)}
        >
          {item.lead ? (
            <span className="item-list-lead" aria-hidden="true">
              {item.lead}
            </span>
          ) : null}
          <span className="item-list-label">{item.label}</span>
          {item.detail ? (
            <span className="item-list-detail">{item.detail}</span>
          ) : null}
          <Glyph name="chevron-down" size={16} />
        </button>
        <Menu
          label={`${item.label} actions`}
          trigger={(props) => (
            <IconButton
              {...props}
              icon="more"
              label={`${item.label} actions`}
              disabled={disabled}
            />
          )}
        >
          <MenuItem
            icon="arrow-up"
            aria-label={`Move ${item.label} up`}
            disabled={disabled || !up}
            onSelect={() => up && onMove(item.id, up)}
          >
            Move up
          </MenuItem>
          <MenuItem
            icon="arrow-down"
            aria-label={`Move ${item.label} down`}
            disabled={disabled || !down}
            onSelect={() => down && onMove(item.id, down)}
          >
            Move down
          </MenuItem>
          <MenuItem
            icon="trash"
            danger
            disabled={disabled}
            onSelect={() => {
              onToggle(true);
              item.onRemove();
            }}
          >
            {item.removeLabel}
          </MenuItem>
        </Menu>
      </div>
      <div id={body} className="item-list-body" hidden={!open}>
        {item.children}
      </div>
    </li>
  );
}
