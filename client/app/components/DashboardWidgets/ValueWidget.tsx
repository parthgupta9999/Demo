import {
  Center,
  Group,
  Paper,
  RingProgress,
  Text,
  ThemeIcon,
  rem,
} from "@mantine/core";
import { IconArrowDownRight, IconArrowUpRight } from "@tabler/icons-react";

interface StatWidgetProps {
  label: string;
  value: string;
  diff: number;
  text: string;
}

export function ValueWidget({ label, value, diff, text }: StatWidgetProps) {
  const DiffIcon = diff > 0 ? IconArrowUpRight : IconArrowDownRight;

  return (
    <Paper withBorder p="sm" shadow="md" radius="md" key={label}>
      <Group justify="apart">
        <div>
          <Text c="dimmed" fw={700} fz="xs" className={""}>
            {label}
          </Text>
          <Text fw={700} fz="xl">
            {value}
          </Text>
        </div>
      </Group>
      <Text c="dimmed" fz="sm" mt="2px">
        <Text component="span" c={diff > 0 ? "teal" : "red"} fw={700}>
          {diff}
        </Text>{" "}
        {/* {diff > 0 ? 'increase' : 'decrease'} compared to last month */}
        {text}
      </Text>
    </Paper>
  );
}
