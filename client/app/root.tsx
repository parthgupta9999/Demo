// Import styles of packages that you've installed.
// All packages except `@mantine/hooks` require styles imports
import "@mantine/core/styles.css";
import "~/styles/global-overrides.css";
import {
  Links,
  Meta,
  MetaFunction,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "@remix-run/react";
// import { LiveReload } from "@remix-run/react";
import { ColorSchemeScript, MantineProvider } from "@mantine/core";
import { LinksFunction } from "@remix-run/node";
import axios from "axios";
import { CookiesProvider } from "react-cookie";
import { TapisProvider } from "@tapis/tapisui-hooks";
import { resolveBasePath } from "~/utils/resolveBasePath";

export const meta: MetaFunction = () => {
  return [
    { title: "HARVEST" },
    { name: "HARVEST", content: "Welcome to HARVEST" },
  ];
};

export const links: LinksFunction = () => {
  return [{ rel: "icon", href: "/icicleIcon.png", type: "image/png" }];
};

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
        <ColorSchemeScript />
      </head>
      <body>
        <CookiesProvider defaultSetOptions={{ path: "/" }}>
          <TapisProvider basePath={resolveBasePath()}>
            {/* <LiveReload /> */}
            <MantineProvider>{children}</MantineProvider>
            <ScrollRestoration />
            <Scripts />
          </TapisProvider>
        </CookiesProvider>
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}
