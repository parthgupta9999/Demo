import {
  ThemeIcon,
  Progress,
  Text,
  Group,
  Badge,
  Paper,
  rem,
} from "@mantine/core";
import { IconPlaneDeparture } from "@tabler/icons-react";
import classes from "./StatsCard.module.css";
import { useEffect, useState } from "react";
import { fetchAndReturnData } from "~/utils/utils";
import {
  NavLink,
  redirect,
  useLoaderData,
  useNavigate,
} from "@remix-run/react";

export function StatsCard_inf() {
  const pipeId = useLoaderData().pipeid;
  const [total, SetTotal] = useState(0);
  const interval = 0.3; // 100ms
  const [lastcount, SetLastCount] = useState(0);
  const [count, SetCount] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setInterval(() => {
      if (total > 0 && count >= total) {
        clearInterval(timer);
        navigate("/pipeline/" + pipeId + "/gallery/1");
      }

      fetchAndReturnData("/api/pipeline/" + pipeId + "/inf/progress").then(
        (data) => {
          SetTotal(data.total);
          SetCount((prevCount) => {
            SetLastCount(prevCount);
            // return prevCount < total ? prevCount + 55 + Math.random() * 6 : total
            return data.progress;
          });
        },
      );
    }, interval * 1000);
    // Cleanup function to clear the interval when the component unmounts
    return () => clearInterval(timer);
  }, []);

  return (
    <Paper shadow="md" radius="md" mt="lg" withBorder className={classes.card}>
      <ThemeIcon className={classes.icon} size={60} radius={60}>
        <IconPlaneDeparture
          style={{ width: rem(32), height: rem(32) }}
          stroke={1.5}
        />
      </ThemeIcon>

      <Text ta="center" fw={700} className={classes.title}>
        Inferencing
      </Text>
      <Text c="dimmed" ta="center" fz="sm">
        6_10_2024_NorthWest_corn_preprocessed
      </Text>

      <Group justify="space-between" mt="xs">
        <Text fz="sm" c="dimmed">
          Progress, {((count - lastcount) / interval).toFixed(2)} imgs/sec
        </Text>
        <Text fz="sm" c="dimmed">
          {/* 55.56% */}
          {((count / total) * 100).toFixed(2)}%
        </Text>
      </Group>

      <Progress value={(count / total) * 100} mt={5} />

      <Group justify="space-between" mt="md">
        <Text fz="sm">
          {count.toFixed(0)} / {total} images
        </Text>
        <Badge size="sm">
          {((total - count) / ((count - lastcount) / interval)).toFixed(2)}
          sec left
        </Badge>
      </Group>
    </Paper>
  );
}

export function StatsCard_train() {
  const total = 288000;
  const interval = 0.3; // 100ms
  const [lastcount, SetLastCount] = useState(288000);
  const [count, SetCount] = useState(288000);

  useEffect(() => {
    const timer = setInterval(() => {
      SetCount((prevCount) => {
        SetLastCount(prevCount);
        return prevCount < total
          ? prevCount + 1300 / 9 + (Math.random() * 200) / 9
          : total;
      });
    }, interval * 1000);

    // Cleanup function to clear the interval when the component unmounts
    return () => clearInterval(timer);
  }, []);

  return (
    <Paper shadow="md" radius="md" mt="lg" withBorder className={classes.card}>
      <ThemeIcon className={classes.icon} size={60} radius={60}>
        <IconPlaneDeparture
          style={{ width: rem(32), height: rem(32) }}
          stroke={1.5}
        />
      </ThemeIcon>

      <Text ta="center" fw={700} className={classes.title}>
        Model Training
      </Text>
      <Text c="dimmed" ta="center" fz="sm">
        6_10_2024_NorthWest_corn_preprocessed
      </Text>

      <Group justify="space-between" mt="xs">
        <Text fz="sm" c="dimmed">
          Progress, {((count - lastcount) / interval).toFixed(2)} imgs/sec
        </Text>
        <Text fz="sm" c="dimmed">
          {/* 55.56% */}
          {((count / total) * 100).toFixed(2)}%
        </Text>
      </Group>

      <Progress value={(count / total) * 100} mt={5} />

      <Group justify="space-between" mt="md">
        <Text fz="sm">Epoch 10/10, {count.toFixed(0)} / 28800 images</Text>
        <Badge size="sm">
          {((total - count) / ((count - lastcount) / interval)).toFixed(2)}
          sec left
        </Badge>
      </Group>
    </Paper>
  );
}

export function StatsCard_pre() {
  const total = 360;
  const interval = 0.3; // 100ms
  const [lastcount, SetLastCount] = useState(360);
  const [count, SetCount] = useState(360);

  useEffect(() => {
    const timer = setInterval(() => {
      SetCount((prevCount) => {
        SetLastCount(prevCount);
        return prevCount < total
          ? prevCount + 0.3 + Math.random() * 0.01
          : total;
      });
    }, interval * 1000);

    // Cleanup function to clear the interval when the component unmounts
    return () => clearInterval(timer);
  }, []);

  return (
    <Paper shadow="md" radius="md" mt="lg" withBorder className={classes.card}>
      <ThemeIcon className={classes.icon} size={60} radius={60}>
        <IconPlaneDeparture
          style={{ width: rem(32), height: rem(32) }}
          stroke={1.5}
        />
      </ThemeIcon>

      <Text ta="center" fw={700} className={classes.title}>
        Dataset Preprocessing
      </Text>
      <Text c="dimmed" ta="center" fz="sm">
        6_10_2024_NorthWest_corn
      </Text>

      <Group justify="space-between" mt="xs">
        <Text fz="sm" c="dimmed">
          Progress, {((count - lastcount) / interval).toFixed(2)} imgs/sec
        </Text>
        <Text fz="sm" c="dimmed">
          {/* 55.56% */}
          {((count / total) * 100).toFixed(2)}%
        </Text>
      </Group>

      <Progress value={(count / total) * 100} mt={5} />

      <Group justify="space-between" mt="md">
        <Text fz="sm">
          {count.toFixed(0)} / {total} images, {(count * 80).toFixed(0)} output
          images generated
        </Text>
        <Badge size="sm">
          {((total - count) / ((count - lastcount) / interval)).toFixed(2)}
          sec left
        </Badge>
      </Group>
    </Paper>
  );
}
