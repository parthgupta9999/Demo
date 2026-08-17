import { useState } from 'react';
import { SimpleGrid, Card, Group, Text, Box, Modal, TextInput, Button, Stack } from '@mantine/core';
import { IconExternalLink } from '@tabler/icons-react';
import { useNavigate } from '@remix-run/react';
import { useCookies } from 'react-cookie';
import { SubmitData } from '~/utils/utils';
import classes from './StandaloneTools.module.css';

interface StandaloneTool {
  id: string;
  label: string;
  description: string;
  emoji: string;
  href?: string;
}

const tools: StandaloneTool[] = [
  {
    id: 'smart-labeler',
    label: 'Smart Labeler',
    description: 'AI-assisted geospatial data labeling',
    emoji: '🏷️',
  },
];

export function StandaloneTools() {
  const navigate = useNavigate();
  const [cookie] = useCookies(['tapis-token']);
  const [modalOpen, setModalOpen] = useState(false);
  const [jobName, setJobName] = useState('');
  const [slurm, setSlurm] = useState('default');
  const [loading, setLoading] = useState(false);

  const handleToolClick = (tool: StandaloneTool) => {
    if (tool.id === 'smart-labeler') {
      setModalOpen(true);
      return;
    }

    if (tool.href) {
      if (tool.href.startsWith('http://') || tool.href.startsWith('https://')) {
        window.location.href = tool.href;
      } else {
        navigate(tool.href);
      }
    } else {
      alert(`${tool.label} page coming soon`);
    }
  };

  const handleSmartLabelerSubmit = () => {
    const token = cookie["tapis-token"]?.["access_token"];
    if (!token) {
      alert('No authentication token found. Please refresh the page and try again.');
      return;
    }

    const today = new Date();
    const date =
      today.getFullYear() + '-' + (today.getMonth() + 1) + '-' + today.getDate();
    const time = today.getHours() + '-' + today.getMinutes() + '-' + today.getSeconds();
    const datetime = date + '-' + time;

    const data = {
      id: datetime,
      annotateImages: true,
      generateClassSupports: false,
      optimizeClassSupports: false,
      detect: false,
      visualizeDetections: false,
      slurm,
      name: jobName || `Smart Labeler ${datetime}`,
    };

    setLoading(true);
    SubmitData(`/newpipe/${datetime}?objectDetection=true`, data, token)
      .then((ret) => {
        setModalOpen(false);
        setJobName('');
        setSlurm('default');
        navigate(`/object-detection/image-annotator/${ret.data}`);
      })
      .catch(() => {
        alert('Error creating pipeline. Please try again.');
      })
      .finally(() => setLoading(false));
  };

  return (
    <>
      <Modal
        opened={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Smart Labeler"
        centered
        size="sm"
      >
        <Stack gap="md">
          <TextInput
            label="Name"
            placeholder="Enter job name"
            value={jobName}
            onChange={(e) => setJobName(e.currentTarget.value)}
          />
          <TextInput
            label="Slurm Account"
            placeholder="default"
            value={slurm}
            onChange={(e) => setSlurm(e.currentTarget.value)}
          />
          <Button
            fullWidth
            mt="sm"
            onClick={handleSmartLabelerSubmit}
            loading={loading}
          >
            Launch Smart Labeler
          </Button>
        </Stack>
      </Modal>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        {tools.map((tool) => (
          <Card
            key={tool.id}
            className={classes.toolCard}
            withBorder
            padding="md"
            radius="md"
            onClick={() => handleToolClick(tool)}
          >
            <Group gap="md" wrap="nowrap">
              <Text size="xl">{tool.emoji}</Text>
              <Box style={{ flex: 1, minWidth: 0 }}>
                <Text size="sm" fw={500} className={classes.toolLabel}>
                  {tool.label}
                </Text>
                <Text size="xs" c="dimmed">
                  {tool.description}
                </Text>
              </Box>
              <IconExternalLink size={16} className={classes.externalIcon} />
            </Group>
          </Card>
        ))}
      </SimpleGrid>
    </>
  );
}
