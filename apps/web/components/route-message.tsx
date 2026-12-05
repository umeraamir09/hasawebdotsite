import type { ReactNode } from "react";
import "./route-message.css";

// The page for a route that failed or does not exist: a title, one line and
// the way out, in the Workbench look.
export function RouteMessage({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <main className="workbench route-message" data-wb-look="pixel">
      <section className="route-message-card">
        <h1>{title}</h1>
        <p>{children}</p>
        <div className="route-message-actions">{actions}</div>
      </section>
    </main>
  );
}
