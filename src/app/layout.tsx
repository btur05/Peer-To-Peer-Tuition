import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TutorHub – Expert Online Tutoring",
  description:
    "Connect with expert tutors for personalised one-to-one lessons. Book sessions, attend live classes, and track your progress.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
