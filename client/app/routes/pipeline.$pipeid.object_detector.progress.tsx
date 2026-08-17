import type { LoaderFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { useState, useEffect } from "react";
import { useCookies } from "react-cookie";
import {
  Container,
  Title,
  Center,
  Stack,
  Text,
  Button,
  Alert,
  Loader,
  Group,
} from "@mantine/core";
import { IconInfoCircle, IconCheck, IconX } from "@tabler/icons-react";
import { fetchAndReturnData } from "~/utils/utils";

export const loader: LoaderFunction = async ({ params }) => {
  return json({ pipeid: params.pipeid! });
};

export default function ObjectDetectorProgress() {
  const { pipeid } = useLoaderData<{ pipeid: string }>();
  const nav = useNavigate();
  const [cookie, setCookie] = useCookies(["tapis-token"]);
  const token = cookie["tapis-token"]["access_token"];

  const [state, setState] = useState<string>("NOT_STARTED");
  const [error, setError] = useState<string | null>(null);
  const [hasShapefile, setHasShapefile] = useState(false);
  const [modelNameLine, setModelNameLine] = useState<string>("");

  useEffect(() => {
    const checkPipelineSteps = async () => {
      try {
        const pipelineData = await fetchAndReturnData(
          `/api/pipeline/${pipeid}/steps`,
          token,
        );
        // Check if heatmap step exists in the new array format
        const hasHeatmap = pipelineData.some((step: [string, number]) => step[0] === 'Heatmap');
        setHasShapefile(hasHeatmap);
      } catch (e) {
        console.error('Failed to check pipeline steps:', e);
      }
    };

    checkPipelineSteps();
  }, [pipeid, token]);

  useEffect(() => {
    let iv: ReturnType<typeof setInterval>;
    const poll = async () => {
      try {
               const data = await fetchAndReturnData(
                 `/api/pipeline/${pipeid}/object_detector/status`,
                 token,
               );
        const s = data.state;
        setState(s);
        const mn = typeof data.model_name === "string" ? data.model_name.trim() : "";
        setModelNameLine(mn ? `Model: ${mn}` : "");
        if (s === "FINISHED") {
          clearInterval(iv);
          // Don't automatically redirect - let user choose next step
        } else if (s === "FAILED") {
          clearInterval(iv);
          setError("Job failed. You can retry.");
        }
      } catch (e: any) {
        clearInterval(iv);
        setError(e.message);
      }
    };

    poll();
    iv = setInterval(poll, 6000);
    return () => clearInterval(iv);
  }, [pipeid, nav, token, hasShapefile]);

  const getStatusDisplay = (status: string) => {
    switch (status) {
      case "NOT_STARTED":
        return "Initializing...";
      case "STAGING":
      case "STAGING_INPUTS":
        return "Staging...";
      case "PENDING":
        return "Job queued...";
      case "RUNNING":
        return "Processing detection...";
      case "FINISHED":
        return "Completed!";
      case "FAILED":
        return "Job failed";
      case "CANCELLED":
        return "Job cancelled";
      default:
        return status.replace(/_/g, " ").toLowerCase();
    }
  };

  return (
    <Container size="sm" py="xl" style={{ textAlign: "center" }}>
      <Title order={2}>Running Object Detection</Title>
      {modelNameLine ? (
        <Text size="sm" c="dimmed" mt="xs">
          {modelNameLine}
        </Text>
      ) : null}

      <Center style={{ height: 120 }}>
        {state === "RUNNING" ? (
          <Stack align="center" gap="xs">
            <Loader size="lg" />
            <Text size="sm" c="dimmed">
              {getStatusDisplay(state)}
            </Text>
          </Stack>
        ) : state === "FINISHED" ? (
          <Stack align="center" gap="xs">
            <IconCheck size={48} color="green" />
            <Text size="sm" c="green">
              {getStatusDisplay(state)}
            </Text>
          </Stack>
        ) : state === "FAILED" ? (
          <Stack align="center" gap="xs">
            <IconX size={48} color="red" />
            <Text size="sm" c="red">
              {getStatusDisplay(state)}
            </Text>
          </Stack>
        ) : (
          <Stack align="center" gap="xs">
            <Loader size="lg" />
            <Text size="sm" c="dimmed">
              {getStatusDisplay(state)}
            </Text>
          </Stack>
        )}
      </Center>

      {error && (
        <Alert
          icon={<IconInfoCircle size={16} />}
          color="red"
          title="Error"
          mt="md"
        >
          {error}
        </Alert>
      )}

      <Stack gap="sm" mt="xl">
        <Text size="sm" c="dimmed">
          The Harvest detection system is processing your images to identify objects based on your configuration.
        </Text>
        
        {hasShapefile && (
          <Alert
            icon={<IconInfoCircle size={16} />}
            color="blue"
            title="Optional Next Step"
            mt="md"
          >
            You can now proceed to generate shapefiles using the detection results, or download the results directly.
          </Alert>
        )}
        
        {state === "FAILED" && (
               <Button
                 variant="outline"
                 onClick={() => nav(`/pipeline/${pipeid}/object_detector/configure`)}
               >
                 Retry Configuration
               </Button>
        )}

        {state === "FINISHED" && (
          <Group justify="center" gap="md">
            <Button
              onClick={() => nav(`/pipeline/${pipeid}/object_detector/download`)}
            >
              Download Results
            </Button>
            {hasShapefile && (
              <Button
                variant="outline"
                onClick={() => nav(`/pipeline/${pipeid}/shapefile/generate`)}
              >
                Generate Shapefiles
              </Button>
            )}
          </Group>
        )}
        
        <Button
          variant="outline"
          onClick={() => nav(`/pipeline/${pipeid}/overview`)}
        >
          Back to Overview
        </Button>
      </Stack>
    </Container>
  );
}
