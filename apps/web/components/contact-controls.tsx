"use client";

import { useEffect, useRef, useState } from "react";
import {
  DeliveryError,
  type DeliveryStatus,
  deliveryMessages,
  noticeMessages,
  readDelivery,
  sendTestMessage,
  testOutcomeMessages,
} from "../lib/editor/contact-delivery";
import {
  chooseAccountRecipient,
  RecipientError,
  type RecipientStatus,
  readRecipient,
  recipientMessages,
  requestRecipient,
} from "../lib/editor/contact-recipient";
import { Button, Field, Glyph, StatusPill } from "./workbench";
import "./contact-controls.css";

// Recipient settings for the contact form (Phase 43). The recipient is not
// draft content: it changes immediately and never appears on the portfolio.
// The contact section's panel and the Settings page both show it: a card
// with the address and its state, a form to replace it, and a test send.
export function ContactControls({
  ownerId,
  disabled,
}: {
  ownerId: string;
  disabled: boolean;
}) {
  const [status, setStatus] = useState<RecipientStatus | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  // The address form is open to replace a recipient the owner already has.
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const live = useRef(true);
  const [delivery, setDelivery] = useState<DeliveryStatus | null>(null);
  const [testing, setTesting] = useState(false);
  const [testNotice, setTestNotice] = useState("");
  const [testError, setTestError] = useState("");

  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a Retry changes `attempt` to read the recipient again.
  useEffect(() => {
    live.current = true;
    readRecipient(ownerId).then(
      (value) => live.current && setStatus(value),
      () => live.current && setLoadFailed(true),
    );
    // Delivery status is informational; the panel works without it.
    readDelivery(ownerId).then(
      (value) => live.current && setDelivery(value),
      () => undefined,
    );
    return () => {
      live.current = false;
    };
  }, [ownerId, attempt]);

  // Resolves true when the change went through.
  async function run(work: () => Promise<RecipientStatus>, success: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await work();
      if (!live.current) return false;
      setStatus(next);
      setNotice(success);
      setEmail("");
      setChanging(false);
      return true;
    } catch (failure) {
      if (!live.current) return false;
      const code = failure instanceof RecipientError ? failure.code : null;
      if (failure instanceof RecipientError && failure.status)
        setStatus(failure.status);
      setError(recipientMessages[code ?? "unavailable"]);
      return false;
    } finally {
      if (live.current) setBusy(false);
    }
  }

  async function sendTest() {
    setTesting(true);
    setTestNotice("");
    setTestError("");
    try {
      const result = await sendTestMessage(ownerId);
      if (!live.current) return;
      setDelivery(result);
      if (result.outcome === "failed") setTestError(testOutcomeMessages.failed);
      else setTestNotice(testOutcomeMessages[result.outcome]);
    } catch (failure) {
      if (!live.current) return;
      if (failure instanceof DeliveryError && failure.status)
        setDelivery(failure.status);
      setTestError(
        deliveryMessages[
          failure instanceof DeliveryError ? failure.code : "unavailable"
        ],
      );
    } finally {
      if (live.current) setTesting(false);
    }
  }

  const recipient = status?.recipient ?? null;
  const account = status?.accountEmail ?? null;
  const usingAccount =
    recipient?.state === "verified" &&
    account !== null &&
    recipient.email.toLowerCase() === account.toLowerCase();
  const resend =
    recipient?.state === "pending" || recipient?.state === "unverified";
  const editing = !recipient || changing;
  const pill =
    recipient?.state === "verified"
      ? { status: "live" as const, text: "Confirmed" }
      : recipient?.state === "pending"
        ? { status: "pending" as const, text: "Check inbox" }
        : { status: "issue" as const, text: "Not confirmed" };
  return (
    <section
      aria-label="Contact form controls"
      className="section-editor contact-controls"
    >
      <h3 className="section-editor-kicker">Recipient</h3>
      {!status && !loadFailed && (
        <div className="contact-card contact-card-loading" aria-hidden="true" />
      )}
      {loadFailed && (
        <div className="draft-unavailable" role="alert">
          <p>{recipientMessages.unavailable}</p>
          <Button
            kind="secondary"
            size="s"
            onClick={() => {
              setLoadFailed(false);
              setAttempt(attempt + 1);
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {status && recipient && (
        <div
          className="contact-card contact-recipient"
          data-recipient-state={recipient.state}
        >
          <span className="contact-card-mark" aria-hidden="true">
            <Glyph name="mail" size={18} />
          </span>
          <span className="contact-card-body">
            <span className="wb-visually-hidden">Messages go to </span>
            <strong className="contact-card-email">{recipient.email}</strong>
            <StatusPill status={pill.status}>{pill.text}</StatusPill>
          </span>
          {!changing && (
            <Button
              kind="ghost"
              size="s"
              icon="pencil"
              disabled={disabled || busy}
              onClick={() => setChanging(true)}
            >
              Change
            </Button>
          )}
        </div>
      )}
      {status && !recipient && (
        <div
          className="contact-card contact-recipient"
          data-recipient-state="none"
        >
          <span className="contact-card-mark" aria-hidden="true">
            <Glyph name="mail" size={18} />
          </span>
          <span className="contact-card-body">
            <span className="contact-card-empty">No recipient</span>
            <StatusPill status="issue">Needed to publish</StatusPill>
          </span>
        </div>
      )}
      {status && recipient && resend && !changing && (
        <Button
          kind="secondary"
          icon="mail"
          className="contact-wide"
          loading={busy}
          disabled={disabled}
          onClick={() =>
            run(
              () => requestRecipient(ownerId, recipient.email),
              "Confirmation link sent. Check that inbox.",
            )
          }
        >
          Send a new link
        </Button>
      )}
      {status && editing && (
        <form
          className="contact-recipient-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () => requestRecipient(ownerId, email.trim()),
              "Confirmation link sent. Check that inbox.",
            );
          }}
        >
          <Field
            label={recipient ? "New address" : "Recipient address"}
            lead="mail"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            disabled={disabled || busy}
            onChange={(event) => setEmail(event.target.value)}
          />
          <div className="contact-form-actions">
            <Button
              type="submit"
              kind="primary"
              loading={busy}
              disabled={disabled || !email.trim()}
            >
              Send confirmation link
            </Button>
            {recipient && (
              <Button
                kind="ghost"
                disabled={busy}
                onClick={() => {
                  setChanging(false);
                  setEmail("");
                }}
              >
                Cancel
              </Button>
            )}
          </div>
          {account && !usingAccount && (
            <button
              type="button"
              className="contact-suggestion"
              disabled={disabled || busy}
              onClick={() =>
                void run(
                  () => chooseAccountRecipient(ownerId),
                  "Your account email is now the recipient.",
                )
              }
            >
              <Glyph name="user" size={16} />
              <span>
                Use my account email <strong>{account}</strong>
              </span>
            </button>
          )}
        </form>
      )}
      <p role="status" className="section-editor-status">
        {busy ? "" : notice}
      </p>
      {error && (
        <p role="alert" className="contact-error">
          {error}
        </p>
      )}
      <section aria-label="Message delivery" className="contact-delivery">
        <h3 className="section-editor-kicker">Delivery</h3>
        <Button
          kind="secondary"
          icon="mail"
          className="contact-wide"
          loading={testing}
          disabled={disabled || recipient?.state !== "verified"}
          onClick={() => void sendTest()}
        >
          {testing ? "Sending..." : "Send test message"}
        </Button>
        <p
          role="status"
          className="section-editor-status"
          data-test-message-status=""
        >
          {testing ? "" : testNotice}
        </p>
        {testError && (
          <p role="alert" className="contact-error">
            {testError}
          </p>
        )}
        {delivery && delivery.delivering > 0 && (
          <p className="section-editor-status">
            {delivery.delivering === 1
              ? "1 message is being delivered."
              : `${delivery.delivering} messages are being delivered.`}
          </p>
        )}
        {delivery && delivery.failures.length > 0 && (
          <>
            <h4 className="contact-failures-title">Undelivered messages</h4>
            <ul aria-label="Undelivered messages" className="contact-failures">
              {delivery.failures.map((failure) => (
                <li
                  key={`${failure.acceptedAt}-${failure.failedAt}`}
                  data-notice={failure.notice}
                >
                  A message sent on{" "}
                  {new Date(failure.acceptedAt).toLocaleString()} couldn't be
                  delivered and is no longer kept.{" "}
                  {noticeMessages[failure.notice]}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </section>
  );
}
