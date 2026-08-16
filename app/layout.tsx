import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const socialImage = `${protocol}://${host}/og.png`;
  const description = "A practical training and development tracker for independent hospitality teams.";

  return {
    title: "Coaching Hospitality | Team Development",
    description,
    openGraph: {
      title: "Coaching Hospitality",
      description,
      type: "website",
      images: [{ url: socialImage, width: 1200, height: 630, alt: "Coaching Hospitality — grow the people behind great service." }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Coaching Hospitality",
      description,
      images: [socialImage],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
