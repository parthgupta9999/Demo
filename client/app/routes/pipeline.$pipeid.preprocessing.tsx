// import { Link, useLoaderData } from "@remix-run/react";
import { Outlet, useLoaderData } from "@remix-run/react";
// import axios from "axios";

export default function Preprocessing() {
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
