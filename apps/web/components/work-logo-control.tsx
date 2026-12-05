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
// the initial. Changing the site fetches its icon once typing pauses; the owner
// can upload a logo in its place. Logos keep their own shape and transparency.
const AUTO_FETCH_MS = 1200;
// Sites fetched on their own during this page's life, so a site without an
// icon is asked once, however often its row remounts.
const autoFetched = new Set<string>();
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
  // Only a link the owner changes here fetches on its own. A saved link
  // without an icon keeps the Use site icon button.
  const savedSite = useRef(site);
  const fetchOnEntry =
    !disabled &&
    canFetch &&
    site !== savedSite.current &&
    !entry.logo &&
    !siteIcon &&
    !autoFetched.has(site);
  // biome-ignore lint/correctness/useExhaustiveDependencies: refetches when the site changes, not on each render.
  useEffect(() => {
    if (!fetchOnEntry) return;
    const timer = setTimeout(() => {
      autoFetched.add(site);
      void fetchIcon({ quiet: true });
    }, AUTO_FETCH_MS);
    return () => clearTimeout(timer);
  }, [fetchOnEntry, site]);
  async function fetchIcon({ quiet = false } = {}) {
    request.current?.abort();
    const current = new AbortController();
    request.current = current;
    // A fetch the owner asked for stands in for the automatic one.
    autoFetched.add(site);
    setFetching(true);
    if (!quiet) setMessage("");
    try {
      const result = await requestFavicon({
        url: site,
        ownerId: controller.identity.ownerId,
        signal: current.signal,
      });
      if (current.signal.aborted) return;
      if (!result.found) {
        if (!quiet) setMessage("No icon found for this site.");
      } else if (
        !setWorkLogo(controller, componentId, entry.id, {
          favicon: { assetId: result.id, sourceUrl: result.sourceUrl },
        })
      )
        setMessage("Draft is full. Shorten text or remove content.");
    } catch (cause) {
      if (!current.signal.aborted && !quiet)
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
            throw new Error("Draft is full. Shorten text or remove content.");
        }}
        onRemove={() => {
          setWorkLogo(controller, componentId, entry.id, { logo: null });
        }}
        uploadButton
        actions={
          <>
            <Button
              kind="ghost"
              size="s"
              icon="refresh"
              loading={fetching}
              disabled={disabled || !canFetch}
              onClick={() => void fetchIcon()}
            >
              {siteIcon ? "Refresh site icon" : "Use site icon"}
            </Button>
            {entry.favicon && (
              <Button
                kind="ghost"
                size="s"
                icon="x"
                disabled={busy}
                onClick={() => {
                  setWorkLogo(controller, componentId, entry.id, {
                    favicon: null,
                  });
                  setMessage("");
                }}
              >
                Remove site icon
              </Button>
            )}
          </>
        }
      />
      <p role="status" className="section-editor-status">
        {message}
      </p>
    </div>
  );
}
