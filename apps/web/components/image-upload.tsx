"use client";

import type { ImageReference } from "@hasaweb/schema";
import {
  type ChangeEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  privateImageUrl,
  readPrivateImage,
  readProviderPhoto,
  uploadImage,
} from "../lib/assets/browser";
import {
  type CropPurpose,
  type LocalImage,
  openLocalImage,
} from "../lib/assets/crop";
import { ImageCropDialog } from "./image-crop-dialog";
import "./profile-images.css";

type UploadState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "cropping"; image: LocalImage }
  | { kind: "uploading"; blob: Blob; progress: number }
  | { kind: "failed"; blob: Blob; message: string }
  | { kind: "error"; message: string }
  | { kind: "complete" };

export type UploadPurpose = CropPurpose | "project" | "case_study" | "logo";
// These keep the validated upload as supplied. The others have a crop shape.
const UNCROPPED = new Set<UploadPurpose>(["project", "case_study", "logo"]);
const hasCropShape = (purpose: UploadPurpose): purpose is CropPurpose =>
  !UNCROPPED.has(purpose);

// Selection, cropping, upload, retry and cancellation for one image slot.
// `ImageUpload` and the editor's image slots present it differently.
export function useImageUpload({
  purpose,
  value,
  ownerId,
  providerPortfolioId,
  disabled,
  onReady,
  onPendingChange,
  returnFocus,
}: {
  purpose: UploadPurpose;
  value: ImageReference | undefined;
  ownerId: string;
  providerPortfolioId?: string | undefined;
  disabled: boolean;
  onReady(assetId: string): void;
  onPendingChange?: ((pending: boolean) => void) | undefined;
  // Where focus goes when the owner cancels, when not the invoking control.
  returnFocus?: (() => HTMLElement | null | undefined) | undefined;
}) {
  const file = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const attempt = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const [state, setState] = useState<UploadState>({ kind: "idle" });
  const current = useRef({ disabled, onReady, onPendingChange });
  current.current = { disabled, onReady, onPendingChange };
  const pending =
    state.kind === "loading" ||
    state.kind === "cropping" ||
    state.kind === "uploading" ||
    state.kind === "failed";
  useLayoutEffect(() => {
    current.current.onPendingChange?.(pending);
  }, [pending]);
  useLayoutEffect(() => () => current.current.onPendingChange?.(false), []);
  const localImage = state.kind === "cropping" ? state.image : null;
  useEffect(() => () => localImage?.release(), [localImage]);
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
    setState({ kind: "idle" });
  }, [disabled]);
  function cancel() {
    generation.current++;
    attempt.current?.abort();
    setState({ kind: "idle" });
    requestAnimationFrame(() => {
      const target = returnFocus?.() ?? trigger.current;
      if (target?.isConnected) target.focus();
      else file.current?.focus();
    });
  }
  function rememberTrigger() {
    trigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  }
  async function select(blob: Blob) {
    const expected = ++generation.current;
    setState({ kind: "loading" });
    try {
      const image = await openLocalImage(blob);
      if (expected !== generation.current || current.current.disabled)
        image.release();
      else if (UNCROPPED.has(purpose)) {
        image.release();
        await upload(blob);
      } else setState({ kind: "cropping", image });
    } catch (cause) {
      if (expected === generation.current)
        setState({
          kind: "error",
          message:
            cause instanceof Error ? cause.message : "Choose another image.",
        });
    }
  }
  async function cropExisting() {
    if (!value) return;
    rememberTrigger();
    const expected = ++generation.current;
    const request = new AbortController();
    attempt.current = request;
    setState({ kind: "loading" });
    try {
      const blob = await readPrivateImage({
        id: value.assetId,
        purpose,
        ownerId,
        signal: request.signal,
      });
      if (expected === generation.current) await select(blob);
    } catch (cause) {
      if (expected === generation.current)
        setState({
          kind: "error",
          message:
            cause instanceof Error
              ? cause.message
              : "Select the original image again.",
        });
    }
  }
  async function importPhoto() {
    if (!providerPortfolioId) return;
    rememberTrigger();
    const expected = ++generation.current;
    const request = new AbortController();
    attempt.current = request;
    setState({ kind: "loading" });
    try {
      const blob = await readProviderPhoto({
        ownerId,
        portfolioId: providerPortfolioId,
        signal: request.signal,
      });
      if (expected === generation.current) await select(blob);
    } catch (cause) {
      if (expected === generation.current)
        setState({
          kind: "error",
          message:
            cause instanceof Error
              ? cause.message
              : "Upload an image or try importing your account photo again.",
        });
    }
  }
  async function upload(blob: Blob) {
    const expected = ++generation.current;
    const request = new AbortController();
    attempt.current = request;
    setState({ kind: "uploading", blob, progress: 0 });
    try {
      const assetId = await uploadImage({
        blob,
        purpose,
        ownerId,
        signal: request.signal,
        onProgress: (progress) => {
          if (expected === generation.current)
            setState({ kind: "uploading", blob, progress });
        },
      });
      if (expected !== generation.current || current.current.disabled) return;
      current.current.onReady(assetId);
      setState({ kind: "complete" });
    } catch (cause) {
      if (expected === generation.current)
        setState({
          kind: "failed",
          blob,
          message:
            cause instanceof Error
              ? cause.message
              : "The upload could not finish. Retry the upload.",
        });
    }
  }
  const busy = state.kind === "loading" || state.kind === "uploading";
  return {
    state,
    busy,
    file,
    cancel,
    cropExisting,
    importPhoto,
    upload,
    // The file input's change handler.
    choose(event: ChangeEvent<HTMLInputElement>) {
      trigger.current = event.currentTarget;
      const selected = event.target.files?.[0];
      event.target.value = "";
      if (selected) void select(selected);
    },
    cropDialog:
      state.kind === "cropping" && hasCropShape(purpose) ? (
        <ImageCropDialog
          image={state.image}
          purpose={purpose}
          onCancel={cancel}
          onApply={(blob) => void upload(blob)}
        />
      ) : null,
  };
}

export function ImageUpload({
  label,
  purpose,
  noun = purpose,
  value,
  description,
  describe = true,
  descriptionInvalid = false,
  fallback,
  ownerId,
  providerPortfolioId,
  disabled,
  onReady,
  onRemove,
  onDescription,
  onPendingChange,
}: {
  label: string;
  purpose: UploadPurpose;
  noun?: string;
  value: ImageReference | undefined;
  description: string;
  // Off for images whose surface has no description field (sharing image).
  describe?: boolean;
  descriptionInvalid?: boolean;
  // Drawn in the preview while no image is set.
  fallback?: ReactNode;
  ownerId: string;
  providerPortfolioId?: string;
  disabled: boolean;
  onReady(assetId: string): void;
  onRemove(): void;
  onDescription(value: string): void;
  onPendingChange?(pending: boolean): void;
}) {
  const id = useId();
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const {
    state,
    busy,
    file,
    cancel,
    cropExisting,
    importPhoto,
    upload,
    choose,
    cropDialog,
  } = useImageUpload({
    purpose,
    value,
    ownerId,
    providerPortfolioId,
    disabled,
    onReady,
    onPendingChange,
  });

  // Project and case-study images keep the validated, re-encoded upload as
  // supplied. Avatar, banner, Face Reveal and sharing images have fixed
  // crop shapes.
  const uncropped = UNCROPPED.has(purpose);
  return (
    <section
      className="profile-image-control"
      aria-label={/ image$/i.test(label) ? label : `${label} image`}
    >
      <h3>{label}</h3>
      <div className={`profile-image-preview profile-image-preview-${purpose}`}>
        {value && unavailable !== value.assetId ? (
          <img
            src={privateImageUrl(value.assetId, purpose)}
            alt={description}
            onError={() => setUnavailable(value.assetId)}
          />
        ) : !value && fallback ? (
          fallback
        ) : (
          <span>
            {value
              ? "Image unavailable. Retry the preview or replace it."
              : `Add your ${noun}`}
          </span>
        )}
      </div>
      <div className="profile-image-actions">
        {providerPortfolioId && (
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => void importPhoto()}
          >
            Use my account photo
          </button>
        )}
        {value && unavailable === value.assetId && (
          <button
            type="button"
            disabled={disabled || busy}
            onClick={() => setUnavailable(null)}
          >
            Retry {noun} preview
          </button>
        )}
        <label className="profile-image-file" htmlFor={`${id}-file`}>
          {value ? `Replace ${noun}` : `Upload ${noun}`}
        </label>
        <input
          ref={file}
          id={`${id}-file`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled || busy}
          aria-describedby={`${id}-formats`}
          onChange={choose}
        />
        {value && (
          <>
            {!uncropped && (
              <button
                type="button"
                disabled={disabled || busy}
                onClick={() => void cropExisting()}
              >
                Crop {noun}
              </button>
            )}
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => {
                cancel();
                onRemove();
              }}
            >
              Remove {noun}
              {purpose === "project" ? " image" : ""}
            </button>
          </>
        )}
      </div>
      <p id={`${id}-formats`} className="profile-image-note">
        JPEG, PNG or WebP. Up to 5 MiB.{" "}
        {uncropped
          ? "The supplied image is saved without cropping."
          : "Only the finished crop is saved."}
      </p>
      {providerPortfolioId && (
        <p className="profile-image-note">
          Review your sign-in photo in the crop dialog. Apply crop accepts it
          for your avatar. Cancel keeps your current image.
        </p>
      )}
      {value && describe && (
        <div className="editor-field">
          <label htmlFor={`${id}-description`}>{label} description</label>
          <input
            id={`${id}-description`}
            value={description}
            disabled={disabled}
            onChange={(event) => onDescription(event.target.value)}
            aria-invalid={descriptionInvalid}
            aria-describedby={`${id}-description-note${descriptionInvalid ? ` ${id}-description-local` : ""}`}
          />
          <p className="profile-image-note" id={`${id}-description-note`}>
            Describe meaningful content. Leave this empty if the image is
            decorative.
          </p>
          {descriptionInvalid && (
            <p className="editor-input-note" id={`${id}-description-local`}>
              Unfinished input stays in this browser. The preview keeps the last
              valid description.
            </p>
          )}
        </div>
      )}
      <div aria-live="polite" role="status">
        {state.kind === "loading" && (
          <>
            <p>Opening image...</p>
            <button type="button" onClick={cancel}>
              Cancel image selection
            </button>
          </>
        )}
        {state.kind === "uploading" && (
          <>
            <label htmlFor={`${id}-progress`}>
              {state.progress < 100
                ? `Uploading ${state.progress}%`
                : "Confirming upload..."}
            </label>
            <progress id={`${id}-progress`} value={state.progress} max="100" />
            <button type="button" onClick={cancel}>
              Cancel upload
            </button>
          </>
        )}
        {state.kind === "complete" && (
          <p>Upload complete. Your draft image is ready.</p>
        )}
      </div>
      {(state.kind === "failed" || state.kind === "error") && (
        <div role="alert">
          <p>{state.message}</p>
          {state.kind === "failed" && (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => void upload(state.blob)}
              >
                Retry upload
              </button>
              <button type="button" disabled={disabled} onClick={cancel}>
                Cancel upload
              </button>
            </>
          )}
        </div>
      )}
      {cropDialog}
    </section>
  );
}
