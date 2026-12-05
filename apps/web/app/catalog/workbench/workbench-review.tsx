"use client";

import { useState } from "react";
import {
  Area,
  Button,
  Checkbox,
  Chip,
  ColorPicker,
  Dialog,
  Field,
  FilterChip,
  IconButton,
  Menu,
  MenuItem,
  MonthField,
  Popover,
  Progress,
  SectionRow,
  SegmentedControl,
  Select,
  StatusPill,
  Toggle,
} from "../../../components/workbench";
import styles from "./page.module.css";

export function WorkbenchReview() {
  return (
    <main className={styles.review}>
      <Board scheme="light" />
      <Board scheme="dark" />
    </main>
  );
}

const FILTERS = ["All", "Animals", "Hands", "Seasonal"];

function Board({ scheme }: { scheme: "light" | "dark" }) {
  const [on, setOn] = useState(true);
  const [bio, setBio] = useState("Designer and developer in Lahore.");
  const [month, setMonth] = useState("2024-05");
  const [mode, setMode] = useState<"light" | "dark" | "system">("system");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState("Projects");
  const [color, setColor] = useState("#285acb");
  const [skills, setSkills] = useState(["TypeScript", "Figma"]);
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <section
      className={`workbench ${styles.board}`}
      data-wb-look="pixel"
      data-wb-scheme={scheme}
      aria-label={scheme === "light" ? "Light" : "Dark"}
    >
      <div className={styles.row}>
        <Button kind="primary" icon="plus">
          Add section
        </Button>
        <Button kind="accent">Publish</Button>
        <Button kind="secondary">Preview</Button>
        <Button kind="outline">Copy link</Button>
        <Button kind="ghost">Cancel</Button>
        <Button kind="danger">Remove</Button>
        <Button kind="primary" size="s">
          Save
        </Button>
        <Button disabled>Publish</Button>
      </div>
      <div className={styles.row}>
        <IconButton icon="plus" label="Add" kind="primary" />
        <IconButton icon="plus" label="Add" kind="accent" />
        <IconButton icon="plus" label="Add" kind="secondary" />
        <IconButton icon="plus" label="Add" kind="outline" />
        <IconButton icon="plus" label="Add" />
        <IconButton icon="plus" label="Add" disabled />
      </div>
      <div className={styles.row}>
        <Toggle aria-label="Face reveal" checked={on} onCheckedChange={setOn} />
        <Toggle
          aria-label="Show location"
          checked={!on}
          onCheckedChange={(next) => setOn(!next)}
        />
        <Checkbox checked={on} onCheckedChange={setOn}>
          I currently work here
        </Checkbox>
        <Checkbox checked={!on} onCheckedChange={(next) => setOn(!next)}>
          Show my email
        </Checkbox>
        <Checkbox checked disabled onCheckedChange={() => {}}>
          Locked
        </Checkbox>
      </div>
      <div className={styles.row}>
        <StatusPill status="live">Live</StatusPill>
        <StatusPill status="pending">Saving</StatusPill>
        <StatusPill status="draft">Draft</StatusPill>
        <StatusPill status="issue">2 issues</StatusPill>
        {skills.map((skill) => (
          <Chip
            key={skill}
            label={skill}
            onRemove={() =>
              setSkills((current) => current.filter((item) => item !== skill))
            }
          />
        ))}
      </div>
      <div className={styles.row}>
        {FILTERS.map((name) => (
          <FilterChip
            key={name}
            selected={filter === name}
            onClick={() => setFilter(name)}
          >
            {name}
          </FilterChip>
        ))}
      </div>
      <div className={styles.fields}>
        <Field label="Address" defaultValue="umroo" trail=".hasaweb.site" />
        <Field label="Website" lead="link" placeholder="https://" />
        <Field
          label="Email"
          defaultValue="umroo@"
          error="Enter a full email address"
        />
        <MonthField label="Start date" value={month} onChange={setMonth} />
        <Select label="Time zone" defaultValue="Europe/Berlin">
          <option value="">None</option>
          <option value="Europe/Berlin">Europe/Berlin</option>
          <option value="Asia/Karachi">Asia/Karachi</option>
        </Select>
        <Area
          label="Bio"
          value={bio}
          maxLength={160}
          onChange={(event) => setBio(event.target.value)}
        />
      </div>
      <Progress label="Setup" value={2} max={5} />
      <div className={styles.rows}>
        {["Profile", "Projects", "Contact"].map((name) => (
          <SectionRow
            key={name}
            name={name}
            icon="grid"
            sprite={
              name === "Projects" ? "/landing/town/s_box.webp" : undefined
            }
            meta={name === "Projects" ? 3 : undefined}
            issueLabel={name === "Contact" ? "Has an issue" : undefined}
            trail={name === "Contact" ? "eye" : "chevron"}
            selected={selected === name}
            onClick={() => setSelected(name)}
          />
        ))}
        <SectionRow name="Skills" icon="code" trail="eye" dragging />
      </div>
      <div className={styles.fields}>
        <SegmentedControl
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "light", label: "Light", icon: "sun" },
            { value: "dark", label: "Dark", icon: "moon" },
            { value: "system", label: "System", icon: "monitor" },
          ]}
        />
      </div>
      <div className={styles.row}>
        <SegmentedControl
          label="Preview size"
          size="s"
          value={device}
          onChange={setDevice}
          options={[
            { value: "desktop", label: "Desktop", icon: "monitor" },
            { value: "mobile", label: "Mobile", icon: "phone" },
          ]}
        />
        <Popover
          label="Publish"
          align="start"
          trigger={(props) => (
            <Button {...props} kind="primary">
              Publish
            </Button>
          )}
        >
          <div className={styles.row}>
            <StatusPill status="issue">1 issue</StatusPill>
          </div>
          <SectionRow name="Contact" icon="grid" issueLabel="Has an issue" />
          <Button kind="primary" disabled>
            Publish
          </Button>
        </Popover>
        <ColorPicker label="Pick a color" value={color} onChange={setColor} />
        <Menu
          label="Section actions"
          align="start"
          trigger={(props) => (
            <IconButton {...props} icon="more" label="More" />
          )}
        >
          <MenuItem icon="pencil">Rename</MenuItem>
          <MenuItem icon="plus">Duplicate</MenuItem>
          <MenuItem icon="eye">Hide</MenuItem>
          <MenuItem icon="trash" danger>
            Delete
          </MenuItem>
        </Menu>
        <Button onClick={() => setDialogOpen(true)}>Decoration</Button>
        <Dialog
          open={dialogOpen}
          title="Decoration"
          onClose={() => setDialogOpen(false)}
        >
          <div className={styles.row}>
            {FILTERS.map((name) => (
              <FilterChip
                key={name}
                selected={filter === name}
                onClick={() => setFilter(name)}
              >
                {name}
              </FilterChip>
            ))}
          </div>
          <div className={styles.row}>
            <Button kind="ghost" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button kind="primary" onClick={() => setDialogOpen(false)}>
              Done
            </Button>
          </div>
        </Dialog>
      </div>
    </section>
  );
}
