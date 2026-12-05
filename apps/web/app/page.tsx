import Link from "next/link";
import type { CSSProperties } from "react";
import { AddressStart } from "../components/landing/address-start";
import { BlockStack } from "../components/landing/block-stack";
import { HeroDemo } from "../components/landing/hero-demo";
import { LandingFooterAccount } from "../components/landing/landing-footer-account";
import { LandingNav } from "../components/landing/landing-nav";
import { LandingSession } from "../components/landing/landing-session";
import { LandingMotion } from "../components/landing/motion";
import { Receipt } from "../components/landing/receipt";
import { ShareBar } from "../components/landing/share-bar";
import { Sprite } from "../components/landing/sprite";
import { StyleStudio } from "../components/landing/style-studio";
import { YourName } from "../components/landing/your-name";
import {
  EXAMPLE_URL,
  previewFontFaces,
  previewTokens,
  type SpriteName,
  spriteUrl,
} from "../lib/landing";
import "../components/pixel/pixel.css";
import "./landing.css";

// The public entry page (Figma page 553:2, "pixel town": desktop 555:2,
// phone 573:2 and its open menu 579:2). The people on it are samples; the
// live example at example.hasaweb.site is a real published portfolio.

const tapeNames = [
  "maya",
  "leo",
  "aisha",
  "sam",
  "jun",
  "priya",
  "tomas",
  "nour",
  "kofi",
  "ines",
];
const tapeSprites: SpriteName[] = [
  "s_star",
  "s_house",
  "s_sparkles",
  "s_mailbox",
  "s_key",
];

const statement: (string | SpriteName)[] = [
  "claim",
  "an",
  "address",
  "s_key",
  "fill",
  "in",
  "your",
  "work",
  "s_box",
  "dress",
  "it",
  "up",
  "s_palette",
  "and",
  "press",
  "publish.",
  "s_rocket",
  "then",
  "send",
  "the",
  "link",
  "to",
  "anyone",
  "s_postcard",
  "and",
  "watch",
  "them",
  "open",
  "it.",
];

const street = [
  { name: "maya", theme: "leaf" },
  { name: "leo", theme: "violet" },
  { name: null, theme: null },
  { name: "jun", theme: "matcha" },
  { name: "aisha", theme: "strawberry" },
  { name: "sam", theme: "coffee" },
] as const;

const neighbours = [
  {
    id: "maya",
    name: "Maya Okafor",
    role: "frontend developer",
    theme: "leaf",
    banner: "b_meadow",
    avatar: "a_maya",
  },
  {
    id: "leo",
    name: "Leo Brandt",
    role: "game dev student",
    theme: "violet",
    banner: "b_night",
    avatar: "a_leo",
  },
  {
    id: "aisha",
    name: "Aisha Rahman",
    role: "data science grad",
    theme: "strawberry",
    banner: "b_beach",
    avatar: "a_aisha",
  },
  {
    id: "sam",
    name: "Sam Mensah",
    role: "backend engineer",
    theme: "coffee",
    banner: "b_mountains",
    avatar: "a_sam",
  },
] as const;

const steps = [
  {
    title: "claim an address",
    required: true,
    body: (
      <>
        <span className="step-address">
          <strong>maya</strong>.hasaweb.site
        </span>
        <span className="step-available">✓ available</span>
      </>
    ),
  },
  {
    title: "add a face and a bio",
    required: true,
    body: (
      <span className="step-profile">
        <Sprite name="a_maya" />
        <span className="step-profile-lines">
          <span />
          <span />
          <span />
        </span>
      </span>
    ),
  },
  {
    title: "add one link",
    required: true,
    body: (
      <>
        <span className="step-links">
          <span data-on="">github ✓</span>
          <span>email</span>
          <span>+</span>
        </span>
        <span className="step-link-url">github.com/mayaokafor</span>
      </>
    ),
  },
  {
    title: "press publish",
    required: false,
    body: (
      <>
        <span className="step-publish">publish</span>
        <span className="step-live">
          <span className="live-dot" />
          you&rsquo;re live
        </span>
      </>
    ),
  },
];

const questions = [
  {
    question: "is it really free?",
    answer:
      "yes. building, publishing and hosting cost nothing, and there is no card to enter.",
  },
  {
    question: "do i need to know how to code?",
    answer:
      "no. you fill in your details and pick a look. the layout, the hosting and the address are handled for you.",
  },
  {
    question: "who can see my portfolio while i work on it?",
    answer:
      "only you. choosing an address during setup reserves it for you but creates no public site. visitors see your portfolio once you press publish.",
  },
  {
    question: "how do i sign in?",
    answer: "with github or google. there are no passwords to remember.",
  },
  {
    question: "can i change things after publishing?",
    answer:
      "yes. edit your draft, preview it, and publish again. your address stays the same.",
  },
  {
    question: "is my email address shown?",
    answer:
      "only if you add it as a link yourself. the contact form delivers messages to your inbox without showing your address.",
  },
  {
    question: "can i have more than one portfolio?",
    answer: "no. each account has one portfolio, at one address.",
  },
  {
    question: "can i use my own domain?",
    answer:
      "not in this release. every portfolio lives at yourname.hasaweb.site, so there is no domain to buy.",
  },
];

/** A ragged pixel skyline for the top of the closing scene. */
function skyline(seed: number, columns: number) {
  let value = seed;
  const random = () => {
    value = (value * 9301 + 49297) % 233280;
    return value / 233280;
  };
  const points: string[] = ["0% 100%", "0% 0%"];
  let x = 0;
  while (x < columns) {
    const width = 1 + Math.floor(random() * 4);
    const depth = Math.floor(random() * 6) * 8;
    const left = ((x / columns) * 100).toFixed(3);
    const right = ((Math.min(columns, x + width) / columns) * 100).toFixed(3);
    points.push(`${left}% ${depth}px`, `${right}% ${depth}px`);
    x += width;
  }
  points.push("100% 0%", "100% 100%");
  return `polygon(${points.join(",")})`;
}

const crowd = ["a_maya", "a_leo", "a_aisha", "a_sam"] as const;

export default function HomePage() {
  return (
    <LandingSession>
      <Home />
    </LandingSession>
  );
}

function Home() {
  return (
    <div className="landing" id="top">
      <style>{previewFontFaces()}</style>
      <LandingMotion />
      <LandingNav />

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <h1 id="hero-title" className="hero-title">
            <span className="hero-word">everyone</span>
            <Sprite name="s_house" eager className="hero-house" />
            <span className="hero-word">hasaweb.site</span>
          </h1>
          <p className="hero-lead">
            a portfolio at yourname.hasaweb.site with your projects, skills and
            links. pick a look, press publish, send the link. no code, no
            hosting, no bill.
          </p>
          <AddressStart variant="hero" />
          <div className="hero-stage" data-progress="">
            <Sprite name="s_cat" eager className="hero-cat-sticker" />
            <div className="hero-stage-frame">
              <Sprite name="x_hero" eager className="hero-stage-art" />
              <div className="hero-neighbours" aria-hidden="true">
                <Sprite name="a_leo" eager />
                <Sprite name="a_aisha" eager />
                <Sprite name="a_sam" eager />
              </div>
              <HeroDemo />
              <p className="hero-toast" aria-hidden="true">
                <span className="live-dot" />
                you&rsquo;re live at <strong>maya.hasaweb.site</strong>
              </p>
            </div>
          </div>
        </section>

        <div className="tapes" aria-hidden="true" data-progress="">
          {[0, 1].map((tape) => (
            <div className="tape" data-tape={tape} key={tape}>
              <div className="tape-track">
                {[0, 1].map((copy) => (
                  <span className="tape-run" key={copy}>
                    {(tape ? [...tapeNames].reverse() : tapeNames).map(
                      (name, index) => (
                        <span className="tape-item" key={name}>
                          <strong>{name}</strong>.hasaweb.site
                          <Sprite
                            name={
                              tapeSprites[
                                (index + tape) % tapeSprites.length
                              ] ?? "s_star"
                            }
                          />
                        </span>
                      ),
                    )}
                    <span className="tape-item" data-you="">
                      <strong>
                        <YourName />
                      </strong>
                      .hasaweb.site
                      <Sprite name="s_sparkles" />
                    </span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <section className="statement" aria-label="How it goes">
          <p data-progress="enter">
            {statement.map((word, index) =>
              word.startsWith("s_") ? (
                <Sprite
                  // biome-ignore lint/suspicious/noArrayIndexKey: Fixed text.
                  key={index}
                  name={word as SpriteName}
                  className="statement-sprite"
                  style={{ "--i": index } as CSSProperties}
                />
              ) : (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: Fixed text.
                  key={index}
                  className="statement-word"
                  style={{ "--i": index } as CSSProperties}
                >
                  {word}{" "}
                </span>
              ),
            )}
          </p>
        </section>

        <section
          id="examples"
          className="section examples"
          aria-labelledby="examples-title"
        >
          <header className="section-heading" data-reveal="">
            <h2 id="examples-title">
              a street full
              <br />
              of websites.
            </h2>
            <div className="section-aside">
              <p>
                same template, six themes, a different person behind every door.
                here are four, and a real one.
              </p>
              <a className="px-tag" data-color="lime" href={EXAMPLE_URL}>
                open the live example ↗
              </a>
            </div>
          </header>
          <div className="street" data-reveal="">
            <div className="street-scene">
              <Sprite name="x_street" className="street-art" />
              <ul className="street-signs">
                {street.map((house, index) => (
                  <li
                    key={house.name ?? "you"}
                    style={{ "--i": index } as CSSProperties}
                  >
                    {house.name === "jun" ? (
                      <span className="street-sign">
                        <strong>jun.hasaweb.site</strong>
                        <span>{house.theme}</span>
                      </span>
                    ) : house.name ? (
                      <a
                        href={`#neighbour-${house.name}`}
                        className="street-sign"
                      >
                        <strong>{house.name}.hasaweb.site</strong>
                        <span>{house.theme}</span>
                      </a>
                    ) : (
                      <a href="#top" className="street-sign" data-you="">
                        <strong>this one?</strong>
                        <span>
                          <YourName />
                          .hasaweb.site
                        </span>
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <ul className="neighbour-cards" aria-label="Sample Websites">
            {neighbours.map((person, index) => (
              <li
                key={person.id}
                id={`neighbour-${person.id}`}
                className="neighbour-card"
                data-reveal=""
                style={
                  {
                    ...previewTokens(person.theme, "light"),
                    "--i": index,
                  } as CSSProperties
                }
              >
                <span
                  className="neighbour-banner"
                  style={{
                    backgroundImage: `url(${spriteUrl(person.banner)})`,
                  }}
                />
                <Sprite name={person.avatar} className="neighbour-avatar" />
                <h3>{person.name}</h3>
                <p>{person.role}</p>
                <p className="neighbour-meta">
                  <span>
                    <span className="neighbour-swatch" />
                    {person.theme}
                  </span>
                  <span>{person.id}.hasaweb.site</span>
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section id="blocks" className="blocks" aria-labelledby="blocks-title">
          <div className="blocks-panel" data-progress="">
            <span className="blocks-bits" aria-hidden="true">
              {Array.from({ length: 28 }, (_, index) => (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: Fixed decoration.
                  key={index}
                  style={
                    {
                      "--x": `${(index * 37) % 100}%`,
                      "--y": `${(index * 61) % 100}%`,
                      "--s": `${6 + ((index * 7) % 4) * 4}px`,
                      "--d": `${0.4 + ((index * 13) % 10) / 10}`,
                    } as CSSProperties
                  }
                />
              ))}
            </span>
            <header className="blocks-heading" data-reveal="">
              <h2 id="blocks-title">stack the blocks you need.</h2>
              <p>your profile sits on top. drag the rest into any order.</p>
            </header>
            <BlockStack />
          </div>
        </section>

        <section
          id="themes"
          className="section themes"
          aria-labelledby="themes-title"
        >
          <header className="section-heading" data-reveal="">
            <h2 id="themes-title">
              customize
              <br />
              to your liking.
              <Sprite name="s_palette" className="themes-palette" />
            </h2>
            <div className="section-aside">
              <p>
                pick a theme, or one color of your own. light and dark versions
                come with it.
              </p>
            </div>
          </header>
          <StyleStudio />
        </section>

        <section className="section cost" aria-labelledby="cost-title">
          <header className="section-heading" data-reveal="">
            <h2 id="cost-title">what it costs.</h2>
            <div className="section-aside">
              <p>
                no card, no trial, no catch at checkout because there is no
                checkout.
              </p>
            </div>
          </header>
          <div className="cost-stage">
            <div className="cost-zero" data-reveal="">
              <p
                className="cost-amount"
                data-progress=""
                style={
                  { "--art": `url(${spriteUrl("x_hero")})` } as CSSProperties
                }
              >
                <span className="cost-amount-shadow" aria-hidden="true">
                  $0
                </span>
                <span className="cost-amount-fill">$0</span>
              </p>
              <ul className="cost-facts">
                <li data-color="green">free to build and publish</li>
                <li data-color="sky">no card to sign up</li>
                <li data-color="pink">one portfolio per person</li>
              </ul>
            </div>
            <Receipt />
          </div>
        </section>

        <section
          id="how-it-works"
          className="section how"
          aria-labelledby="how-title"
        >
          <header className="section-heading" data-reveal="">
            <h2 id="how-title">
              from sign-in to live
              <br />
              in about 15 minutes.
            </h2>
            <div className="section-aside">
              <p>
                sign in with github or google. an address, a profile and one
                link come first, every time. the rest can wait.
              </p>
            </div>
          </header>
          <div className="how-track" data-progress="enter" data-stages="5">
            <div className="road" aria-hidden="true">
              <Sprite name="x_road" className="road-art" />
              {[1, 2, 3, 4].map((step) => (
                <span key={step} className="road-sign" data-step={step}>
                  {step}
                </span>
              ))}
              <span className="road-live">
                <span className="live-dot" />
                live
              </span>
              <Sprite name="a_maya" className="road-walker" />
            </div>
            <ol className="how-steps">
              {steps.map((step, index) => (
                <li
                  key={step.title}
                  className="how-step"
                  data-step={index + 1}
                  style={{ "--i": index } as CSSProperties}
                >
                  <span className="how-step-number" aria-hidden="true">
                    {index + 1}
                  </span>
                  <h3>{step.title}</h3>
                  {step.required && (
                    <span className="how-step-must">required</span>
                  )}
                  <span className="how-step-body" aria-hidden="true">
                    {step.body}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <p className="how-optional" data-reveal="">
            <span className="how-optional-lead">later, if you like:</span>
            <span>
              <Sprite name="s_tools" /> skills
            </span>
            <span>
              <Sprite name="s_box" /> projects
            </span>
            <span>
              <Sprite name="s_github" /> github graph
            </span>
          </p>
        </section>

        <section className="share" aria-labelledby="share-title">
          <div className="share-panel" data-progress="">
            <span className="share-sky" aria-hidden="true">
              <Sprite name="s_cloud" className="share-cloud share-cloud-1" />
              <Sprite name="s_cloud" className="share-cloud share-cloud-2" />
              <Sprite name="s_cloud" className="share-cloud share-cloud-3" />
              <Sprite name="s_cloud" className="share-cloud share-cloud-4" />
              <Sprite name="s_cloud" className="share-cloud share-cloud-5" />
              <Sprite name="s_rocket" className="share-rocket" />
              <Sprite name="s_envelope" className="share-envelope" />
              <Sprite name="s_mailbox" className="share-mailbox" />
            </span>
            <header className="share-heading" data-reveal="">
              <h2 id="share-title">send it to anyone.</h2>
              <p>one link, with your name in it.</p>
            </header>
            <div className="share-postcard-wrap" data-reveal="">
              <ul className="share-tags" aria-label="Where it goes">
                <li>recruiter inbox</li>
                <li>linkedin bio</li>
                <li>the group chat</li>
                <li>github readme</li>
                <li>email signature</li>
              </ul>
              <div className="postcard">
                <p className="postcard-message">
                  hi!
                  <br />
                  <br />i finally made a website. it has my projects, my github
                  graph and a small orange cat.
                  <br />
                  <br />
                  have a look →
                  <br />
                  <br />
                  <span className="postcard-sign">
                    <YourName fallback="maya" />
                  </span>
                </p>
                <div className="postcard-address">
                  <span className="postcard-postmark" aria-hidden="true">
                    hasaweb
                    <br />
                    open
                  </span>
                  <span className="postcard-stamp" aria-hidden="true">
                    <Sprite name="s_house" />
                    <span>$0</span>
                  </span>
                  <span className="postcard-rules" aria-hidden="true" />
                  <p>
                    <span>to</span> anyone with the link
                  </p>
                  <p>
                    <span>at</span>{" "}
                    <strong>
                      <YourName fallback="maya" />
                      .hasaweb.site
                    </strong>
                  </p>
                </div>
              </div>
            </div>
            <ShareBar />
          </div>
        </section>

        <section
          id="questions"
          className="section questions"
          aria-labelledby="questions-title"
        >
          <div className="questions-side" data-reveal="">
            <h2 id="questions-title">questions.</h2>
            <p>
              nothing goes public until you press publish, so signing in to look
              around is safe.
            </p>
            <Sprite name="s_cat" className="questions-cat" />
          </div>
          <div className="faq">
            {questions.map((item, index) => (
              <details
                key={item.question}
                name="faq"
                open={index === 0}
                data-reveal=""
                style={{ "--i": index } as CSSProperties}
              >
                <summary>
                  {item.question}
                  <span className="faq-mark" aria-hidden="true" />
                </summary>
                <p className="faq-answer">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section
          className="move-in"
          aria-labelledby="move-in-title"
          style={{ "--skyline": skyline(7, 60) } as CSSProperties}
          data-progress=""
        >
          <Sprite name="x_sunset" className="move-in-art" />
          <div className="move-in-content" data-reveal="">
            <h2 id="move-in-title">move in.</h2>
            <p>
              your address is waiting. it takes one name and about 15 minutes.
            </p>
            <AddressStart
              variant="closing"
              hint="free, and nothing goes public until you publish"
            />
          </div>
          <div className="move-in-crowd" aria-hidden="true">
            {crowd.map((name, index) => (
              <Sprite
                key={name}
                name={name}
                style={{ "--i": index } as CSSProperties}
              />
            ))}
            <Sprite
              name="s_cat"
              className="move-in-cat"
              style={{ "--i": 4 } as CSSProperties}
            />
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-top">
          <div>
            <Link
              className="landing-logo"
              href="/"
              aria-label="hasaweb.site home"
            >
              <Sprite name="s_house" className="landing-logo-mark" />
              <span>hasaweb.site</span>
            </Link>
            <p>a little website for everyone.</p>
          </div>
          <nav aria-label="Footer">
            <div>
              <p>product</p>
              <a href="#examples">examples</a>
              <a href="#blocks">blocks</a>
              <a href="#themes">themes</a>
              <a href="#how-it-works">how it works</a>
              <a href="#questions">questions</a>
            </div>
            <div>
              <p>account</p>
              <LandingFooterAccount />
              <a href={EXAMPLE_URL}>live example</a>
            </div>
            <div>
              <p>legal</p>
              <Link href="/privacy">privacy</Link>
              <Link href="/terms">terms</Link>
            </div>
          </nav>
        </div>
        <p className="landing-footer-note">
          made in a tiny pixel town by umer aamir. the people and websites on
          this page are samples.
        </p>
        <div className="landing-footer-street" aria-hidden="true" />
      </footer>
    </div>
  );
}
