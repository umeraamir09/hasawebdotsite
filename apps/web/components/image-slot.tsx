// biome-ignore-all lint/performance/noImgElement: Private owner images come from the authorized asset route; Cloudflare image optimization is disabled.
"use client";

import type { DecorationModel } from "@hasaweb/components";
import type { ImageReference } from "@hasaweb/schema";
import { useId, useRef, useState } from "react";
import { privateImageUrl } from "../lib/assets/browser";
import { EditorAvatar } from "./editor-avatar";
import { type UploadPurpose, useImageUpload } from "./image-upload";
import {
  Button,
  Field,
  Glyph,
  IconButton,
  Popover,
  Progress,
} from "./workbench";

// An editor image (Figma 409:2175): the picture itself with a camera button.
// The button picks a file when the slot is empty and otherwise opens the
// image's options: replace, crop, description and remove. Upload progress
// and errors show beside the picture.
export function ImageSlot({
  label,
  purpose,
  noun,
  variant,
  value,
  description,
  descriptionInvalid,
  ownerId,
  providerPortfolioId,
  disabled,
  decoration,
  onReady,
  onRemove,
  onDescription,
  onPendingChange,
}: {
  label: string;
  purpose: UploadPurpose;
  noun: string;
  variant: "banner" | "avatar" | "tile";
  value: ImageReference | undefined;
  description: string;
  descriptionInvalid: boolean;
  ownerId: string;
  providerPortfolioId?: string | undefined;
  disabled: boolean;
  // When the avatar wears a catalog decoration, the picture is the shared
  // portfolio avatar so the sidebar plays the same animation as the preview.
  decoration?: DecorationModel | undefined;
  onReady(assetId: string): void;
  onRemove(): void;
  onDescription(value: string): void;
  onPendingChange(pending: boolean): void;
}) {
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [options, setOptions] = useState(false);
  const [over, setOver] = useState(false);
  const inputId = useId();
  const picture = useRef<HTMLDivElement>(null);
  // The options close as an action starts, so focus returns to the camera.
  const camera = () =>
    picture.current?.querySelector<HTMLElement>(".image-slot-camera");
  const upload = useImageUpload({
    returnFocus: camera,
    purpose,
    value,
    ownerId,
    providerPortfolioId,
    disabled,
    onReady,
    onPendingChange,
  });
  const { state, busy } = upload;
  const uncropped = purpose === "project" || purpose === "case_study";
  const close = () => {
    camera()?.focus();
    setOptions(false);
  };
  const pickFile = () => {
    close();
    upload.file.current?.click();
  };
  const broken = value !== undefined && unavailable === value.assetId;
  // An empty banner or tile is itself the upload button and drop zone, like
  // the upload tile. The avatar is too small for words and keeps its camera.
  const dropZone = !value && !providerPortfolioId && variant !== "avatar";
  const failed = state.kind === "failed" || state.kind === "error";
  const worn =
    variant === "avatar" && decoration && decoration !== "none"
      ? decoration
      : null;
  return (
    <section
      className="image-slot"
      data-variant={variant}
      aria-label={`${label} image`}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Dropping a file is a pointer shortcut; the camera button stays the accessible way in. */}
      <div
        className="image-slot-picture"
        ref={picture}
        data-state={
          state.kind === "uploading"
            ? "uploading"
            : state.kind === "failed" || state.kind === "error"
              ? "error"
              : over
                ? "over"
                : value
                  ? "filled"
                  : "empty"
        }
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
        {worn && !broken && (
          <EditorAvatar
            assetId={value?.assetId}
            description={description}
            decoration={worn}
            onError={() => {
              if (value) setUnavailable(value.assetId);
            }}
          />
        )}
        {value && !broken && !worn && (
          <img
            src={privateImageUrl(value.assetId, purpose)}
            alt={description}
            onError={() => setUnavailable(value.assetId)}
          />
        )}
        {broken &&
          (variant === "avatar" ? (
            <IconButton
              icon="refresh"
              label={`Retry ${noun} preview`}
              className="image-slot-retry"
              disabled={disabled || busy}
              onClick={() => setUnavailable(null)}
            />
          ) : (
            <Button
              size="s"
              kind="ghost"
              icon="refresh"
              className="image-slot-retry"
              disabled={disabled || busy}
              onClick={() => setUnavailable(null)}
            >
              Retry {noun} preview
            </Button>
          ))}
        {value || providerPortfolioId ? (
          <Popover
            label={label}
            align={variant === "avatar" ? "start" : "end"}
            open={options}
            onOpenChange={setOptions}
            trigger={(props) => (
              <IconButton
                {...props}
                icon="camera"
                kind="secondary"
                label={`Edit ${noun}`}
                className="image-slot-camera"
                disabled={disabled || busy}
              />
            )}
          >
            <div className="image-slot-options">
              <Button kind="ghost" icon="upload" onClick={pickFile}>
                {value ? `Replace ${noun}` : `Upload ${noun}`}
              </Button>
              {providerPortfolioId && (
                <Button
                  kind="ghost"
                  icon="user"
                  onClick={() => {
                    close();
                    void upload.importPhoto();
                  }}
                >
                  Use my account photo
                </Button>
              )}
              {value && !uncropped && (
                <Button
                  kind="ghost"
                  icon="image"
                  onClick={() => {
                    close();
                    void upload.cropExisting();
                  }}
                >
                  Crop {noun}
                </Button>
              )}
              {value && (
                <>
                  <Field
                    label={`${label} description`}
                    value={description}
                    disabled={disabled}
                    error={
                      descriptionInvalid
                        ? "Unfinished input stays in this browser. The preview keeps the last valid description."
                        : undefined
                    }
                    onChange={(event) => onDescription(event.target.value)}
                  />
                  <Button
                    kind="danger"
                    icon="trash"
                    onClick={() => {
                      close();
                      upload.cancel();
                      onRemove();
                    }}
                  >
                    Remove {noun}
                  </Button>
                </>
              )}
            </div>
          </Popover>
        ) : dropZone ? (
          <label htmlFor={inputId} className="image-slot-drop">
            <Glyph
              name={failed ? "x" : over ? "download" : "upload"}
              size={20}
            />
            <span>{over ? "Drop it" : `Add your ${noun}`}</span>
            <span className="profile-image-formats">
              JPEG, PNG or WebP · 5 MiB
            </span>
          </label>
        ) : (
          <IconButton
            icon="camera"
            kind="secondary"
            label={`Add ${noun}`}
            className="image-slot-camera"
            disabled={disabled || busy}
            onClick={pickFile}
          />
        )}
      </div>
      <input
        ref={upload.file}
        id={inputId}
        type="file"
        className="wb-visually-hidden"
        tabIndex={dropZone ? undefined : -1}
        aria-label={value ? `Replace ${noun}` : `Upload ${noun}`}
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || busy}
        onChange={upload.choose}
      />
      <div className="image-slot-status">
        <div aria-live="polite" role="status" data-upload={state.kind}>
          {state.kind === "loading" && (
            <>
              <p>Opening image...</p>
              <Button size="s" kind="ghost" onClick={upload.cancel}>
                Cancel image selection
              </Button>
            </>
          )}
          {state.kind === "uploading" && (
            <>
              <p>
                {state.progress < 100
                  ? `Uploading ${state.progress}%`
                  : "Confirming upload..."}
              </p>
              <Progress
                label={`${label} upload`}
                value={Math.round(state.progress / 10)}
                max={10}
                valueText={`${state.progress}%`}
              />
              <Button size="s" kind="ghost" onClick={upload.cancel}>
                Cancel upload
              </Button>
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
                  onClick={upload.cancel}
                >
                  Cancel upload
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      {upload.cropDialog}
    </section>
  );
}
