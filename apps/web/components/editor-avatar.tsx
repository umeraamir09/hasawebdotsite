// biome-ignore-all lint/performance/noImgElement: The fallback is the owner's private avatar, same as the image slot.
"use client";

import {
  type DecorationModel,
  type DisplayAsset,
  PortfolioAvatar,
} from "@hasaweb/components";
import { useLayoutEffect, useRef, useState } from "react";
import { privateImageUrl } from "../lib/assets/browser";
import "@hasaweb/components/avatar.css";
import "./editor-avatar.css";

// The profile sidebar plays the same avatar the preview and the published
// page use. AssetImage only accepts an absolute http(s) URL, so the portrait
// waits until the browser origin is known. The visitor pause control stays
// hidden here. The preview and the published page keep it.
export function EditorAvatar({
  assetId,
  description,
  decoration,
  onError,
}: {
  assetId: string | undefined;
  description: string;
  decoration: Exclude<DecorationModel, "none">;
  onError?(): void;
}) {
  const [origin, setOrigin] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  useLayoutEffect(() => {
    setOrigin(location.origin);
  }, []);
  // Rebind when the portrait node is replaced. The effect reads the new
  // image from the DOM, so the asset and decoration stay in the dependency
  // list even though the body does not close over them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: rebind the error listener to the new portrait
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !origin) return;
    const image = root.querySelector<HTMLImageElement>(
      ".pf-avatar-portraitButton img",
    );
    const fail = () => onErrorRef.current?.();
    image?.addEventListener("error", fail);
    return () => image?.removeEventListener("error", fail);
  }, [origin, assetId, decoration]);
  const asset: DisplayAsset =
    assetId && origin
      ? {
          state: "ready",
          url: new URL(privateImageUrl(assetId, "avatar"), origin).href,
          alt: description,
        }
      : { state: "missing" };
  return (
    <div className="profile-editor-avatar" ref={rootRef}>
      {origin ? (
        <PortfolioAvatar asset={asset} decoration={decoration} />
      ) : (
        assetId && (
          <img
            src={privateImageUrl(assetId, "avatar")}
            alt={description}
            onError={() => onErrorRef.current?.()}
          />
        )
      )}
    </div>
  );
}
