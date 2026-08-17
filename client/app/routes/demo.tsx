import type { MetaFunction } from "@remix-run/node";
import { Link, useLoaderData } from "@remix-run/react";
import { Link } from "@remix-run/react";
import axios from "axios";
import { useState } from "react";
// import axios from "axios";
import { BasicAppShell } from "~/components/BasicAppShell";
import { DropzoneButton } from "~/components/DropzoneButton/DropzoneButton";

export default function DemoPage() {
  // const [str1, setStr1] = useState("")
  const str1 = useLoaderData<string>();

  return (
    <BasicAppShell>
      <div style={{ fontFamily: "system-ui, sans-serif", lineHeight: "1.8" }}>
        <DropzoneButton />
        <Link to="/">Go back to home</Link>
      </div>
    </BasicAppShell>
  );
}

export async function loader() {
  return axios.get("http://localhost:5000/api").then((res) => {
    console.log(res.data);
    return res.data.message;
  });
}
