import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const directory = fileURLToPath(new URL("../migrations", import.meta.url));
const TARGET = "0026_logo_asset_kind.sql";
const sql = (file: string) =>
  readFileSync(`${directory}/${file}`, "utf8").replaceAll(
    "--> statement-breakpoint",
    "",
  );
const KINDS = [
  "avatar",
  "banner",
  "face",
  "project",
  "case_study",
  "resume",
  "og",
];

function database() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = on");
  for (const file of readdirSync(directory)
    .filter((name) => name.endsWith(".sql") && name < TARGET)
    .sort())
    db.exec(sql(file));
  db.prepare(
    "INSERT INTO user (id,name,email,email_verified,created_at,updated_at) VALUES ('u','u','u@example.test',1,0,0)",
  ).run();
  db.prepare(
    "INSERT INTO portfolio (id,user_id,draft,draft_rev,draft_validation_version,setup_progress,created_at,updated_at) VALUES ('p','u','{}',0,2,'{\"schemaVersion\":1,\"step\":\"address\"}',0,0)",
  ).run();
  return db;
}
const insert = (db: DatabaseSync, id: string, kind: string) =>
  db
    .prepare(
      "INSERT INTO asset (id,portfolio_id,kind,content_type,bytes,status,created_at,updated_at) VALUES (?,'p',?,'image/png',10,'ready',5,6)",
    )
    .run(id, kind);
const columns = (db: DatabaseSync) =>
  (
    db.prepare("PRAGMA table_info(asset)").all() as {
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
    }[]
  ).map(({ name, type, notnull, dflt_value }) => [
    name,
    type,
    notnull,
    dflt_value,
  ]);

describe("migration 0026: logo asset kind", () => {
  it("keeps every column and row of the asset table", () => {
    const db = database();
    for (const kind of KINDS) insert(db, `asset-${kind}`, kind);
    const before = {
      columns: columns(db),
      rows: db.prepare("SELECT * FROM asset ORDER BY id").all(),
    };
    db.exec(sql(TARGET));
    expect(columns(db)).toEqual(before.columns);
    expect(db.prepare("SELECT * FROM asset ORDER BY id").all()).toEqual(
      before.rows,
    );
  });

  it("accepts the logo kind and still rejects an unknown kind", () => {
    const db = database();
    expect(() => insert(db, "early", "logo")).toThrow(/asset_kind|CHECK/);
    db.exec(sql(TARGET));
    insert(db, "logo-1", "logo");
    expect(() => insert(db, "other", "banner2")).toThrow(/asset_kind|CHECK/);
    expect(() =>
      db
        .prepare(
          "INSERT INTO asset (id,portfolio_id,kind,content_type,bytes,status,created_at,updated_at) VALUES ('x','p','logo','image/svg+xml',-1,'ready',0,0)",
        )
        .run(),
    ).toThrow(/asset_dimensions|CHECK/);
  });

  it("keeps the indexes and the cascade from the portfolio", () => {
    const db = database();
    insert(db, "kept", "project");
    db.exec(sql(TARGET));
    const indexes = (
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='asset' AND name NOT LIKE 'sqlite_%'",
        )
        .all() as { name: string }[]
    )
      .map((row) => row.name)
      .sort();
    expect(indexes).toEqual(["asset_collection_idx", "asset_portfolio_idx"]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    db.prepare("DELETE FROM portfolio WHERE id='p'").run();
    expect(db.prepare("SELECT count(*) AS n FROM asset").get()).toEqual({
      n: 0,
    });
  });
});
