import type { MetaFunction } from "@remix-run/node";
import { Link } from "@remix-run/react";
import { IndexAppShell } from "~/components/IndexAppShell";
import { HeroImageBackground } from "~/components/HeroImageBackground/HeroImageBackground";
import { useCookies } from "react-cookie";

export default function Index() {
  return (
    <IndexAppShell>
      <>
        <HeroImageBackground />
        {/* <Link to="/demo">Go to demo page</Link> */}
      </>
    </IndexAppShell>
  );
}
