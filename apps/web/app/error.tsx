"use client";

import { useEffect } from "react";
import { RouteMessage } from "../components/route-message";
import { Button } from "../components/workbench";
import { captureRouteError } from "../lib/analytics-client";

export default function RouteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    captureRouteError(error);
  }, [error]);
  return (
    <RouteMessage
      title="Something went wrong"
      actions={
        <>
          <Button kind="primary" onClick={retry}>
            Retry
          </Button>
          <a className="wb-button" data-kind="ghost" data-size="m" href="/">
            Home
          </a>
        </>
      }
    >
      This page didn't load.
    </RouteMessage>
  );
}
