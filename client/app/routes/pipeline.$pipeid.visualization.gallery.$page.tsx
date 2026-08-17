import {
  Button,
  Card,
  Group,
  Pagination,
  SimpleGrid,
  Stack,
} from "@mantine/core";
import { Link, useLoaderData } from "@remix-run/react";
import { useState } from "react";
import { HeroSubTitle, HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { ImageCard } from "~/components/ImageCard/ImageCard";
import icons from "~/components/ImageCheckboxes/icons";
import { fetchAndSetData, getC } from "~/utils/utils";
import { useCookies } from "react-cookie";

export default function Gallery() {
  const pipeId = useLoaderData().pipeid;
  const page = useLoaderData().page;
  let [data, setData] = useState([]);
  const [cookie, setCookie] = useCookies(["token"]);

  fetchAndSetData(
    `/api/pipeline/${pipeId}/vis/gallery/${page}`,
    setData,
    cookie,
  );
  // console.log(data);

  let [totalPage, setTotalPage] = useState(0);
  fetchAndSetData(
    `/api/pipeline/${pipeId}/vis/gallery/total`,
    setTotalPage,
    cookie,
  );

  const imageCards = data.map((item, idx) => {
    return (
      <ImageCard
        imgURL={item.imgURL}
        label={item.label}
        prediction={item.prediction}
        latency={item.latency}
        key={idx}
        // <ImageCard imgURL={item.imgURL} label={item.label} confidence={item.confidence} key={idx}
      />
    );
  });

  return (
    <Stack>
      <HeroTitle title={`Result Gallery`} />
      {/* <p>
        Click the image to see the details
      </p> */}

      <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
        <HeroSubTitle title="Inference Results of Individual Images" />

        <SimpleGrid cols={{ base: 1, sm: 2, md: 8 }}>{imageCards}</SimpleGrid>
      </Card>

      <Group justify="center">
        <Pagination.Root
          total={totalPage}
          getItemProps={(page) => ({
            component: "a",
            href: `${page}`,
          })}
          value={Number(page)}
        >
          <Group gap={7} mt="xl">
            <Pagination.First component="a" href="1" />
            <Pagination.Previous component="a" href={String(page - 1)} />
            <Pagination.Items />
            <Pagination.Next component="a" href={String(page + 1)} />
            <Pagination.Last component="a" href={String(totalPage)} />
          </Group>
        </Pagination.Root>
      </Group>

      <Group justify="flex-end" mt="md">
        <Link to={`/pipeline/${pipeId}/overview`}>
          <Button>Back</Button>
        </Link>
      </Group>
    </Stack>
  );
}

export async function loader({ params }) {
  return params;
}
