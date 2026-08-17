import { Outlet } from "@remix-run/react";
import type { LoaderFunctionArgs } from "@remix-run/node";

export default function ShapefileLayout() {
  return (
    <div>
      <Outlet />
    </div>
  );
}

export async function loader({ params }: LoaderFunctionArgs) {
  return params;
}
