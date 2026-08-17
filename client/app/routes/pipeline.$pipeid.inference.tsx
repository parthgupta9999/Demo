import { Outlet } from "@remix-run/react";
// import axios from "axios";

export default function DemoPage() {
  // const pipeId = useLoaderData().pipeid;
  return <Outlet />;
}

// export async function loader({ params }) {
//   return params;
// }
