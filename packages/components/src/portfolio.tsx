/* biome-ignore-all lint/suspicious/noArrayIndexKey: Display-only collections and rich-text nodes have no local component state or canonical node IDs. */
import {
  type CaseStudyDocument,
  isSafeLink,
  monthSchema,
  type RichList,
  type RichTextDocument,
} from "@hasaweb/schema";
import { type ReactNode, useContext, useLayoutEffect, useRef } from "react";
import { AssetImage } from "./asset";
import { PortfolioAvatar } from "./avatar";
import { CONTACT_SOURCE_PATH } from "./contact";
import {
  type CanvasField,
  caseStudyBodyField,
  Editable,
  EditingContext,
  type EntryFieldKey,
  entryField,
  type FieldEditing,
  profileField,
  sectionBodyField,
  sectionTitleField,
} from "./editable";
import { PortfolioFrame } from "./frames";
import {
  contributionLabel,
  GRAPH_LEGEND_LEVELS,
  graphLayout,
  graphUpdated,
} from "./graph";
import { Icon, linkPlatform } from "./icons";
import type {
  CaseStudyProject,
  ComponentModel,
  DisplayAsset,
  DisplayFile,
  PortfolioModel,
  PreviewPageModel,
  ProfileModel,
} from "./model";
import { formatMonth } from "./month";

function SafeLink({
  href,
  children,
}: {
  href: string | undefined;
  children: ReactNode;
}) {
  return href && isSafeLink(href) ? (
    <a href={href} rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <span>{children}</span>
  );
}
type RichTextRun = NonNullable<
  Extract<
    CaseStudyDocument["content"][number],
    { type: "paragraph" }
  >["content"]
>[number];
// A link wraps the emphasis, and bold wraps italic, whatever order the marks
// are stored in.
function RichTextRuns({ content }: { content: RichTextRun[] | undefined }) {
  return content?.map((run, index) => {
    const bold = run.marks?.some((mark) => mark.type === "bold");
    const italic = run.marks?.some((mark) => mark.type === "italic");
    const link = run.marks?.find((mark) => mark.type === "link");
    let inline: ReactNode = run.text;
    if (italic) inline = <em>{inline}</em>;
    if (bold) inline = <strong>{inline}</strong>;
    return (
      <SafeLink key={index} href={link?.attrs.href}>
        {inline}
      </SafeLink>
    );
  });
}
function Empty({ children }: { children: ReactNode }) {
  return <p className="pf-muted">{children}</p>;
}
// The same markup the published script builds from the graph endpoint's JSON.
// Keep both in step: the shared layout and class names are the contract.
function GitHubGraph({
  graph,
}: {
  graph: Extract<ComponentModel, { type: "github" }>["data"]["graph"];
}) {
  if (graph.state === "live")
    return (
      <PortfolioFrame frame={{ name: "graph" }}>
        <Empty>Loading contribution graph.</Empty>
      </PortfolioFrame>
    );
  if (graph.state === "unavailable")
    return (
      <div className="pf-graph" data-github-graph="" data-state="unavailable">
        <Empty>Contribution graph unavailable.</Empty>
      </div>
    );
  const layout = graphLayout(graph.days);
  return (
    <div className="pf-graph" data-github-graph="" data-state="ready">
      <div className="pf-graph-chart" role="img" aria-label={layout.label}>
        {layout.weeks.map((week, weekIndex) => (
          <div className="pf-graph-week" key={weekIndex}>
            {week.map((cell, index) =>
              cell ? (
                <span
                  className="pf-graph-day"
                  data-level={cell.level}
                  title={contributionLabel(cell.count, cell.date)}
                  key={cell.date}
                />
              ) : (
                <span
                  className="pf-graph-day"
                  data-level="blank"
                  key={`blank-${index}`}
                />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="pf-graph-foot">
        <p className="pf-muted pf-graph-updated">
          {graphUpdated(graph.fetchedAt)}
        </p>
        <p className="pf-graph-legend" aria-hidden="true">
          Less
          {GRAPH_LEGEND_LEVELS.map((level) => (
            <span className="pf-graph-day" data-level={level} key={level} />
          ))}
          More
        </p>
      </div>
    </div>
  );
}
// The visitor contact form. Published output carries the same-origin source;
// preview markup has none, so the platform script never sends from it. The
// submit button stays disabled until that script has attached. Fields and
// messages follow `contact.ts`.
export function ContactForm({
  id,
  mode,
}: {
  id: string;
  mode: "live" | "preview";
}) {
  const field = (name: string) => `pf-contact-${id}-${name}`;
  const described = (name: string) => `${field(name)}-error`;
  return (
    <form
      className="pf-contact"
      data-contact-form=""
      data-state="idle"
      noValidate
      {...(mode === "live"
        ? { "data-contact-source": CONTACT_SOURCE_PATH }
        : {})}
    >
      <h3>Send a message</h3>
      <div className="pf-field">
        <label htmlFor={field("name")}>Name</label>
        <input
          id={field("name")}
          name="name"
          type="text"
          autoComplete="name"
          maxLength={100}
          required
          aria-describedby={described("name")}
        />
        <p
          className="pf-field-error"
          id={described("name")}
          data-field-error="name"
        />
      </div>
      <div className="pf-field">
        <label htmlFor={field("email")}>Email</label>
        <input
          id={field("email")}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          aria-describedby={described("email")}
        />
        <p
          className="pf-field-error"
          id={described("email")}
          data-field-error="email"
        />
      </div>
      <div className="pf-field">
        <label htmlFor={field("message")}>Message</label>
        <textarea
          id={field("message")}
          name="message"
          rows={6}
          maxLength={5000}
          required
          aria-describedby={described("message")}
        />
        <p
          className="pf-field-error"
          id={described("message")}
          data-field-error="message"
        />
      </div>
      <div className="pf-contact-check" data-contact-check="" />
      <p className="pf-contact-status" data-contact-status="" role="status" />
      <button className="pf-button" type="submit" disabled>
        Send message
      </button>
    </form>
  );
}
// One profile link: the platform icon and the owner's label. The profile, the
// phone's icon-only row and the contact details all use this markup.
export function ProfileLink({ link }: { link: ProfileModel["links"][number] }) {
  if (!isSafeLink(link.href))
    return (
      <li>
        <span>{link.label}</span>
      </li>
    );
  return (
    <PortfolioFrame frame={{ name: "item" }}>
      <PortfolioFrame frame={{ name: "chip", href: link.href }}>
        <PortfolioFrame
          frame={{ name: "icon", icon: linkPlatform(link.href) }}
        />
        <PortfolioFrame frame={{ name: "chip-label" }}>
          {link.label}
        </PortfolioFrame>
      </PortfolioFrame>
    </PortfolioFrame>
  );
}
function Links({ links }: { links: ProfileModel["links"] }) {
  return (
    <PortfolioFrame frame={{ name: "links" }}>
      {links.map((link, index) => (
        <ProfileLink link={link} key={index} />
      ))}
    </PortfolioFrame>
  );
}
type RichNode =
  | CaseStudyDocument["content"][number]
  | RichList["content"][number];
function RichNodeView({
  node,
  images,
  page = false,
}: {
  node: RichNode;
  images?: ((id: string, alt: string) => DisplayAsset) | undefined;
  // A case study page's body, whose h1 is the page title. Stored heading
  // level 2 is an h2 there and an h3 under a text section's h2.
  page?: boolean;
}): ReactNode {
  switch (node.type) {
    case "image": {
      // The description is the visible caption, so the picture itself has
      // no alt text and screen readers hear it once.
      const caption = node.attrs.alt ?? "";
      const asset = images?.(node.attrs.assetId, "") ?? {
        state: "unavailable" as const,
      };
      return (
        <PortfolioFrame frame={{ name: "figure" }}>
          <AssetImage asset={asset} />
          {caption.trim() && (
            <PortfolioFrame frame={{ name: "figcaption" }}>
              {caption}
            </PortfolioFrame>
          )}
        </PortfolioFrame>
      );
    }
    case "paragraph":
      return (
        <p>
          <RichTextRuns content={node.content} />
        </p>
      );
    case "heading": {
      const content = <RichTextRuns content={node.content} />;
      switch (node.attrs.level) {
        case 2:
          if (page) return <h2>{content}</h2>;
          return <h3>{content}</h3>;
        case 3:
          if (page) return <h3>{content}</h3>;
          return <h4>{content}</h4>;
        case 4:
          if (page) return <h4>{content}</h4>;
          return <h5>{content}</h5>;
        case 5:
          if (page) return <h5>{content}</h5>;
          return <h6>{content}</h6>;
        case 6:
          return <h6>{content}</h6>;
      }
      const exhaustiveLevel: never = node.attrs.level;
      return exhaustiveLevel;
    }
    case "bulletList":
      return (
        <ul>
          {node.content.map((child, index) => (
            <RichNodeView key={index} node={child} images={images} />
          ))}
        </ul>
      );
    case "orderedList":
      return (
        <ol start={node.attrs?.start}>
          {node.content.map((child, index) => (
            <RichNodeView key={index} node={child} images={images} />
          ))}
        </ol>
      );
    case "listItem":
      return (
        <li>
          {node.content.map((child, index) => (
            <RichNodeView key={index} node={child} images={images} />
          ))}
        </li>
      );
    default: {
      const exhaustive: never = node;
      return exhaustive;
    }
  }
}
export function RichText({
  document,
  images,
  page = false,
}: {
  document: RichTextDocument | CaseStudyDocument;
  images?: ((id: string, alt: string) => DisplayAsset) | undefined;
  page?: boolean;
}) {
  return (
    <div className="pf-rich-text">
      {document.content.map((node, index) => (
        <RichNodeView key={index} node={node} images={images} page={page} />
      ))}
    </div>
  );
}
const hasRichContent = (document: RichTextDocument | CaseStudyDocument) =>
  document.content.some(
    (node) =>
      node.type === "image" ||
      node.type === "bulletList" ||
      node.type === "orderedList" ||
      node.content?.some((text) => text.text.trim()),
  );

// A rich text body in the editor's canvas: a text section's or a case
// study's. React owns only the static view. The canvas mounts its editor in a
// host it adds after that view, so a model update never re-renders the text
// under the caret. A case study body also takes images.
function EditableRichText({
  editing,
  field,
  label,
  placeholder = label,
  document,
  images,
}: {
  editing: FieldEditing;
  field: CanvasField;
  label: string;
  // Shown while the field is empty. The label when absent.
  placeholder?: string;
  document: RichTextDocument | CaseStudyDocument;
  images?: ((id: string, alt: string) => DisplayAsset) | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) editing.rich(ref.current, document);
  });
  return (
    <div
      ref={ref}
      className="pf-rich-field"
      data-rich-field={field}
      data-rich-images={images ? "" : undefined}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: the body is the portfolio's own markup, edited in place. */}
      <div
        className="pf-rich-text"
        role="textbox"
        tabIndex={0}
        aria-label={label}
        aria-multiline="true"
        data-rich-view=""
        data-placeholder={placeholder}
        data-empty={hasRichContent(document) ? undefined : ""}
      >
        {document.content.map((node, index) => (
          <RichNodeView
            key={index}
            node={node}
            images={images}
            page={images !== undefined}
          />
        ))}
      </div>
    </div>
  );
}

export function PortfolioProfile({ profile }: { profile: ProfileModel }) {
  const editing = useContext(EditingContext) !== null;
  const resume = profile.resume?.state === "ready";
  return (
    <PortfolioFrame frame={{ name: "profile" }}>
      <AssetImage asset={profile.banner} kind="banner" />
      <PortfolioAvatar
        asset={profile.avatar}
        decoration={profile.decoration}
        faceReveal={profile.faceReveal?.image}
      />
      <PortfolioFrame frame={{ name: "profile-copy" }}>
        <h1>
          <Editable
            field={profileField("name")}
            label="Name"
            value={profile.name}
            fallback="Name not added"
          />
        </h1>
        {profile.roles && (
          <PortfolioFrame frame={{ name: "roles" }}>
            {profile.roles.map((role, index) => (
              <PortfolioFrame key={index} frame={{ name: "role" }}>
                {role}
              </PortfolioFrame>
            ))}
            {profile.roles.length > 1 && (
              <PortfolioFrame frame={{ name: "role-typed" }} />
            )}
          </PortfolioFrame>
        )}
        {profile.links.length > 0 && <Links links={profile.links} />}
        <PortfolioFrame frame={{ name: "bio" }}>
          <Editable
            field={profileField("bio")}
            label="Bio"
            value={profile.bio}
            fallback="Bio not added."
            multiline
          />
        </PortfolioFrame>
        {(profile.location || profile.clock || editing) && (
          <PortfolioFrame frame={{ name: "notes" }}>
            {(profile.location || editing) && (
              <PortfolioFrame frame={{ name: "note" }}>
                <PortfolioFrame frame={{ name: "icon", icon: "location" }} />
                <Editable
                  field={profileField("location")}
                  label="Location"
                  value={profile.location ?? ""}
                  fallback=""
                />
              </PortfolioFrame>
            )}
            {profile.clock && (
              <PortfolioFrame
                frame={{
                  name: "clock",
                  timeZone: profile.clock.timeZone,
                  ...(profile.location ? {} : { zone: true }),
                }}
              >
                <PortfolioFrame frame={{ name: "icon", icon: "clock" }} />
                <PortfolioFrame frame={{ name: "clock-time" }} />
              </PortfolioFrame>
            )}
          </PortfolioFrame>
        )}
      </PortfolioFrame>
      {(resume || profile.contact) && (
        <PortfolioFrame frame={{ name: "actions" }}>
          {resume && (
            <PortfolioFrame frame={{ name: "page-button", path: "/resume" }}>
              Resume
              <PortfolioFrame frame={{ name: "icon", icon: "document" }} />
            </PortfolioFrame>
          )}
          {profile.contact && (
            <PortfolioFrame frame={{ name: "talk" }}>
              Let's talk
              <PortfolioFrame frame={{ name: "icon", icon: "arrow-right" }} />
            </PortfolioFrame>
          )}
        </PortfolioFrame>
      )}
    </PortfolioFrame>
  );
}
/** The code link's label and icon: GitHub for github.com, otherwise Code. */
export function codeLinkLabel(href: string) {
  return linkPlatform(href) === "github"
    ? ({ label: "GitHub", icon: "github" } as const)
    : ({ label: "Code", icon: "code" } as const);
}
export function PortfolioProject({
  entry,
  section,
}: {
  entry: Extract<
    ComponentModel,
    { type: "projects" }
  >["data"]["entries"][number];
  // The projects section's id, which addresses the entry's fields in
  // editing mode.
  section?: string | undefined;
}) {
  const editing = useContext(EditingContext) !== null;
  const field = (key: EntryFieldKey) =>
    section && entry.id ? entryField(section, entry.id, key) : undefined;
  const code =
    entry.codeUrl && isSafeLink(entry.codeUrl)
      ? codeLinkLabel(entry.codeUrl)
      : undefined;
  const demo = entry.demoUrl && isSafeLink(entry.demoUrl);
  return (
    <PortfolioFrame frame={{ name: "article" }}>
      {entry.image.state !== "missing" && <AssetImage asset={entry.image} />}
      <PortfolioFrame frame={{ name: "project-body" }}>
        <h3>
          <Editable
            field={field("title")}
            label="Project title"
            value={entry.title}
            fallback="Untitled project"
          />
        </h3>
        <p>
          <Editable
            field={field("summary")}
            label="Summary"
            value={entry.summary}
            fallback="Summary not added."
            multiline
          />
        </p>
        {entry.technologies.length > 0 && (
          <ul className="pf-tags">
            {entry.technologies.map((item, itemIndex) => (
              <li key={itemIndex}>{item}</li>
            ))}
          </ul>
        )}
        {(entry.contribution || (editing && field("contribution"))) && (
          <>
            <PortfolioFrame frame={{ name: "caption" }}>
              What I built
            </PortfolioFrame>
            <p>
              <Editable
                field={field("contribution")}
                label="Contribution"
                value={entry.contribution}
                fallback=""
                multiline
              />
            </p>
          </>
        )}
        {(entry.caseStudyPath || code || demo) && (
          <PortfolioFrame frame={{ name: "link-row" }}>
            {entry.caseStudyPath && (
              <PortfolioFrame
                frame={{ name: "page-button", path: entry.caseStudyPath }}
              >
                <PortfolioFrame frame={{ name: "icon", icon: "document" }} />
                Case Study
                <PortfolioFrame frame={{ name: "sr" }}>
                  {" for "}
                  {entry.title || "Untitled project"}
                </PortfolioFrame>
              </PortfolioFrame>
            )}
            {demo && (
              <PortfolioFrame frame={{ name: "button", href: entry.demoUrl }}>
                <PortfolioFrame
                  frame={{ name: "icon", icon: "arrow-up-right" }}
                />
                Live Website
              </PortfolioFrame>
            )}
            {code && (
              <PortfolioFrame frame={{ name: "button", href: entry.codeUrl }}>
                <PortfolioFrame frame={{ name: "icon", icon: code.icon }} />
                {code.label}
              </PortfolioFrame>
            )}
          </PortfolioFrame>
        )}
      </PortfolioFrame>
    </PortfolioFrame>
  );
}
/** The letter in a work entry's logo circle. */
export function organizationInitial(organization: string) {
  return (Array.from(organization.trim())[0] ?? "?").toLocaleUpperCase("en");
}
/** The picture inside a work entry's logo circle. Decorative: the name sits beside it. */
export function WorkLogoImage({ url }: { url: string }) {
  return <img src={url} alt="" width={40} height={40} decoding="async" />;
}
function PortfolioMonth({
  value,
  fallback,
}: {
  value: string | undefined;
  fallback: string;
}) {
  if (!value) return fallback;
  if (!monthSchema.safeParse(value).success) return value;
  return (
    <PortfolioFrame frame={{ name: "time", dateTime: value }}>
      {formatMonth(value)}
    </PortfolioFrame>
  );
}

function WorkEntry({
  entry,
  section,
}: {
  entry: Extract<
    ComponentModel,
    { type: "work-experience" }
  >["data"]["entries"][number];
  section: string;
}) {
  const field = (key: EntryFieldKey) =>
    entry.id ? entryField(section, entry.id, key) : undefined;
  const organization = (
    <Editable
      field={field("organization")}
      label="Organization"
      value={entry.organization}
      fallback="Organization not added"
    />
  );
  return (
    <PortfolioFrame frame={{ name: "article" }}>
      <PortfolioFrame frame={{ name: "work-logo" }}>
        {entry.logo ? (
          <WorkLogoImage url={entry.logo.url} />
        ) : (
          organizationInitial(entry.organization)
        )}
      </PortfolioFrame>
      <PortfolioFrame frame={{ name: "work-body" }}>
        <PortfolioFrame frame={{ name: "work-head" }}>
          <h3>
            {entry.organizationUrl && isSafeLink(entry.organizationUrl) ? (
              <PortfolioFrame
                frame={{ name: "link", href: entry.organizationUrl }}
              >
                {organization}
                <PortfolioFrame
                  frame={{ name: "icon", icon: "chevron-right" }}
                />
              </PortfolioFrame>
            ) : (
              <span>{organization}</span>
            )}
          </h3>
          <PortfolioFrame frame={{ name: "dates" }}>
            <PortfolioMonth
              value={entry.startDate}
              fallback="Start date not added"
            />{" "}
            –{" "}
            {entry.current ? (
              "Present"
            ) : (
              <PortfolioMonth
                value={entry.endDate}
                fallback="End date not added"
              />
            )}
          </PortfolioFrame>
        </PortfolioFrame>
        <PortfolioFrame frame={{ name: "muted" }}>
          <Editable
            field={field("role")}
            label="Role"
            value={entry.role}
            fallback="Role not added"
          />
        </PortfolioFrame>
        <p>
          <Editable
            field={field("description")}
            label="Description"
            value={entry.description}
            fallback="Description not added."
            multiline
          />
        </p>
      </PortfolioFrame>
    </PortfolioFrame>
  );
}
// The asset origin serves this URL as an attachment. A cross-origin `download`
// attribute is ignored, so the response header decides the download.
function ResumeDownload({
  file,
  marked = false,
}: {
  file: Extract<DisplayFile, { state: "ready" }>;
  // The title control is the one the published page's checks count.
  marked?: boolean;
}) {
  return (
    <a
      className="pf-button pf-button-primary pf-resume-download"
      href={file.url}
      download="resume.pdf"
      type="application/pdf"
      {...(marked ? { "data-resume-download": "" } : {})}
    >
      Download PDF
      <span className="pf-icon">
        <Icon name="arrow-right" />
      </span>
    </a>
  );
}
function BackLink() {
  return (
    <PortfolioFrame frame={{ name: "page-nav" }}>
      <PortfolioFrame frame={{ name: "page-link", path: "/" }}>
        <PortfolioFrame frame={{ name: "icon", icon: "arrow-left" }} />
        Back to portfolio
      </PortfolioFrame>
    </PortfolioFrame>
  );
}
function ResumeBackLink() {
  return (
    <nav className="pf-page-nav" aria-label="Portfolio">
      <a className="pf-page-link pf-back-link" href="/">
        <span className="pf-icon">
          <Icon name="arrow-left" />
        </span>
        Back to portfolio
      </a>
    </nav>
  );
}
// The body of /resume. It embeds the same published PDF that every download
// control uses. Browsers that cannot display PDFs inline render the fallback
// and keep a download control.
export function PortfolioResume({ file }: { file: DisplayFile }) {
  const ready = file.state === "ready";
  return (
    <div className="pf-resume-page">
      <ResumeBackLink />
      <section className="pf-resume" data-component="resume" id="resume-page">
        <div className="pf-resume-head">
          <h2>Resume</h2>
          {ready ? <ResumeDownload file={file} marked /> : null}
        </div>
        {ready ? (
          <div className="pf-resume-stage">
            <object
              className="pf-resume-viewer"
              data={file.viewUrl}
              type="application/pdf"
              aria-label="Resume PDF"
            >
              <div className="pf-resume-fallback" data-resume-fallback="">
                <span className="pf-icon" aria-hidden="true">
                  <Icon name="document" />
                </span>
                <p>The PDF can't be shown here.</p>
                <ResumeDownload file={file} />
              </div>
            </object>
          </div>
        ) : (
          <Empty>Resume unavailable.</Empty>
        )}
      </section>
    </div>
  );
}
export const SECTION_TITLES = {
  projects: "Selected projects",
  skills: "Skills",
  "work-experience": "Work experience",
  github: "GitHub contributions",
  contact: "Contact",
} as const;
function SectionContent({
  component,
}: {
  component: ComponentModel;
}): ReactNode {
  const editing = useContext(EditingContext);
  switch (component.type) {
    case "projects":
      return (
        <>
          <h2>{SECTION_TITLES.projects}</h2>
          {component.data.entries.length ? (
            component.data.entries.map((entry, index) => (
              <PortfolioProject
                entry={entry}
                section={component.id}
                key={entry.id ?? index}
              />
            ))
          ) : (
            <Empty>No projects added.</Empty>
          )}
        </>
      );
    case "skills":
      return (
        <>
          <h2>{SECTION_TITLES.skills}</h2>
          {component.data.groups.length ? (
            component.data.groups.map((group, index) => (
              <PortfolioFrame frame={{ name: "entry" }} key={index}>
                {group.name && <h3>{group.name}</h3>}
                <PortfolioFrame
                  frame={{ name: "marquee", count: group.skills.length }}
                >
                  <ul className="pf-tags">
                    {group.skills.map((skill, skillIndex) => (
                      <li key={skillIndex}>
                        {skill.logo ? (
                          <span
                            aria-hidden="true"
                            className="pf-skill-logo"
                            // biome-ignore lint/security/noDangerouslySetInnerHtml: the model schema accepts only SVG that cleanSkillSvg produced
                            dangerouslySetInnerHTML={{ __html: skill.logo }}
                          />
                        ) : null}
                        {skill.name || "Unnamed skill"}
                      </li>
                    ))}
                  </ul>
                </PortfolioFrame>
              </PortfolioFrame>
            ))
          ) : (
            <Empty>No skills added.</Empty>
          )}
        </>
      );
    case "work-experience":
      return (
        <>
          <h2>{SECTION_TITLES["work-experience"]}</h2>
          {component.data.entries.length ? (
            component.data.entries.map((entry, index) => (
              <WorkEntry
                entry={entry}
                section={component.id}
                key={entry.id ?? index}
              />
            ))
          ) : (
            <Empty>No work experience added.</Empty>
          )}
        </>
      );
    case "text":
      return (
        <>
          <h2>
            <Editable
              field={sectionTitleField(component.id)}
              label="Section title"
              value={component.data.title}
              fallback="Untitled section"
            />
          </h2>
          {editing ? (
            <EditableRichText
              editing={editing}
              field={sectionBodyField(component.id)}
              label="Section body"
              document={component.data.body}
            />
          ) : hasRichContent(component.data.body) ? (
            <RichText document={component.data.body} />
          ) : (
            <Empty>No text added.</Empty>
          )}
        </>
      );
    case "github":
      return (
        <>
          <PortfolioFrame frame={{ name: "card-head" }}>
            <h2>
              <PortfolioFrame frame={{ name: "icon", icon: "github" }} />
              {SECTION_TITLES.github}
            </h2>
            {component.data.username && (
              <p>
                <PortfolioFrame
                  frame={{
                    name: "link",
                    href: `https://github.com/${component.data.username}`,
                  }}
                >
                  @{component.data.username}
                  <PortfolioFrame
                    frame={{ name: "icon", icon: "arrow-up-right" }}
                  />
                </PortfolioFrame>
              </p>
            )}
          </PortfolioFrame>
          <GitHubGraph graph={component.data.graph} />
        </>
      );
    case "contact":
      return (
        <>
          <h2>{SECTION_TITLES.contact}</h2>
          <PortfolioFrame frame={{ name: "contact-layout" }}>
            {component.data.links.length > 0 && (
              <PortfolioFrame frame={{ name: "contact-details" }}>
                <h3>Get in touch</h3>
                <Links links={component.data.links} />
              </PortfolioFrame>
            )}
            <ContactForm id={component.id} mode={component.data.mode} />
          </PortfolioFrame>
        </>
      );
    default: {
      const exhaustive: never = component;
      return exhaustive;
    }
  }
}
export function PortfolioSection({ component }: { component: ComponentModel }) {
  return (
    <PortfolioFrame
      frame={{ name: "section", component: component.type, id: component.id }}
    >
      <SectionContent component={component} />
    </PortfolioFrame>
  );
}
// The body of a case-study page after the shared profile header. Bounded
// publication emits the same frames; keep both in step.
export function PortfolioCaseStudy({
  project,
  document,
  images,
  index,
  body,
}: {
  project: CaseStudyProject;
  document: CaseStudyDocument;
  images?: ((id: string, alt: string) => DisplayAsset) | undefined;
  index: number;
  // The editor's canvas: the body's draft address, so it is edited in place.
  body?: { componentId: string; entryId: string } | undefined;
}) {
  const editing = useContext(EditingContext);
  const code =
    project.codeUrl && isSafeLink(project.codeUrl)
      ? codeLinkLabel(project.codeUrl)
      : undefined;
  const demo = project.demoUrl && isSafeLink(project.demoUrl);
  return (
    <>
      <BackLink />
      <PortfolioFrame
        frame={{ name: "section", component: "text", id: `case-${index}` }}
      >
        <PortfolioFrame frame={{ name: "case-head" }}>
          <h1>{project.title || "Untitled project"}</h1>
          {project.summary && <p>{project.summary}</p>}
          {project.technologies.length > 0 && (
            <ul className="pf-tags">
              {project.technologies.map((item, itemIndex) => (
                <li key={itemIndex}>{item}</li>
              ))}
            </ul>
          )}
          {project.contribution && (
            <>
              <PortfolioFrame frame={{ name: "caption" }}>
                What I built
              </PortfolioFrame>
              <p>{project.contribution}</p>
            </>
          )}
          {(demo || code) && (
            <PortfolioFrame frame={{ name: "link-row" }}>
              {demo && (
                <PortfolioFrame
                  frame={{ name: "button", href: project.demoUrl }}
                >
                  <PortfolioFrame
                    frame={{ name: "icon", icon: "arrow-up-right" }}
                  />
                  Live Website
                </PortfolioFrame>
              )}
              {code && (
                <PortfolioFrame
                  frame={{ name: "button", href: project.codeUrl }}
                >
                  <PortfolioFrame frame={{ name: "icon", icon: code.icon }} />
                  {code.label}
                </PortfolioFrame>
              )}
            </PortfolioFrame>
          )}
        </PortfolioFrame>
        {project.image.state !== "missing" && (
          <PortfolioFrame frame={{ name: "case-cover" }}>
            <AssetImage asset={project.image} />
          </PortfolioFrame>
        )}
        {editing && body ? (
          <EditableRichText
            editing={editing}
            field={caseStudyBodyField(body.componentId, body.entryId)}
            label="Case study"
            placeholder="Start typing"
            document={document}
            images={images ?? (() => ({ state: "unavailable" }))}
          />
        ) : (
          <RichText document={document} images={images} page />
        )}
      </PortfolioFrame>
    </>
  );
}

// The header and footer around every page. Published pages render this
// frame at finalization from the sealed source, so every field here must be
// derivable there: the address, which sections exist, the resume, the
// owner's name and the year.
export type LayoutModel = {
  address?: string | undefined;
  projects: boolean;
  resume: boolean;
  contact: boolean;
  name: string;
  year: number;
  path: string;
};
export function layoutModel(
  model: Pick<PortfolioModel, "profile" | "site">,
  path: string,
  year = new Date().getUTCFullYear(),
): LayoutModel {
  return {
    ...(model.site?.address ? { address: model.site.address } : {}),
    projects: model.site?.projects ?? false,
    resume: model.profile.resume?.state === "ready",
    contact: model.profile.contact ?? false,
    name: model.profile.name,
    year,
    path,
  };
}
/** Header links, only to sections and pages that exist. */
export function siteLinks(layout: LayoutModel) {
  const links = [
    ...(layout.projects ? [{ label: "Projects", href: "/#projects" }] : []),
    ...(layout.resume ? [{ label: "Resume", href: "/resume" }] : []),
    ...(layout.contact ? [{ label: "Contact", href: "/#contact" }] : []),
  ];
  return links.length ? [{ label: "Home", href: "/" }, ...links] : [];
}
/** "© 2026 Name", with the name on one line and at most 80 characters. */
export function footerCredit(name: string, year: number) {
  const owner = Array.from(
    name.replaceAll("\u0000", "�").replace(/\s+/g, " ").trim(),
  )
    .slice(0, 80)
    .join("")
    .trim();
  return owner ? `© ${year} ${owner}` : `© ${year}`;
}
export function PortfolioLayout({
  layout,
  children,
}: {
  layout: LayoutModel;
  children: ReactNode;
}) {
  const links = siteLinks(layout);
  return (
    <div className="pf-portfolio">
      <a href="#portfolio-content" className="pf-skip">
        Skip to content
      </a>
      <header className="pf-header" data-menu-open="false">
        {layout.address ? (
          <a className="pf-wordmark pf-page-link" href="/">
            {layout.address}.
          </a>
        ) : (
          <span className="pf-wordmark" />
        )}
        {links.length > 0 && (
          <nav className="pf-nav" id="pf-site-nav" aria-label="Site">
            <ul>
              {links.map((link) => (
                <li key={link.href}>
                  <a
                    className="pf-page-link"
                    href={link.href}
                    aria-current={
                      link.href === layout.path ||
                      (link.href === "/#projects" &&
                        layout.path.startsWith("/projects/"))
                        ? "page"
                        : undefined
                    }
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <button
          type="button"
          className="pf-icon-button"
          data-theme-toggle=""
          aria-label="Dark mode"
        >
          <span className="pf-theme-moon">
            <Icon name="moon" />
          </span>
          <span className="pf-theme-sun">
            <Icon name="sun" />
          </span>
        </button>
        {links.length > 0 && (
          <button
            type="button"
            className="pf-icon-button pf-menu-button"
            data-menu-toggle=""
            aria-controls="pf-site-nav"
            aria-expanded="false"
            aria-label="Menu"
          >
            <span className="pf-menu-open">
              <Icon name="menu" />
            </span>
            <span className="pf-menu-close">
              <Icon name="close" />
            </span>
          </button>
        )}
      </header>
      <main id="portfolio-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="pf-footer">
        <p>{footerCredit(layout.name, layout.year)}</p>
        <p>
          Made with{" "}
          <a href="https://hasaweb.site" rel="noopener noreferrer">
            hasaweb.site
          </a>
        </p>
      </footer>
    </div>
  );
}

export function Portfolio({
  model,
  year,
  editing,
}: {
  model: PortfolioModel;
  year?: number | undefined;
  // Only the editor's preview sets this. It marks the editable fields.
  editing?: FieldEditing | undefined;
}) {
  return (
    <EditingContext value={editing ?? null}>
      <PortfolioLayout layout={layoutModel(model, "/", year)}>
        <PortfolioProfile profile={model.profile} />
        {model.components.map((component) => (
          <PortfolioSection key={component.id} component={component} />
        ))}
      </PortfolioLayout>
    </EditingContext>
  );
}

// One document of the full-page draft preview. It composes the same views as
// the published pages: the profile followed by the portfolio sections or one
// case study. /resume is the viewer frame, without the profile card.
export function PortfolioPage({ model, page }: PreviewPageModel) {
  // The header marks the current page. Any case study path marks Projects,
  // as on the published page.
  const path =
    page.kind === "portfolio"
      ? "/"
      : page.kind === "resume"
        ? "/resume"
        : "/projects/";
  return (
    <PortfolioLayout layout={layoutModel(model, path)}>
      {page.kind === "portfolio" && (
        <PortfolioProfile profile={model.profile} />
      )}
      {page.kind === "portfolio" ? (
        model.components.map((component) => (
          <PortfolioSection key={component.id} component={component} />
        ))
      ) : page.kind === "case-study" ? (
        <PortfolioCaseStudy
          project={page.project}
          document={page.body}
          index={page.index}
          images={(id, alt) => {
            const image = page.images[id];
            return image?.state === "ready"
              ? { state: "ready", url: image.url, alt }
              : { state: "unavailable" };
          }}
        />
      ) : (
        <PortfolioResume file={page.file} />
      )}
    </PortfolioLayout>
  );
}
