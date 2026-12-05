import type { Metadata, Viewport } from "next";
import { SignIn } from "../../components/sign-in";
import "../../components/pixel/pixel.css";
import "../landing.css";
import "./sign-in.css";

export const metadata: Metadata = { title: "Sign in | hasaweb.site" };

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function SignInPage() {
  return <SignIn />;
}
