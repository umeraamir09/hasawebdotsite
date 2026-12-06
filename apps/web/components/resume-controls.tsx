"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { track } from "../lib/analytics-client";
import {
  privateImageUrl,
  resumeFile,
  uploadResume,
} from "../lib/assets/browser";
import type { DraftController } from "../lib/draft/controller";
import { Button, Glyph, Progress, useToast } from "./workbench";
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
  const [over, setOver] = useState(false);
  const toast = useToast();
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
      track("resume_uploaded");
      toast({ message: "Resume uploaded" });
    } catch (cause) {
      if (expected === generation.current) {
        track("resume_upload_failed");
        toast({ message: "Upload failed", tone: "error" });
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
  const tile =
    upload.kind === "uploading"
      ? "uploading"
      : upload.kind === "failed" || upload.kind === "error"
        ? "error"
        : over
          ? "over"
          : file
            ? "filled"
            : "empty";
  return (
    <section
      className="profile-image-control"
      aria-label="Resume PDF"
      data-ph-mask=""
      data-publication-field="resume"
    >
      <h3>Resume PDF</h3>
      {/* The tile is the file input's label: a click, a drop or Enter on the
          focused input picks a file. */}
      <label
        htmlFor={`${id}-file`}
        className="profile-image-preview profile-image-preview-resume"
        data-state={tile}
        onDragOver={(event) => {
          if (disabled || busy || !event.dataTransfer.types.includes("Files"))
            return;
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          setOver(false);
          const dropped = event.dataTransfer.files[0];
          if (disabled || busy || !dropped) return;
          event.preventDefault();
          void select(dropped);
        }}
      >
        {upload.kind === "uploading" ? (
          <span className="profile-image-state">
            <Glyph name="sparkle" />
            <span>
              {upload.progress < 100
                ? `Uploading ${upload.progress}%`
                : "Confirming upload..."}
            </span>
            <Progress
              label="Resume upload"
              value={Math.round(upload.progress / 10)}
              max={10}
              valueText={`${upload.progress}%`}
            />
          </span>
        ) : (
          <span className="profile-image-state">
            <Glyph
              name={
                tile === "error"
                  ? "x"
                  : tile === "over"
                    ? "download"
                    : file
                      ? "file"
                      : "upload"
              }
            />
            <span data-resume-state={file ? "ready" : "empty"}>
              {tile === "over"
                ? "Drop it"
                : file
                  ? "resume.pdf"
                  : "No PDF attached."}
            </span>
            <span className="profile-image-formats" id={`${id}-formats`}>
              PDF · 10 MiB
            </span>
          </span>
        )}
        {tile === "filled" ? (
          <span className="profile-image-edit" aria-hidden="true">
            <Glyph name="pencil" size={16} />
          </span>
        ) : null}
      </label>
      <input
        ref={input}
        id={`${id}-file`}
        type="file"
        className="wb-visually-hidden"
        aria-label={file ? "Replace resume PDF" : "Upload resume PDF"}
        aria-describedby={`${id}-formats`}
        accept="application/pdf,.pdf"
        disabled={disabled || busy}
        onChange={(event) => {
          const selected = event.target.files?.[0];
          event.target.value = "";
          if (selected) void select(selected);
        }}
      />
      {file && (
        <div className="profile-image-actions">
          <a
            className="wb-button"
            data-kind="ghost"
            data-size="m"
            href={privateImageUrl(file.assetId, "resume")}
            download="resume.pdf"
            onClick={(event) => {
              event.preventDefault();
              const href = event.currentTarget.href;
              void fetch(href, { credentials: "same-origin" })
                .then(async (response) => {
                  if (!response.ok) throw new Error(String(response.status));
                  const blob = await response.blob();
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "resume.pdf";
                  link.click();
                  URL.revokeObjectURL(url);
                  track("resume_downloaded");
                })
                .catch(() => {
                  track("resume_download_failed");
                  setUpload({
                    kind: "error",
                    message: "The resume could not be downloaded. Try again.",
                  });
                });
            }}
          >
            <Glyph name="download" size={16} />
            Download draft PDF
          </a>
          <Button
            kind="ghost"
            icon="trash"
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
        </div>
      )}
      <div className="profile-image-status" aria-live="polite" role="status">
        {upload.kind === "uploading" && (
          <Button size="s" kind="ghost" onClick={cancel}>
            Cancel upload
          </Button>
        )}
        {upload.kind === "complete" && (
          <p>Upload complete. Your draft resume is ready.</p>
        )}
      </div>
      {(upload.kind === "failed" || upload.kind === "error") && (
        <div className="profile-image-status" role="alert">
          <p>{upload.message}</p>
          {upload.kind === "failed" && (
            <>
              <Button
                size="s"
                disabled={disabled}
                onClick={() => void send(upload.blob)}
              >
                Retry upload
              </Button>
              <Button
                size="s"
                kind="ghost"
                disabled={disabled}
                onClick={cancel}
              >
                Cancel upload
              </Button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
