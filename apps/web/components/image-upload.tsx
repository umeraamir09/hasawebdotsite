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
import { Button, Field, Glyph, Progress, useToast } from "./workbench";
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
  const toast = useToast();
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
      toast({ message: "Image uploaded" });
    } catch (cause) {
      if (expected === generation.current) {
        toast({ message: "Upload failed", tone: "error" });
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
    // A file dropped on the picture.
    drop(selected: File) {
      trigger.current = file.current;
      void select(selected);
    },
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
  uploadButton = false,
  actions,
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
  // Adds an Upload button beside the tile, for tiles too small to read as one.
  uploadButton?: boolean;
  // More buttons for the actions row.
  actions?: ReactNode;
}) {
  const id = useId();
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const upload = useImageUpload({
    purpose,
    value,
    ownerId,
    providerPortfolioId,
    disabled,
    onReady,
    onPendingChange,
  });
  const { state, busy, file, cancel } = upload;
  const uncropped = UNCROPPED.has(purpose);
  const broken = value !== undefined && unavailable === value.assetId;
  const picture =
    state.kind === "uploading"
      ? "uploading"
      : state.kind === "failed" || state.kind === "error"
        ? "error"
        : over
          ? "over"
          : value && !broken
            ? "filled"
            : "empty";
  return (
    <section
      className="profile-image-control"
      aria-label={/ image$/i.test(label) ? label : `${label} image`}
    >
      <h3>{label}</h3>
      {/* The tile is the file input's label: a click, a drop or Enter on the
          focused input picks a file. */}
      <label
        htmlFor={`${id}-file`}
        className={`profile-image-preview profile-image-preview-${purpose}`}
        data-state={picture}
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
          upload.drop(dropped);
        }}
      >
        {state.kind === "uploading" ? (
          <span className="profile-image-state">
            <Glyph name="sparkle" />
            <span>
              {state.progress < 100
                ? `Uploading ${state.progress}%`
                : "Confirming upload..."}
            </span>
            <Progress
              label={`${label} upload`}
              value={Math.round(state.progress / 10)}
              max={10}
              valueText={`${state.progress}%`}
            />
          </span>
        ) : value && !broken ? (
          <img
            src={privateImageUrl(value.assetId, purpose)}
            alt={description}
            onError={() => setUnavailable(value.assetId)}
          />
        ) : !value && fallback && picture === "empty" ? (
          fallback
        ) : (
          <span className="profile-image-state">
            <Glyph
              name={
                picture === "error" || broken
                  ? "x"
                  : picture === "over"
                    ? "download"
                    : "upload"
              }
            />
            <span>
              {broken
                ? "Image unavailable"
                : picture === "over"
                  ? "Drop it"
                  : `Add your ${noun}`}
            </span>
            <span className="profile-image-formats" id={`${id}-formats`}>
              JPEG, PNG or WebP · 5 MiB
            </span>
          </span>
        )}
        {picture === "filled" ? (
          <span className="profile-image-edit" aria-hidden="true">
            <Glyph name="pencil" size={16} />
          </span>
        ) : null}
      </label>
      <input
        ref={file}
        id={`${id}-file`}
        type="file"
        className="wb-visually-hidden"
        aria-label={value ? `Replace ${noun}` : `Upload ${noun}`}
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || busy}
        onChange={upload.choose}
      />
      <div className="profile-image-actions">
        {uploadButton && (
          <Button
            kind="secondary"
            size="s"
            icon="upload"
            loading={busy}
            disabled={disabled}
            onClick={() => file.current?.click()}
          >
            {value ? `Replace ${noun}` : `Upload ${noun}`}
          </Button>
        )}
        {actions}
        {providerPortfolioId && (
          <Button
            kind="ghost"
            icon="user"
            disabled={disabled || busy}
            onClick={() => void upload.importPhoto()}
          >
            Use my account photo
          </Button>
        )}
        {broken && (
          <Button
            kind="ghost"
            icon="refresh"
            disabled={disabled || busy}
            onClick={() => setUnavailable(null)}
          >
            Retry {noun} preview
          </Button>
        )}
        {value && !uncropped && (
          <Button
            kind="ghost"
            icon="image"
            disabled={disabled || busy}
            onClick={() => void upload.cropExisting()}
          >
            Crop {noun}
          </Button>
        )}
        {value && (
          <Button
            kind="ghost"
            icon="trash"
            disabled={disabled || busy}
            onClick={() => {
              cancel();
              onRemove();
            }}
          >
            Remove {noun}
            {purpose === "project" ? " image" : ""}
          </Button>
        )}
      </div>
      {value && describe && (
        <Field
          label={`${label} description`}
          value={description}
          disabled={disabled}
          error={descriptionInvalid ? "Not saved yet." : undefined}
          onChange={(event) => onDescription(event.target.value)}
        />
      )}
      <div className="profile-image-status" aria-live="polite" role="status">
        {state.kind === "loading" && (
          <>
            <p>Opening image...</p>
            <Button size="s" kind="ghost" onClick={cancel}>
              Cancel image selection
            </Button>
          </>
        )}
        {state.kind === "uploading" && (
          <Button size="s" kind="ghost" onClick={cancel}>
            Cancel upload
          </Button>
        )}
        {state.kind === "complete" && (
          <p>Upload complete. Your draft image is ready.</p>
        )}
      </div>
      {(state.kind === "failed" || state.kind === "error") && (
        <div className="profile-image-status" role="alert">
          <p>{state.message}</p>
          {state.kind === "failed" && (
            <>
              <Button
                size="s"
                disabled={disabled}
                onClick={() => void upload.upload(state.blob)}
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
      {upload.cropDialog}
    </section>
  );
}
