"use client";

import { RouteMessage } from "../components/route-message";
import { Button } from "../components/workbench";

export default function RouteError({ retry }: { retry: () => void }) {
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
