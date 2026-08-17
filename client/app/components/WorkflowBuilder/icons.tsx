import React from 'react';
import {
  IconSettings,
  IconEye,
  IconArrowsExchange,
  IconBrain,
  IconWand,
  IconChartBar,
  IconFocus2,
  IconTags,
  IconAdjustments,
  IconCrop,
  IconFolderSearch,
  IconMovie,
  IconRocket,
  IconPlayerPlay,
  IconPhoto,
  IconMap,
  IconBoxMultiple,
  IconScan,
  IconCategory,
} from '@tabler/icons-react';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const iconMap: Record<string, React.ComponentType<any>> = {
  IconSettings,
  IconEye,
  IconArrowsExchange,
  IconBrain,
  IconWand,
  IconChartBar,
  IconFocus2,
  IconTags,
  IconAdjustments,
  IconCrop,
  IconFolderSearch,
  IconMovie,
  IconRocket,
  IconPlayerPlay,
  IconPhoto,
  IconMap,
  IconBoxMultiple,
  IconScan,
  IconCategory,
};

export function getCategoryIcon(name: string, size: number, color?: string): React.ReactNode {
  const Icon = iconMap[name];
  if (!Icon) return null;
  return <Icon size={size} color={color} stroke={1.5} />;
}

export function getStepIcon(name: string, size: number, color?: string): React.ReactNode {
  const Icon = iconMap[name];
  if (!Icon) return null;
  return <Icon size={size} color={color} stroke={1.5} />;
}
