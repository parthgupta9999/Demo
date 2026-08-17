import type { MetaFunction } from "@remix-run/node";
// import { Link, useLoaderData } from "@remix-run/react";
import { Link, Outlet, json, useLoaderData } from "@remix-run/react";
import { j } from "node_modules/vite/dist/node/types.d-aGj9QkWt";
// import axios from "axios";
import { BasicAppShell } from "~/components/BasicAppShell";
import { useCookies } from "react-cookie";

export default function Visualization() {
  const pipeId = useLoaderData().pipeid;

  return (
    <div>
      <Outlet />
    </div>
  );
}

export async function loader({ params }) {
  return params;
}
