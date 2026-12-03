import type { DraftDoc } from "@hasaweb/schema";
import { describe, expect, it } from "vitest";
import {
  emptyHistory,
  forget,
  GROUP_MS,
  HISTORY_LIMIT,
  next,
  record,
  seal,
  take,
} from "./history";

const doc = (n: number) => ({ n }) as unknown as DraftDoc;
const add = (
  history: typeof emptyHistory,
  from: number,
  extra: { key?: string | null; now?: number; turn?: number } = {},
) =>
  record(history, {
    before: doc(from),
    after: doc(from + 1),
    key: extra.key ?? null,
    now: extra.now ?? 0,
    turn: extra.turn ?? from,
  });

describe("draft history", () => {
  it("undoes to the draft before the change and redoes it", () => {
    const history = add(emptyHistory, 0);
    const undone = take(history, "undo");
    expect(undone?.target).toEqual(doc(0));
    expect(next(undone?.history ?? emptyHistory, "undo")).toBeUndefined();
    const redone = take(undone?.history ?? emptyHistory, "redo");
    expect(redone?.target).toEqual(doc(1));
  });
  it("returns null when there is nothing to take", () => {
    expect(take(emptyHistory, "undo")).toBeNull();
    expect(take(emptyHistory, "redo")).toBeNull();
  });
  it("groups typing in one field until it pauses", () => {
    let history = add(emptyHistory, 0, { key: "name", now: 0 });
    history = add(history, 1, { key: "name", now: 400 });
    history = add(history, 2, { key: "name", now: 400 + GROUP_MS - 1 });
    expect(history.past).toHaveLength(1);
    expect(take(history, "undo")?.target).toEqual(doc(0));
    history = add(history, 3, {
      key: "name",
      now: 400 + GROUP_MS - 1 + GROUP_MS,
    });
    expect(history.past).toHaveLength(2);
  });
  it("starts a new step for another field or a blur", () => {
    let history = add(emptyHistory, 0, { key: "name", now: 0 });
    history = add(history, 1, { key: "bio", now: 10 });
    expect(history.past).toHaveLength(2);
    history = seal(add(history, 2, { key: "bio", now: 20 }));
    history = add(history, 3, { key: "bio", now: 30 });
    expect(history.past).toHaveLength(3);
  });
  it("joins changes of one synchronous turn, such as an edit and its sample marker", () => {
    let history = add(emptyHistory, 0, { key: "name", turn: 5 });
    history = add(history, 1, { key: null, turn: 5 });
    expect(history.past).toHaveLength(1);
    expect(take(history, "undo")?.target).toEqual(doc(0));
    expect(history.past[0]?.after).toEqual(doc(2));
  });
  it("does not group unkeyed changes across turns", () => {
    let history = add(emptyHistory, 0, { turn: 1, now: 0 });
    history = add(history, 1, { turn: 2, now: 1 });
    expect(history.past).toHaveLength(2);
  });
  it("ends the redo line when a new change arrives", () => {
    const undone = take(add(emptyHistory, 0), "undo")?.history;
    expect(undone?.future).toHaveLength(1);
    expect(add(undone ?? emptyHistory, 5).future).toHaveLength(0);
  });
  it("keeps the newest steps within the limit", () => {
    let history = emptyHistory;
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) history = add(history, i);
    expect(history.past).toHaveLength(HISTORY_LIMIT);
    expect(history.past[0]?.before).toEqual(doc(20));
  });
  it("forgets a step from either stack", () => {
    const taken = take(add(add(emptyHistory, 0), 1), "undo");
    const id = taken?.step.id ?? 0;
    expect(forget(taken?.history ?? emptyHistory, id).future).toHaveLength(0);
  });
});
