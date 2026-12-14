import type { Metadata } from "next";
import ProfileForm from "./ProfileForm";

export const metadata: Metadata = {
  title: "Your player profile · Last Trip Standing",
  robots: { index: false, follow: false },
};

export default function PlayProfilePage() {
  return <ProfileForm />;
}
