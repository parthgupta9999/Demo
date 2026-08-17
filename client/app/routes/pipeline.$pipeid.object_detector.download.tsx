import type { LoaderFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { useState, useEffect } from "react";
import { useCookies } from "react-cookie";
import {
  Container,
  Title,
  Stack,
  Button,
  Card,
  Text,
  Group,
  Alert,
  Badge,
  Table,
  ScrollArea,
  LoadingOverlay,
  Box,
  TextInput,
  ActionIcon,
  CopyButton,
  Tooltip,
  Divider,
} from "@mantine/core";
import { IconDownload, IconInfoCircle, IconCheck, IconArrowLeft, IconCopy, IconFile } from "@tabler/icons-react";
import { fetchAndReturnData, getBaseURL } from "~/utils/utils";

export const loader: LoaderFunction = async ({ params }) => {
  return json({ pipeid: params.pipeid! });
};

export default function ObjectDetectorDownload() {
  const { pipeid } = useLoaderData<{ pipeid: string }>();
  const nav = useNavigate();
  const [cookie, setCookie] = useCookies(["tapis-token"]);
  const token = cookie["tapis-token"]["access_token"];

  const [state, setState] = useState<string>("NOT_STARTED");
  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [outputPaths, setOutputPaths] = useState<{
    jsonPath: string;
    imagesPath: string;
    annotatedImagesPath: string;
  } | null>(null);

  useEffect(() => {
    checkStatus();
  }, []);

  const checkStatus = async () => {
    try {
      const data = await fetchAndReturnData(
        `/api/pipeline/${pipeid}/object_detector/status`,
        token,
      );
      const s = data.state;
      setState(s);
      
      if (s === "FINISHED") {
        // Always try to load results and paths when FINISHED, regardless of how we got here
        await Promise.all([loadResults(), loadOutputPaths()]);
      } else if (s === "FAILED") {
        setError("Detection job failed");
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const loadResults = async () => {
    try {
      const data = await fetchAndReturnData(`/api/pipeline/${pipeid}/object_detector/download`, token);
      setResults(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError("Failed to load results: " + e.message);
    }
  };

  const loadOutputPaths = async () => {
    try {
      const data = await fetchAndReturnData(`/api/pipeline/${pipeid}/object_detector/paths`, token);
      setOutputPaths(data);
    } catch (e: any) {
      console.warn("Failed to load output paths:", e.message);
    }
  };

  const handleDownload = async () => {
    try {
      const response = await fetch(`${getBaseURL()}/api/pipeline/${pipeid}/object_detector/download`, {
        headers: {
          "Tapis-Token": token,
        },
      });
      
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `detection_results_${pipeid}.json`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      } else {
        setError("Failed to download results");
      }
    } catch (e: any) {
      setError("Download failed: " + e.message);
    }
  };

  if (loading) {
    return (
      <Container size="md" py="xl">
        <Box style={{ position: "relative", minHeight: 200 }}>
          <LoadingOverlay visible={loading} />
        </Box>
      </Container>
    );
  }

  return (
    <Container size="md" py="xl">
      <Stack>
        <Group justify="space-between">
          <Title order={2}>Download Detection Results</Title>
          <Button
            variant="outline"
            leftSection={<IconArrowLeft size={16} />}
            onClick={() => nav(`/pipeline/${pipeid}/overview`)}
          >
            Back to Overview
          </Button>
        </Group>

        {error && (
          <Alert icon={<IconInfoCircle size={16} />} color="red">
            {error}
          </Alert>
        )}

        {state === "FINISHED" && (
          <Stack>
            <Card shadow="sm" padding="lg" radius="md" withBorder>
              <Stack>
                <Text fw={500}>Detection Summary</Text>

                <Button
                  leftSection={<IconDownload size={16} />}
                  onClick={handleDownload}
                  size="lg"
                >
                  Download Results JSON
                </Button>
              </Stack>
            </Card>

            {outputPaths && (
              <Card shadow="sm" padding="lg" radius="md" withBorder>
                <Stack>
                  <Text fw={500} size="lg">Output File Paths</Text>
                  <Text size="sm" c="dimmed">
                    Copy these paths to access your detection results and annotated images:
                  </Text>
                  
                  <Divider />
                  
                  <Stack gap="md">
                    <Box>
                      <Text fw={500} size="sm" mb="xs">
                        <IconFile size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />
                        Results JSON File:
                      </Text>
                      <Group gap="xs">
                        <TextInput
                          value={outputPaths.jsonPath}
                          readOnly
                          style={{ flex: 1 }}
                          size="sm"
                        />
                        <CopyButton value={outputPaths.jsonPath}>
                          {({ copied, copy }) => (
                            <Tooltip label={copied ? 'Copied!' : 'Copy path'}>
                              <ActionIcon color={copied ? 'teal' : 'gray'} onClick={copy}>
                                {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                              </ActionIcon>
                            </Tooltip>
                          )}
                        </CopyButton>
                      </Group>
                    </Box>

                    <Box>
                      <Text fw={500} size="sm" mb="xs">
                        <IconFile size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />
                        Annotated Images Directory:
                      </Text>
                      <Group gap="xs">
                        <TextInput
                          value={outputPaths.annotatedImagesPath}
                          readOnly
                          style={{ flex: 1 }}
                          size="sm"
                        />
                        <CopyButton value={outputPaths.annotatedImagesPath}>
                          {({ copied, copy }) => (
                            <Tooltip label={copied ? 'Copied!' : 'Copy path'}>
                              <ActionIcon color={copied ? 'teal' : 'gray'} onClick={copy}>
                                {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                              </ActionIcon>
                            </Tooltip>
                          )}
                        </CopyButton>
                      </Group>
                    </Box>

                    <Box>
                      <Text fw={500} size="sm" mb="xs">
                        <IconFile size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />
                        Original Images Directory:
                      </Text>
                      <Group gap="xs">
                        <TextInput
                          value={outputPaths.imagesPath}
                          readOnly
                          style={{ flex: 1 }}
                          size="sm"
                        />
                        <CopyButton value={outputPaths.imagesPath}>
                          {({ copied, copy }) => (
                            <Tooltip label={copied ? 'Copied!' : 'Copy path'}>
                              <ActionIcon color={copied ? 'teal' : 'gray'} onClick={copy}>
                                {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                              </ActionIcon>
                            </Tooltip>
                          )}
                        </CopyButton>
                      </Group>
                    </Box>
                  </Stack>
                </Stack>
              </Card>
            )}

            {results.length > 0 && (
              <Card shadow="sm" padding="lg" radius="md" withBorder>
                <Stack>
                  <Text fw={500}>Sample Results Preview</Text>
                  <ScrollArea style={{ height: 300 }}>
                    <Table striped highlightOnHover>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Image</Table.Th>
                          <Table.Th>Label</Table.Th>
                          <Table.Th>Prediction</Table.Th>
                          <Table.Th>Confidence</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {results.slice(0, 10).map((result, index) => (
                          <Table.Tr key={index}>
                            <Table.Td>
                              <Text size="sm" truncate>
                                {result.img || `Image ${index + 1}`}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="sm">
                                {result.label || "N/A"}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="sm">
                                {result.prediction || "N/A"}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="sm">
                                {result.confidence ? result.confidence.toFixed(2) : "N/A"}
                              </Text>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </ScrollArea>
                  {results.length > 10 && (
                    <Text size="sm" c="dimmed" ta="center">
                      Showing first 10 results. Download the full JSON for complete data.
                    </Text>
                  )}
                </Stack>
              </Card>
            )}
          </Stack>
        )}

        {state === "RUNNING" && (
          <Alert icon={<IconInfoCircle size={16} />} color="blue">
            Detection is still running. Please wait for completion before downloading results.
          </Alert>
        )}

        {state === "FAILED" && (
          <Alert icon={<IconInfoCircle size={16} />} color="red">
            Detection job failed. Please check the configuration and try again.
          </Alert>
        )}

        {state === "NOT_STARTED" && (
          <Alert icon={<IconInfoCircle size={16} />} color="yellow">
            No detection job has been started yet. Please configure and submit a detection job first.
          </Alert>
        )}
      </Stack>
    </Container>
  );
}
