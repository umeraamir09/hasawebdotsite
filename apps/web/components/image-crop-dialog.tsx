"use client";

import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import {
  type CropPosition,
  type CropPurpose,
  cropRectangle,
  cropSizes,
  encodeCrop,
  initialCrop,
  type LocalImage,
} from "../lib/assets/crop";
import { Button, Dialog, IconButton } from "./workbench";

export function ImageCropDialog({
  image,
  purpose,
  onApply,
  onCancel,
}: {
  image: LocalImage;
  purpose: CropPurpose;
  onApply(blob: Blob): void;
  onCancel(): void;
}) {
  const id = useId();
  const alive = useRef(true);
  const [position, setPosition] = useState<CropPosition>(initialCrop);
  const [encoding, setEncoding] = useState(false);
  const [error, setError] = useState("");
  const drag = useRef<{ x: number; y: number; position: CropPosition } | null>(
    null,
  );
  const size = {
    width: image.element.naturalWidth,
    height: image.element.naturalHeight,
  };
  const rectangle = cropRectangle(size, purpose, position);
  const title =
    purpose === "avatar"
      ? "Adjust avatar"
      : purpose === "face"
        ? "Adjust Face Reveal photo"
        : purpose === "og"
          ? "Adjust sharing image"
          : "Adjust banner";
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const bound = (value: number) => Math.min(1, Math.max(0, value));
  function zoom(value: number) {
    setPosition((current) => ({
      ...current,
      zoom: Math.max(1, Math.min(4, value)),
    }));
  }
  async function apply() {
    setEncoding(true);
    setError("");
    try {
      const blob = await encodeCrop(image, purpose, position);
      if (alive.current) onApply(blob);
    } catch (cause) {
      if (alive.current) {
        setError(
          cause instanceof Error
            ? cause.message
            : "The crop could not be prepared. Try again.",
        );
        setEncoding(false);
      }
    }
  }
  return (
    <Dialog
      open
      title={title}
      closeLabel="Close crop dialog"
      width={purpose === "avatar" || purpose === "face" ? 520 : 680}
      onClose={onCancel}
    >
      <div className={`image-crop image-crop-${purpose}`}>
        <div className="image-crop-stage">
          <button
            type="button"
            disabled={encoding}
            className="image-crop-boundary"
            style={{
              aspectRatio: `${cropSizes[purpose].width} / ${cropSizes[purpose].height}`,
            }}
            aria-label="Reposition image"
            aria-describedby={`${id}-help`}
            onKeyDown={(event) => {
              const step = event.shiftKey ? 0.1 : 0.01;
              const dx =
                event.key === "ArrowLeft"
                  ? step
                  : event.key === "ArrowRight"
                    ? -step
                    : 0;
              const dy =
                event.key === "ArrowUp"
                  ? step
                  : event.key === "ArrowDown"
                    ? -step
                    : 0;
              if (!dx && !dy) return;
              event.preventDefault();
              if (!encoding)
                setPosition((current) => ({
                  ...current,
                  x: bound(current.x + dx),
                  y: bound(current.y + dy),
                }));
            }}
            onPointerDown={(event) => {
              if (encoding) return;
              event.preventDefault();
              event.currentTarget.focus();
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, position };
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              if (!start || encoding) return;
              const bounds = event.currentTarget.getBoundingClientRect();
              const moveX =
                size.width === rectangle.width
                  ? 0
                  : (((event.clientX - start.x) / bounds.width) *
                      rectangle.width) /
                    (size.width - rectangle.width);
              const moveY =
                size.height === rectangle.height
                  ? 0
                  : (((event.clientY - start.y) / bounds.height) *
                      rectangle.height) /
                    (size.height - rectangle.height);
              setPosition({
                ...start.position,
                x: bound(start.position.x - moveX),
                y: bound(start.position.y - moveY),
              });
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
          >
            <img
              className="image-crop-source"
              src={image.url}
              alt=""
              draggable={false}
              style={{
                width: `${(size.width / rectangle.width) * 100}%`,
                height: `${(size.height / rectangle.height) * 100}%`,
                left: `${(-rectangle.x / rectangle.width) * 100}%`,
                top: `${(-rectangle.y / rectangle.height) * 100}%`,
              }}
            />
            <span className="image-crop-mask" />
          </button>
        </div>
        {/* Keyboard users have no other way to learn the arrow moves. */}
        <span className="wb-visually-hidden" id={`${id}-help`}>
          Use the arrow keys to move the image. Hold Shift for larger moves.
        </span>
        <div className="image-crop-zoom">
          <IconButton
            icon="minus"
            label="Zoom out"
            disabled={encoding || position.zoom <= 1}
            onClick={() => zoom(position.zoom - 0.1)}
          />
          <input
            className="image-crop-slider"
            type="range"
            min="1"
            max="4"
            step="0.01"
            value={position.zoom}
            disabled={encoding}
            aria-label="Zoom"
            aria-valuetext={`${position.zoom.toFixed(1)} times`}
            style={
              {
                "--image-crop-fill": `${((position.zoom - 1) / 3) * 100}%`,
              } as CSSProperties
            }
            onChange={(event) => zoom(event.target.valueAsNumber)}
          />
          <IconButton
            icon="plus"
            label="Zoom in"
            disabled={encoding || position.zoom >= 4}
            onClick={() => zoom(position.zoom + 0.1)}
          />
          <output>{position.zoom.toFixed(1)}×</output>
        </div>
        {error && (
          <p className="image-crop-error" role="alert">
            {error}
          </p>
        )}
        <div className="image-crop-footer">
          <Button
            kind="ghost"
            icon="refresh"
            disabled={encoding}
            onClick={() => setPosition(initialCrop)}
          >
            Reset
          </Button>
          <Button kind="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            kind="primary"
            disabled={encoding}
            onClick={() => void apply()}
          >
            {encoding ? "Preparing crop..." : "Apply crop"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
