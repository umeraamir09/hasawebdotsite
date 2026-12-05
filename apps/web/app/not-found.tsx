import { RouteMessage } from "../components/route-message";

export default function RouteNotFound() {
  return (
    <RouteMessage
      title="Page not found"
      actions={
        <a className="wb-button" data-kind="primary" data-size="m" href="/">
          Home
        </a>
      }
    >
      This address doesn't lead anywhere on hasaweb.site.
    </RouteMessage>
  );
}
