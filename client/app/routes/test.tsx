import { Image } from "@mantine/core";
import type { MetaFunction } from "@remix-run/node";
import { Link, useLoaderData } from "@remix-run/react";
import { Link } from "@remix-run/react";
import axios from "axios";
import { useState } from "react";
// import axios from "axios";
import { BasicAppShell } from "~/components/BasicAppShell";
import { DropzoneButton } from "~/components/DropzoneButton/DropzoneButton";
import { ImageURL } from "~/utils/utils";

export default function TestPage() {
  //  const str1 = useLoaderData<string>();

  return (
    <>
      <Image
        src={ImageURL(
          "Inf_results/img/20230516_northwest_corn_101B_sony_cropped_1120_0.jpeg",
        )}
        alt="Random image"
      />
    </>
  );
}

// export async function loader() {
//   return axios.get('http://localhost:5000/api').then((res) => {
//     console.log(res.data)
//     return res.data.message;
//   }
//   );
// }
