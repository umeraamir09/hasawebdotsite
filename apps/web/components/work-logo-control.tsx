"use client";

import { organizationInitial } from "@hasaweb/components";
import { isWebUrl } from "@hasaweb/schema";
import { useEffect, useRef, useState } from "react";
import { privateImageUrl, requestFavicon } from "../lib/assets/browser";
import type { DraftController } from "../lib/draft/controller";
import { setWorkLogo } from "../lib/editor/work-experience";
import { ImageUpload } from "./image-upload";
import { Button } from "./workbench";

type Entry = {
  id: string;
  organization: string;
  organizationUrl?: string | undefined;
  logo?: { assetId: string } | undefined;
  favicon?: { assetId: string; sourceUrl: string } | undefined;
};

// The uploaded logo, else the favicon of the organization's current site, else
// the initial. The preview is the circle the published page draws.
export function WorkLogoControl({
  controller,
  componentId,
  entry,
  disabled,
}: {
  controller: DraftController;
  componentId: string;
  entry: Entry;
  disabled: boolean;
}) {
  const request = useRef<AbortController | null>(null);
  const [fetching, setFetching] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => () => request.current?.abort(), []);
  const site = entry.organizationUrl ?? "";
  const siteIcon =
    entry.favicon && entry.favicon.sourceUrl === site ? entry.favicon : null;
  const canFetch = site.startsWith("https://") && isWebUrl(site);
  const busy = disabled || fetching;
  async function fetchIcon() {
    request.current?.abort();
    const current = new AbortController();
    request.current = current;
    setFetching(true);
    setMessage("");
    try {
      const result = await requestFavicon({
        url: site,
        ownerId: controller.identity.ownerId,
        signal: current.signal,
      });
      if (current.signal.aborted) return;
      if (!result.found) setMessage("No icon found for this site.");
      else if (
        !setWorkLogo(controller, componentId, entry.id, {
          favicon: { assetId: result.id, sourceUrl: result.sourceUrl },
        })
      )
        setMessage(
          "The icon is ready but cannot fit in your draft. Shorten content and retry.",
        );
    } catch (cause) {
      if (!current.signal.aborted)
        setMessage(
          cause instanceof Error
            ? cause.message
            : "Try fetching the icon again.",
        );
    } finally {
      if (request.current === current) setFetching(false);
    }
  }
  return (
    <div className="work-logo-control" data-work-logo>
      <ImageUpload
        label="Logo"
        purpose="logo"
        noun="logo"
        describe={false}
        ownerId={controller.identity.ownerId}
        disabled={disabled}
        value={
          entry.logo ? { assetId: entry.logo.assetId, alt: "" } : undefined
        }
        description=""
        onDescription={() => {}}
        fallback={
          siteIcon ? (
            <img
              src={privateImageUrl(siteIcon.assetId, "logo")}
              alt=""
              data-site-icon
            />
          ) : (
            <span aria-hidden="true">
              {organizationInitial(entry.organization)}
            </span>
          )
        }
        onPendingChange={(pending) =>
          controller.store.setState((state) => ({
            pendingImages: {
              ...state.pendingImages,
              [`logo:${componentId}:${entry.id}`]: pending,
            },
          }))
        }
        onReady={(assetId) => {
          if (
            !setWorkLogo(controller, componentId, entry.id, {
              logo: { assetId },
            })
          )
            throw new Error(
              "The logo is ready but cannot fit in your draft. Shorten content and retry.",
            );
        }}
        onRemove={() => {
          setWorkLogo(controller, componentId, entry.id, { logo: null });
        }}
      />
      <div className="profile-image-actions">
        <Button
          kind="ghost"
          disabled={busy || !canFetch}
          onClick={() => void fetchIcon()}
        >
          {siteIcon ? "Refresh site icon" : "Use site icon"}
        </Button>
        {entry.favicon && (
          <Button
            kind="ghost"
            disabled={busy}
            onClick={() => {
              setWorkLogo(controller, componentId, entry.id, { favicon: null });
              setMessage("");
            }}
          >
            Remove site icon
          </Button>
        )}
      </div>
      <p role="status" className="section-editor-status">
        {fetching ? "Fetching icon..." : message}
      </p>
    </div>
  );
}
