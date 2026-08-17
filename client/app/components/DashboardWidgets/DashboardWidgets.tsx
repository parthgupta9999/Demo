import { Grid } from "@mantine/core";
import { RingWidget } from "./RingWidget";
import { StatWidget } from "./StatWidget";
import axios from "axios";
import { useEffect, useState } from "react";
import { formatNumberByThousand, fetchAndSetData } from "../../utils/utils";
// interface NewPipelineProps {
//     s: number;
// }

export function DashboardWidgets() {
  let [data, setData] = useState([]);
  fetchAndSetData("/api/dashboard/widgets", setData);

  const w1 = (
    <RingWidget
      label="SUs Left"
      stats={formatNumberByThousand(String(data.SU))}
      progress={80}
      color="blue"
      icon="up"
    />
  );

  const w2 = (
    <RingWidget
      label="Storage Used"
      stats={String(data.storage) + "GB"}
      progress={(data.storage / data.max_storage) * 100}
      color="red"
      icon="down"
    />
  );

  const w3 = (
    <StatWidget
      label="Jobs"
      value={data.jobs}
      diff={data.jobs_running}
      text="Job(s) are running"
    />
  );

  const w4 = (
    <StatWidget
      label="Datasets"
      value={data.datasets}
      diff={data.datasets_running}
      text="Dataset(s) is under preprocessing"
    />
  );

  const w5 = (
    <StatWidget
      label="Models"
      value={data.models}
      diff={data.models_running}
      text="Model(s) is under preprocessing"
    />
  );

  return (
    <Grid grow mt="lg">
      <Grid.Col span={4}>{w1}</Grid.Col>
      <Grid.Col span={4}>{w2}</Grid.Col>
      <Grid.Col span={4}>{w3}</Grid.Col>
      <Grid.Col span={4}>{w4}</Grid.Col>
      <Grid.Col span={4}>{w5}</Grid.Col>
    </Grid>
  );
}
