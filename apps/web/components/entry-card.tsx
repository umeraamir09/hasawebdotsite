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
import { type ReactNode, useState } from "react";
import { IconButton } from "./workbench";

export type EntryCardItem = {
  id: string;
  summary: string;
  expanded: boolean;
  onToggle(): void;
  body: ReactNode;
  actions?: ReactNode;
  extra?: Record<string, string>;
};

// One list for the entries themselves. The handle and the move buttons sit on
// the card, so there is no separate order widget.
export function EntryList({
  label,
  items,
  disabled,
  onMove,
}: {
  label: string;
  items: EntryCardItem[];
  disabled: boolean;
  onMove(id: string, targetId: string): void;
}) {
  const [announcement, setAnnouncement] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      scrollBehavior: "auto",
    }),
  );
  function move(id: string, targetId: string) {
    if (disabled || id === targetId) return;
    const index = items.findIndex((item) => item.id === targetId);
    const item = items.find((entry) => entry.id === id);
    if (!item || index < 0) return;
    onMove(id, targetId);
    setAnnouncement(
      `${item.summary} moved to position ${index + 1} of ${items.length}.`,
    );
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over) move(String(active.id), String(over.id));
      }}
    >
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <ol className="entry-list" aria-label={label}>
          {items.map((item, index) => (
            <EntryCard
              key={item.id}
              item={item}
              disabled={disabled}
              up={items[index - 1]?.id}
              down={items[index + 1]?.id}
              onMove={move}
            />
          ))}
        </ol>
      </SortableContext>
      <p role="status" className="wb-visually-hidden">
        {announcement}
      </p>
    </DndContext>
  );
}

function EntryCard({
  item,
  disabled,
  up,
  down,
  onMove,
}: {
  item: EntryCardItem;
  disabled: boolean;
  up: string | undefined;
  down: string | undefined;
  onMove(id: string, targetId: string): void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
  } = useSortable({ id: item.id, disabled, transition: null });
  return (
    <li
      ref={setNodeRef}
      className="entry-card"
      data-order-id={item.id}
      data-expanded={item.expanded ? "true" : "false"}
      {...item.extra}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="entry-card-bar">
        <IconButton
          ref={setActivatorNodeRef}
          icon="grip"
          label={`Drag ${item.summary}`}
          disabled={disabled}
          {...attributes}
          {...listeners}
        />
        <button
          type="button"
          className="entry-card-summary"
          aria-expanded={item.expanded}
          onClick={item.onToggle}
        >
          {item.summary}
        </button>
        <IconButton
          icon="arrow-up"
          label={`Move ${item.summary} up`}
          disabled={disabled || !up}
          onClick={() => up && onMove(item.id, up)}
        />
        <IconButton
          icon="arrow-down"
          label={`Move ${item.summary} down`}
          disabled={disabled || !down}
          onClick={() => down && onMove(item.id, down)}
        />
        {item.actions}
      </div>
      {item.expanded ? (
        <div className="entry-card-body">{item.body}</div>
      ) : null}
    </li>
  );
}
