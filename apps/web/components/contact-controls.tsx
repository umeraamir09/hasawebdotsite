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
import { Button, Field } from "./workbench";

// Recipient settings for the contact form (Phase 43). The recipient is not
// draft content: it changes immediately and never appears on the portfolio.
// The contact section's panel and the Settings page both show it.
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

  async function run(work: () => Promise<RecipientStatus>, success: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await work();
      if (!live.current) return;
      setStatus(next);
      setNotice(success);
      setEmail("");
    } catch (failure) {
      if (!live.current) return;
      const code = failure instanceof RecipientError ? failure.code : null;
      if (failure instanceof RecipientError && failure.status)
        setStatus(failure.status);
      setError(recipientMessages[code ?? "unavailable"]);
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
  return (
    <section
      aria-label="Contact form controls"
      className="section-editor contact-controls"
    >
      <h3 className="section-editor-kicker">Recipient</h3>
      {!status && !loadFailed && <p>Loading your recipient...</p>}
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
      {status && (
        <p
          className="contact-recipient"
          data-recipient-state={recipient?.state ?? "none"}
        >
          {!recipient &&
            "No recipient yet. The form can't be published until you choose and confirm one."}
          {recipient?.state === "verified" && (
            <>
              Messages go to <strong>{recipient.email}</strong>. Confirmed.
            </>
          )}
          {recipient?.state === "pending" && (
            <>
              We sent a confirmation link to <strong>{recipient.email}</strong>.
              Open it to confirm. The form can't be published until then.
            </>
          )}
          {recipient?.state === "unverified" && (
            <>
              <strong>{recipient.email}</strong> isn't confirmed. Send a new
              link to confirm it. The form can't be published until then.
            </>
          )}
        </p>
      )}
      {status && account && !usingAccount && (
        <Button
          kind="secondary"
          icon="user"
          disabled={disabled || busy}
          onClick={() =>
            run(
              () => chooseAccountRecipient(ownerId),
              "Your account email is now the recipient.",
            )
          }
        >
          Use my account email ({account})
        </Button>
      )}
      {status && (
        <form
          className="contact-recipient-form"
          onSubmit={(event) => {
            event.preventDefault();
            const value = email.trim() || recipient?.email || "";
            void run(
              () => requestRecipient(ownerId, value),
              "Confirmation link sent. Check that inbox.",
            );
          }}
        >
          <Field
            label={recipient ? "Use a different address" : "Recipient address"}
            lead="mail"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            disabled={disabled || busy}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button
            type="submit"
            kind="primary"
            disabled={
              disabled ||
              busy ||
              (!email.trim() &&
                recipient?.state !== "pending" &&
                recipient?.state !== "unverified")
            }
          >
            {email.trim() || !recipient || recipient.state === "verified"
              ? "Send confirmation link"
              : "Send a new link"}
          </Button>
        </form>
      )}
      <p role="status" className="section-editor-status">
        {busy ? "Working..." : notice}
      </p>
      {error && <p role="alert">{error}</p>}
      <section aria-label="Message delivery">
        <h3 className="section-editor-kicker">Delivery</h3>
        <Button
          kind="secondary"
          icon="mail"
          disabled={disabled || testing || recipient?.state !== "verified"}
          onClick={() => void sendTest()}
        >
          Send test message
        </Button>
        <p
          role="status"
          className="section-editor-status"
          data-test-message-status=""
        >
          {testing ? "Sending a test message..." : testNotice}
        </p>
        {testError && <p role="alert">{testError}</p>}
        {delivery && delivery.delivering > 0 && (
          <p className="section-editor-status">
            {delivery.delivering === 1
              ? "1 message is being delivered."
              : `${delivery.delivering} messages are being delivered.`}
          </p>
        )}
        {delivery && delivery.failures.length > 0 && (
          <>
            <h4>Undelivered messages</h4>
            <ul aria-label="Undelivered messages">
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
