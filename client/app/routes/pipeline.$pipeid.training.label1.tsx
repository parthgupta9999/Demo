import { Button, Card, Group, Pagination, Stack, Text } from "@mantine/core";
import { useLoaderData } from "@remix-run/react";
import { HeroSubTitle } from "~/components/HeroTitle/HeroTitle";
import { NewClass1 } from "~/components/NewImage/NewClass1";

export default function DemoPage() {
  const pipeId = useLoaderData().pipeid;

  return (
    <Stack>
      <HeroSubTitle title="Labeling Class: Growth Stage VE" />
      <Text mt="xs">Please select the images belongs to Growth Stage VE</Text>
      <Card shadow="md" radius="md" withBorder>
        <Stack mt="md">
          <Stack gap="1">
            <NewClass1 />
          </Stack>
        </Stack>
      </Card>

      <Group justify="center">
        <Pagination total={10} value={1} />
      </Group>

      <Group justify="flex-end" mt="md">
        <Button type="submit">Submit</Button>
      </Group>
    </Stack>
  );
}

export async function loader({ params }) {
  return params;
}
