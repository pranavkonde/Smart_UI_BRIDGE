import type { ReactNode } from "react";

export const metadata = {
  title: "Rootstock Smart-Bridge Demo",
  description: "Route optimizer demo for PowPeg and Flyover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily: "Inter, system-ui, sans-serif",
          background: "#050505",
          color: "#f5f5f5",
        }}
      >
        {children}
      </body>
    </html>
  );
}
