import type { MetaFunction } from "@remix-run/node";
// import { Link, useLoaderData } from "@remix-run/react";
import { Link, Outlet, json, useLoaderData } from "@remix-run/react";
import { j } from "node_modules/vite/dist/node/types.d-aGj9QkWt";
// import axios from "axios";
import { BasicAppShell } from "~/components/BasicAppShell";

export default function DemoPage() {
  const pipeId = useLoaderData().pipeid;

  return (
    <div>
      <p></p>
      <Outlet />
    </div>
  );
}

export async function loader({ params }) {
  return params;
}
