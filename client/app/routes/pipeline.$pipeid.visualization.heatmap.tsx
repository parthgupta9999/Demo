import {
  AspectRatio,
  Button,
  Card,
  Group,
  SimpleGrid,
  Stack,
} from "@mantine/core";
import { Link, useLoaderData } from "@remix-run/react";
import { HeroSubTitle, HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { ImageCard } from "~/components/ImageCard/ImageCard";
import axios from "axios";
import { fetchAndReturnData, getC, getBaseURL } from "~/utils/utils";
import { useCookies } from "react-cookie";

export default function Heatmap() {
  const loaderData = useLoaderData();
  const pipeId = loaderData?.pipeid;

  if (!pipeId) {
    return <div>Error: Pipeline ID not found</div>;
  }

  return (
    <Stack height="1000px">
      <HeroTitle title={`Result Heatmap`} />

      {/* <p>
        Click the image to see the details
      </p> */}

      <HeroSubTitle title="NorthWest_corn Field" />
      <Card
        shadow="md"
        padding=""
        radius="md"
        mt="lg"
        withBorder
        height="1000px"
      >
        <div height="80vh" className="google-map-code">
          <iframe
            src={getBaseURL() + "/getvis/" + pipeId}
            title="Heat map"
            style={{ border: 0 }}
            width="100%"
            height="1000px"
          ></iframe>
        </div>
      </Card>

      <Group justify="flex-end" mt="md">
        <Link to={`/pipeline/${pipeId}/overview`}>
          <Button>Back</Button>
        </Link>
      </Group>
    </Stack>
  );
}

export async function loader({ params, request }: { params: { pipeid: string }; request: Request }) {
  const cookieHeader = request.headers.get("Cookie");
  const cookie = getC(cookieHeader);
  
  if (!cookie) {
    return { pipeid: params.pipeid, heat: null };
  }

  return fetchAndReturnData(
    "/getvis/" + params.pipeid,
    cookie,
  ).then((res) => {
    return {
      pipeid: params.pipeid,
      heat: res?.data ?? null,
    };
  }).catch((err) => {
    console.error('Failed to load heatmap data:', err);
    return { pipeid: params.pipeid, heat: null };
  });
}
