import type { Metadata } from "next";
import { SignIn } from "../../components/sign-in";
import "../../components/pixel/pixel.css";
import "../landing.css";
import "./sign-in.css";

export const metadata: Metadata = { title: "Sign in | hasaweb.site" };
export default function SignInPage() {
  return <SignIn />;
}
