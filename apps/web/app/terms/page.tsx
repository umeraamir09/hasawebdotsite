import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_CONTACT, LegalPage } from "../../components/landing/legal-page";
import "../../components/pixel/pixel.css";
import "../landing.css";
import "../legal.css";

export const metadata: Metadata = {
  title: "Terms of service | hasaweb.site",
  robots: { index: true, follow: true },
};

const mail = <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>;

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="December 5, 2026">
      <p>
        These terms apply when you use hasaweb.site to build and publish a
        portfolio. By signing in you agree to them. Our{" "}
        <Link href="/privacy">privacy policy</Link> explains how we handle
        personal data.
      </p>

      <h2>The service</h2>
      <p>
        hasaweb.site lets you build a portfolio and publish it at your own
        address on hasaweb.site, for free. We may change, limit or stop
        features, and we set limits on storage, uploads, publishing and email to
        keep the service free and running.
      </p>

      <h2>Your account</h2>
      <p>
        You sign in with GitHub or Google and must be at least 13, or the age of
        digital consent where you live. You are responsible for what happens
        through your account. Tell us at {mail} if you think someone else is
        using it.
      </p>

      <h2>Your content</h2>
      <p>
        You own what you put in your portfolio. You give us permission to store
        it, process it and show it publicly once you publish, only as needed to
        run hasaweb.site. That permission ends when you delete the content or
        your account, apart from copies we must keep briefly while deletion
        finishes. You confirm you have the right to publish what you upload.
      </p>

      <h2>Your address</h2>
      <p>
        The address you choose is held for you while you set up and becomes
        yours when you first publish. Published addresses are never given to
        anyone else, even after you delete your account, so nobody can take over
        a link people already trust. We may refuse or reclaim an address that
        impersonates a person, brand or organization.
      </p>

      <h2>Things you must not do</h2>
      <ul>
        <li>Publish anything illegal, or content you have no right to use.</li>
        <li>
          Impersonate someone, or use a portfolio for phishing, scams or
          collecting passwords or payment details.
        </li>
        <li>Spread malware or link to it.</li>
        <li>Harass, threaten or expose private information about others.</li>
        <li>Send spam, including through other owners&apos; contact forms.</li>
        <li>
          Try to break, overload or get around the limits and security of the
          service, or access other people&apos;s accounts or drafts.
        </li>
      </ul>

      <h2>Suspension and ending</h2>
      <p>
        We may suspend a portfolio or account that breaks these terms or puts
        others at risk. A suspended portfolio stops being served at once; its
        draft and address stay. Where we can, we&apos;ll tell you why and how to
        fix it. You can unpublish or delete your account at any time from the
        editor&apos;s Settings.
      </p>

      <h2>Reporting a portfolio</h2>
      <p>
        To report a portfolio that breaks these terms, email {mail} with its
        address and what is wrong.
      </p>

      <h2>No warranty</h2>
      <p>
        hasaweb.site is provided free and as is. We work to keep it available
        and your data safe, but we don&apos;t promise it will always be
        available, error-free or keep every piece of content. Keep your own copy
        of anything important.
      </p>

      <h2>Limitation of liability</h2>
      <p>
        To the extent the law allows, we are not liable for indirect or
        consequential losses, or for lost data, profits or opportunities,
        arising from your use of hasaweb.site. Nothing in these terms limits
        rights you have under laws that cannot be changed by agreement.
      </p>

      <h2>Changes</h2>
      <p>
        When these terms change, we update the date at the top. For changes that
        affect your rights, we&apos;ll tell signed-in owners by email before
        they apply. Using hasaweb.site after that means you accept the new
        terms.
      </p>

      <h2>Contact</h2>
      <p>Questions about these terms: {mail}.</p>
    </LegalPage>
  );
}
