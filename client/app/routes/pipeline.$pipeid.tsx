// import { Link, useLoaderData } from "@remix-run/react";
import { Outlet, useLoaderData } from "@remix-run/react";
import axios from "axios";
// import axios from "axios";
import { BasicAppShell } from "~/components/BasicAppShell";
import { fetchAndReturnData, getC } from "~/utils/utils";
import { useCookies } from "react-cookie";

export default function DemoPage() {
  const pipeId = useLoaderData().pipeid;
  const step = useLoaderData().step;
  console.log(step);
  return (
    <BasicAppShell steps={step} pipeid={pipeId} >
      <div style={{ fontFamily: "system-ui, sans-serif", lineHeight: "1.8" }}>
        <Outlet />
      </div>
    </BasicAppShell>
  );
}

export async function loader({ params, request }) {
  const data = {
    step: await fetchAndReturnData(
      "/getpipesteps/" + params.pipeid,
      getC(request.headers.get("Cookie")),
    ),
    pipeid: params.pipeid,
  };
  return data;
}
