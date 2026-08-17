import { Card, Grid, Image } from "@mantine/core";
import { useLoaderData } from "@remix-run/react";
import { useState } from "react";
import { HeroSubTitle } from "~/components/HeroTitle/HeroTitle";
import { fetchAndSetData } from "~/utils/utils";
import { ValueWidget } from "./ValueWidget";
import results from "./results";

// interface NewPipelineProps {
//     s: number;
// }

export function StatisticsWidgets() {
  const pipeId = useLoaderData().pipeid;
  let [data, setData] = useState([]);

  fetchAndSetData("/api/pipeline/" + pipeId + "/trainingStat", setData);

  const w1 = (
    <ValueWidget
      label="Total training time"
      value={Number(data.time).toFixed(0) + " seconds"}
    />
  );

  const w2 = (
    <ValueWidget
      label="Average time per epoch"
      value={Number(data.avg_time).toFixed(1) + " seconds"}
    />
  );
  const w3 = (
    <ValueWidget
      label="Best accuracy"
      value={Number(data.best_acc * 100).toFixed(1) + "%"}
    />
  );

  const w4 = (
    <ValueWidget
      label="Best precision"
      value={Number(data.best_precision * 100).toFixed(1) + "%"}
    />
  );

  return (
    <Grid>
      <Grid.Col span={6}>{w1}</Grid.Col>
      <Grid.Col span={6}>{w2}</Grid.Col>
      <Grid.Col span={6}>{w3}</Grid.Col>
      <Grid.Col span={6}>{w4}</Grid.Col>
      <Grid.Col span={6}>
        <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
          <HeroSubTitle title="Training Loss" />
          <Image src={results.loss} h={250} w={250} radius="md" fit="contain" />
        </Card>
      </Grid.Col>
      <Grid.Col span={6}>
        <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
          <HeroSubTitle title="Training Accuracy" />
          <Image
            src={results.accuracy}
            h={270}
            w={270}
            radius="md"
            fit="contain"
          />
        </Card>
      </Grid.Col>
    </Grid>
  );
}
