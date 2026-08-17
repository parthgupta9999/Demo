// import { Link, useLoaderData } from "@remix-run/react";
import { useLoaderData } from "@remix-run/react";
import axios from "axios";
import { useState, useEffect } from "react";
import { fetchAndReturnData } from "~/utils/utils";
import { useCookies } from "react-cookie";

export default function DemoPage() {
  const pipeId = useLoaderData().pipeid;
  const [data, setData] = useState("");
  const [cookie, setCookie] = useCookies(["token"]);
  useEffect(() => {
    const interval = setInterval(() => {
      // Poll the server for new data.
      fetchAndReturnData(
        "/squeue/" + pipeId,
        cookie["tapis-token"]["access_token"],
      )
        //.then(res => res.data)
        .then(
          (result) => {
            setData(result);
          },

          (error) => {
            console.log(error);
          },
        );
    }, 5000);
    return () => clearInterval(interval);
  }, []);
  return (
    <div>
      <pre>{data}</pre>
    </div>
  );
}

export async function loader({ params }) {
  return params;
}
