import type { MetaFunction } from "@remix-run/node";
// import { Link, useLoaderData } from "@remix-run/react";
import { Link } from "@remix-run/react";
// import axios from "axios";
import { IndexAppShell } from "~/components/IndexAppShell";

export default function DemoPage() {
  // const [str1, setStr1] = useState("")
  // const str1 = useLoaderData<string>();

  return (
    <IndexAppShell>
      <div style={{ fontFamily: "system-ui, sans-serif", lineHeight: "1.8" }}>
        The full set of Documentation can be found at the link below.
        <br />
        <Link to="https://docs.google.com/document/d/1j1mDa79bzcgt6mJhETwUkGV1YJo-ltHs6NW1wRPPV5Q/edit?usp=sharing">
          Documentation
        </Link>
      </div>
    </IndexAppShell>
  );
}

// export async function loader() {
//   return axios.get('http://localhost:5000/api').then((res) => {
//     console.log(res.data)
//     return res.data.message;
//   }
//   );
// }
