import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OwnerEntry } from "../../../components/owner-entry";
import { ownerEntryActive } from "../../../lib/owner-entry-gate";

export const metadata: Metadata = {
  title: "Settings | hasaweb.site",
  robots: { index: false, follow: false },
};
// Public shell, like `/editor`: only the owner API supplies account data,
// and the Phase 42E gate is a Worker variable read per request.
export const dynamic = "force-dynamic";
export default async function SettingsPage() {
  if (!(await gateOpen())) redirect("/editor");
  return <OwnerEntry route="settings" />;
}
async function gateOpen() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return ownerEntryActive(env);
  } catch {
    return false;
  }
}
