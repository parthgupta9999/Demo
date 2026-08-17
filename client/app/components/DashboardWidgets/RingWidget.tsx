import { Center, Group, Paper, RingProgress, Text, rem } from "@mantine/core";
import { IconArrowDownRight, IconArrowUpRight } from "@tabler/icons-react";

interface RingWidgetProps {
  label: string;
  stats: string;
  progress: number;
  color: string;
  icon: string;
}

export function RingWidget({
  label,
  stats,
  progress,
  color,
  icon,
}: RingWidgetProps) {
  const icons = {
    up: IconArrowUpRight,
    down: IconArrowDownRight,
  };
  const Icon = icons[icon];
  const w1 = (
    <Paper withBorder shadow="md" radius="md" p="xs" key={label}>
      <Group>
        <RingProgress
          size={80}
          roundCaps
          thickness={8}
          sections={[{ value: progress, color: color }]}
          label={
            <Center>
              <Icon style={{ width: rem(20), height: rem(20) }} stroke={1.5} />
            </Center>
          }
        />

        <div>
          <Text c="dimmed" size="xs" fw={700}>
            {label}
          </Text>
          <Text fw={700} size="xl">
            {stats}
          </Text>
        </div>
      </Group>
    </Paper>
  );

  return <>{w1}</>;
}
