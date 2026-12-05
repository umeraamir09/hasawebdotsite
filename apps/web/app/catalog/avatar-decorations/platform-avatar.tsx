"use client";

import { type DecorationModel, PortfolioAvatar } from "@hasaweb/components";
import { useSyncExternalStore } from "react";
import { assets } from "../../../lib/avatar-assets";
import "@hasaweb/components/avatar.css";

const noop = () => () => {};

// Platform decorations are not part of the imported reference component, so
// they are reviewed through the renderer's PortfolioAvatar. AssetImage only
// takes an absolute URL, so the portrait waits for the browser origin.
export function PlatformAvatar({
  decoration,
}: {
  decoration: DecorationModel;
}) {
  const origin = useSyncExternalStore(
    noop,
    () => location.origin,
    () => null,
  );
  return (
    <PortfolioAvatar
      asset={
        origin
          ? {
              state: "ready",
              url: new URL(assets.avatar, origin).href,
              alt: "Example portrait",
            }
          : { state: "missing" }
      }
      decoration={decoration}
    />
  );
}
