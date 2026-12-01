"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import {
  privateImageUrl,
  resumeFile,
  uploadResume,
} from "../lib/assets/browser";
import type { DraftController } from "../lib/draft/controller";
import { Button } from "./workbench";
import "./profile-images.css";

type UploadState =
  | { kind: "idle" }
  | { kind: "uploading"; blob: Blob; progress: number }
  | { kind: "failed"; blob: Blob; message: string }
  | { kind: "error"; message: string }
  | { kind: "complete" };

// The pending-upload key that holds Publish while the PDF uploads.
const PENDING_KEY = "resume";

// Sets or removes the profile's one resume PDF, which the profile's Resume
// link and /resume page use. A failed or cancelled upload never changes the
// current reference.
export function setResumeFile(
  controller: DraftController,
  assetId: string | null,
): void {
  const draft = controller.store.getState().working;
  if (!draft) throw new Error("Open your draft before changing the resume.");
  const { resume: _previous, ...profile } = draft.profile;
  controller.update({
    ...draft,
    profile: assetId ? { ...profile, resume: { assetId } } : profile,
  });
}

export function ResumeUpload({
  controller,
  disabled: blocked,
}: {
  controller: DraftController;
  disabled: boolean;
}) {
  const id = useId();
  const state = useStore(controller.store);
  const disabled =
    blocked || state.suspended || state.error === "owner_changed";
  const live = useRef(disabled);
  live.current = disabled;
  const input = useRef<HTMLInputElement>(null);
  const attempt = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const [upload, setUpload] = useState<UploadState>({ kind: "idle" });
  const pending = upload.kind === "uploading" || upload.kind === "failed";
  useLayoutEffect(() => {
    controller.store.setState((current) => ({
      pendingImages: { ...current.pendingImages, [PENDING_KEY]: pending },
    }));
  }, [controller, pending]);
  useLayoutEffect(
    () => () =>
      controller.store.setState((current) => ({
        pendingImages: { ...current.pendingImages, [PENDING_KEY]: false },
      })),
    [controller],
  );
  useEffect(
    () => () => {
      generation.current++;
      attempt.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!disabled) return;
    generation.current++;
    attempt.current?.abort();
    setUpload({ kind: "idle" });
  }, [disabled]);
  if (!state.working) return null;
  const file = state.working.profile.resume;
  function cancel() {
    generation.current++;
    attempt.current?.abort();
    setUpload({ kind: "idle" });
    requestAnimationFrame(() => input.current?.focus());
  }
  async function send(blob: Blob) {
    const expected = ++generation.current;
    const request = new AbortController();
    attempt.current = request;
    setUpload({ kind: "uploading", blob, progress: 0 });
    try {
      const assetId = await uploadResume({
        blob,
        ownerId: controller.identity.ownerId,
        signal: request.signal,
        onProgress: (progress) => {
          if (expected === generation.current)
            setUpload({ kind: "uploading", blob, progress });
        },
      });
      if (expected !== generation.current || live.current) return;
      try {
        setResumeFile(controller, assetId);
      } catch {
        throw new Error(
          "The PDF is ready but could not be added to your draft. Retry the upload.",
        );
      }
      setUpload({ kind: "complete" });
    } catch (cause) {
      if (expected === generation.current)
        setUpload({
          kind: "failed",
          blob,
          message:
            cause instanceof Error
              ? cause.message
              : "The upload could not finish. Retry the upload.",
        });
    }
  }
  async function select(selected: File) {
    try {
      await send(await resumeFile(selected));
    } catch (cause) {
      setUpload({
        kind: "error",
        message: cause instanceof Error ? cause.message : "Choose a PDF file.",
      });
    }
  }
  const busy = upload.kind === "uploading";
  return (
    <section
      className="resume-upload"
      aria-label="Resume PDF"
      data-publication-field="resume"
    >
      <p className="wb-kicker">Resume PDF</p>
      <p data-resume-state={file ? "ready" : "empty"}>
        {file ? "A PDF is attached." : "No PDF attached."}
      </p>
      <div className="profile-image-actions">
        <label
          className="wb-button profile-image-file"
          data-kind="secondary"
          htmlFor={`${id}-file`}
        >
          {file ? "Replace resume PDF" : "Upload resume PDF"}
        </label>
        <input
          ref={input}
          id={`${id}-file`}
          className="wb-visually-hidden"
          type="file"
          accept="application/pdf,.pdf"
          disabled={disabled || busy}
          aria-describedby={`${id}-formats`}
          onChange={(event) => {
            const selected = event.target.files?.[0];
            event.target.value = "";
            if (selected) void select(selected);
          }}
        />
        {file && (
          <>
            <a
              className="wb-button"
              data-kind="secondary"
              href={privateImageUrl(file.assetId, "resume")}
              download="resume.pdf"
            >
              Download draft PDF
            </a>
            <Button
              kind="secondary"
              disabled={disabled || busy}
              onClick={() => {
                cancel();
                try {
                  setResumeFile(controller, null);
                } catch {
                  setUpload({
                    kind: "error",
                    message:
                      "The resume could not be removed. Reload the editor and retry.",
                  });
                }
              }}
            >
              Remove resume PDF
            </Button>
          </>
        )}
      </div>
      <p id={`${id}-formats`} className="profile-image-note">
        One PDF, up to 10 MiB.
      </p>
      <div aria-live="polite" role="status">
        {upload.kind === "uploading" && (
          <>
            <label htmlFor={`${id}-progress`}>
              {upload.progress < 100
                ? `Uploading ${upload.progress}%`
                : "Confirming upload..."}
            </label>
            <progress id={`${id}-progress`} value={upload.progress} max="100" />
            <Button kind="secondary" onClick={cancel}>
              Cancel upload
            </Button>
          </>
        )}
        {upload.kind === "complete" && (
          <p>Upload complete. Your draft resume is ready.</p>
        )}
      </div>
      {(upload.kind === "failed" || upload.kind === "error") && (
        <div role="alert">
          <p>{upload.message}</p>
          {upload.kind === "failed" && (
            <>
              <Button
                kind="secondary"
                disabled={disabled}
                onClick={() => void send(upload.blob)}
              >
                Retry upload
              </Button>
              <Button kind="secondary" disabled={disabled} onClick={cancel}>
                Cancel upload
              </Button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
