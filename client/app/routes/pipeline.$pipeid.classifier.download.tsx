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
import { IconDownload, IconInfoCircle, IconArrowLeft, IconCheck, IconCopy, IconFile } from "@tabler/icons-react";
import { fetchAndReturnData, getBaseURL } from "~/utils/utils";

export const loader: LoaderFunction = async ({ params }) => {
  return json({ pipeid: params.pipeid! });
};

export default function ClassifierDownload() {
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
    outputImagesBase: string;
    classFolders: Record<string, string>;
  } | null>(null);

  useEffect(() => {
    checkStatus();
  }, []);

  const checkStatus = async () => {
    try {
      const data = await fetchAndReturnData(
        `/api/pipeline/${pipeid}/classifier/status`,
        token,
      );
      const s = data.state;
      setState(s);
      
      if (s === "FINISHED") {
        await Promise.all([loadResults(), loadOutputPaths()]);
      } else if (s === "FAILED") {
        setError("Classification job failed");
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const loadResults = async () => {
    try {
      const data = await fetchAndReturnData(`/api/pipeline/${pipeid}/classifier/download`, token);
      setResults(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setError("Failed to load results: " + e.message);
    }
  };

  const loadOutputPaths = async () => {
    try {
      const data = await fetchAndReturnData(`/api/pipeline/${pipeid}/classifier/paths`, token);
      setOutputPaths(data);
    } catch (e: any) {
      console.warn("Failed to load output paths:", e.message);
    }
  };

  const handleDownload = async () => {
    try {
      const response = await fetch(`${getBaseURL()}/api/pipeline/${pipeid}/classifier/download`, {
        headers: {
          "Tapis-Token": token,
        },
      });
      
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `classifier_results_${pipeid}.json`;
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
          <Title order={2}>Download Classification Results</Title>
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
                <Text fw={500}>Classification Summary</Text>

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
                    Copy these paths to access your classification results and classified images:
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
                        Classified Images Base Directory:
                      </Text>
                      <Group gap="xs">
                        <TextInput
                          value={outputPaths.outputImagesBase}
                          readOnly
                          style={{ flex: 1 }}
                          size="sm"
                        />
                        <CopyButton value={outputPaths.outputImagesBase}>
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

                    {Object.keys(outputPaths.classFolders).length > 0 && (
                      <Box>
                        <Text fw={500} size="sm" mb="xs">
                          <IconFile size={16} style={{ marginRight: 8, verticalAlign: 'middle' }} />
                          Class-Specific Image Folders:
                        </Text>
                        <Stack gap="xs">
                          {Object.entries(outputPaths.classFolders).map(([className, folderPath]) => (
                            <Group key={className} gap="xs">
                              <Badge color="blue" style={{ minWidth: 100 }}>
                                {className}
                              </Badge>
                              <TextInput
                                value={folderPath}
                                readOnly
                                style={{ flex: 1 }}
                                size="sm"
                              />
                              <CopyButton value={folderPath}>
                                {({ copied, copy }) => (
                                  <Tooltip label={copied ? 'Copied!' : 'Copy path'}>
                                    <ActionIcon color={copied ? 'teal' : 'gray'} onClick={copy}>
                                      {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                                    </ActionIcon>
                                  </Tooltip>
                                )}
                              </CopyButton>
                            </Group>
                          ))}
                        </Stack>
                      </Box>
                    )}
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
                              <Badge color="blue">
                                {result.label || "N/A"}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Text size="sm">
                                {result.classifier_confidence ? result.classifier_confidence.toFixed(4) : "N/A"}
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
            Classification is still running. Please wait for completion before downloading results.
          </Alert>
        )}

        {state === "FAILED" && (
          <Alert icon={<IconInfoCircle size={16} />} color="red">
            Classification job failed. Please check the configuration and try again.
          </Alert>
        )}

        {state === "NOT_STARTED" && (
          <Alert icon={<IconInfoCircle size={16} />} color="yellow">
            No classification job has been started yet. Please configure and submit a classification job first.
          </Alert>
        )}
      </Stack>
    </Container>
  );
}

