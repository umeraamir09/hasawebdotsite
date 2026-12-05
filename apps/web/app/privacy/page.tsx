import type { Metadata } from "next";
import { AnalyticsChoice } from "../../components/analytics-choice";
import { LEGAL_CONTACT, LegalPage } from "../../components/landing/legal-page";
import "../../components/pixel/pixel.css";
import "../landing.css";
import "../legal.css";

export const metadata: Metadata = {
  title: "Privacy policy | hasaweb.site",
  robots: { index: true, follow: true },
};

const mail = <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>;

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 5, 2026">
      <p>
        hasaweb.site is a free portfolio builder. This page explains what we
        collect when you sign in, build a portfolio or visit one, what we do
        with it, and how to delete it. We don&apos;t sell personal data or show
        ads. Published portfolios have no analytics. The hasaweb.site marketing
        pages and the signed-in app use the product analytics described below.
      </p>

      <h2>When you join the waitlist</h2>
      <p>
        We store the email address you enter and the time you entered it, and
        use it only to tell you when hasaweb.site opens. Ask us at {mail} and we
        remove it.
      </p>

      <h2>When you sign in</h2>
      <p>
        You sign in with GitHub or Google. From that provider we receive your
        name, email address, profile photo and account ID. We ask for no other
        permissions at sign-in. We keep a session record and set one secure,
        HTTP-only cookie on hasaweb.site to keep you signed in. We don&apos;t
        receive or store your GitHub or Google password.
      </p>

      <h2>What you put in your portfolio</h2>
      <ul>
        <li>
          The text, links, projects, work history, skills and appearance choices
          you enter, and the images and resume PDF you upload. Images are
          cropped and re-encoded in your browser before upload, which removes
          their location and camera metadata.
        </li>
        <li>
          Drafts are private to you. Only what you publish is public, at your
          address on hasaweb.site, and anyone on the internet can see it and
          search engines can index it.
        </li>
        <li>
          Your browser keeps a recovery copy of unsaved edits on your own device
          so a closed tab doesn&apos;t lose work.
        </li>
        <li>
          If you enter a location, we send that text to Open-Meteo&apos;s
          geocoding service to find your time zone. If you add skills, we fetch
          their logos from Iconify by icon name.
        </li>
      </ul>

      <h2>GitHub activity</h2>
      <p>
        If you add a GitHub contribution graph for a public account, we read
        that account&apos;s public contribution calendar. If you choose to show
        private activity, you grant a separate GitHub permission. We store that
        access token encrypted, use it only to refresh your graph, and revoke it
        when you remove the graph, disconnect GitHub or delete your account.
      </p>

      <h2>Contact form messages</h2>
      <p>
        If you turn on the contact form, you confirm the email address that
        receives messages. It is never shown on your published pages. When a
        visitor sends a message, we collect their name, email address and
        message, check the request with Cloudflare Turnstile to stop spam, and
        deliver it to your confirmed address. We keep the message only until it
        is delivered or delivery fails, then delete its content. To limit abuse,
        we count submissions per visitor using a one-way hash of the portfolio
        and the visitor&apos;s IP address, never the address itself.
      </p>

      <h2>Visitors to published portfolios</h2>
      <p>
        Published portfolios set no cookies and load no trackers. A
        visitor&apos;s light or dark mode choice is saved in their own browser.
      </p>

      <h2>Product analytics</h2>
      <p>
        On hasaweb.site itself (the marketing pages, sign-in, the setup guide
        and the editor) we use PostHog, hosted in the EU, to see how the product
        is used and what breaks. A published portfolio at username.hasaweb.site
        is not part of this. It still sets no cookies and loads no trackers.
      </p>
      <p>On hasaweb.site we record:</p>
      <ul>
        <li>
          Page views, the referring site, and campaign parameters from the
          address you opened (utm_source, utm_medium and utm_campaign). The
          referrer is kept without its query string.
        </li>
        <li>
          Country and city. PostHog derives them from the connection address and
          then discards that address. We do not store the IP address.
        </li>
        <li>
          Product actions such as signing up, signing in, finishing setup,
          publishing, unpublishing, and uploading or downloading a resume. The
          event names the action. It does not include portfolio text, the resume
          file, or your email address.
        </li>
        <li>Page load timing, and product actions that fail.</li>
        <li>JavaScript errors and Worker errors, with a stack trace.</li>
        <li>
          A session recording used to debug problems. Text you type, file names
          and the portfolio preview are masked or left out.
        </li>
        <li>
          Feedback you send with the Feedback button. The note is whatever you
          type. Please don&apos;t include your resume or personal details. We
          read it in PostHog and can&apos;t reply from there.
        </li>
      </ul>
      <p>
        If you are signed in, events use your account&apos;s internal id. We do
        not send your name, email address or portfolio text. A browser that
        sends Do Not Track is left out. You can also turn product analytics off
        for this browser. That choice stays in this browser.
      </p>
      <AnalyticsChoice />

      <h2>Service providers</h2>
      <ul>
        <li>
          Cloudflare runs our servers, database and file storage, the Turnstile
          check and the delivery network.
        </li>
        <li>
          PostHog processes the product analytics above. It does not receive
          published-portfolio traffic.
        </li>
        <li>Resend sends our emails.</li>
        <li>GitHub and Google provide sign-in.</li>
        <li>
          Open-Meteo and Iconify answer time zone and logo lookups as described
          above.
        </li>
      </ul>
      <p>
        These providers may process data outside your country. They receive only
        what they need to do their part.
      </p>

      <h2>Logs and abuse handling</h2>
      <p>
        Our servers keep short-lived technical logs (request paths, errors and
        timings) to keep the service running. If someone reports a portfolio for
        abuse, we may suspend it and look up the owner&apos;s email address to
        contact them. Each lookup is recorded without the email address, and
        those records are deleted after 90 days.
      </p>

      <h2>Deleting your data</h2>
      <ul>
        <li>
          Unpublish takes your public pages and uploaded files offline and keeps
          your draft.
        </li>
        <li>
          Delete account (Settings, Danger zone) permanently removes your
          account, drafts, uploads, published pages, GitHub access and contact
          records. A published address stays reserved with no owner afterwards,
          so nobody else can take it and pretend to be you.
        </li>
        <li>
          If you can&apos;t sign in any more, email {mail} and we&apos;ll help.
        </li>
      </ul>

      <h2>Your rights</h2>
      <p>
        You can ask to see, correct, export or delete your personal data, or
        object to how we use it, by emailing {mail}. We answer within 30 days.
      </p>

      <h2>Children</h2>
      <p>
        hasaweb.site is not meant for children under 13, or under the age of
        digital consent where you live. If you think a child has given us
        personal data, email {mail} and we&apos;ll delete it.
      </p>

      <h2>Changes</h2>
      <p>
        When this policy changes, we update the date at the top. If a change
        affects how we use data you already gave us, we&apos;ll tell signed-in
        owners by email before it applies.
      </p>

      <h2>Contact</h2>
      <p>Questions about privacy: {mail}.</p>
    </LegalPage>
  );
}
