import { useEffect, useState } from "react";
import type { LoaderFunction } from "@remix-run/node";
import { json, useLoaderData, useNavigate } from "@remix-run/react";
import { useCookies } from "react-cookie";
import { Container, Title, Text, Button, Loader, Center, Group, Stack } from "@mantine/core";
import { fetchAndReturnData } from "~/utils/utils";

export const loader: LoaderFunction = async ({ params }) => {
  return json({ pipeid: params.pipeid! });
};

export default function ProgressPage() {
  const { pipeid } = useLoaderData<{ pipeid: string }>();
  const nav = useNavigate();
  const [cookie, setCookie] = useCookies(["tapis-token"]);
  const token = cookie["tapis-token"]["access_token"];

  const [state, setState] = useState<string>("NOT_STARTED");
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);



  useEffect(() => {
    let iv: ReturnType<typeof setInterval>;
    const poll = async () => {
      try {
        const { state: s } = await fetchAndReturnData(
          `/api/pipeline/${pipeid}/heatmap/status`,
          token,
        );
        setState(s);
        if (s === "FINISHED") {
          clearInterval(iv);
          setRedirecting(true);
          // Add a small delay to show the redirecting state
          setTimeout(() => {
            nav(`/pipeline/${pipeid}/shapefile/visualize`);
          }, 1500);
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
    iv = setInterval(poll, 6000); // Check every 6 seconds
    return () => clearInterval(iv);
  }, [pipeid, nav, token]);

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
        return "Processing shapefile...";
      case "FINISHED":
        return redirecting ? "Redirecting to visualization..." : "Completed!";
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
      <Title order={2}>Creating Shapefile</Title>

      <Center style={{ height: 120 }}>
        {redirecting ? (
          <Stack align="center" gap="xs">
            <Loader size="xl" color="green" />
            <Text size="sm" color="dimmed">Redirecting...</Text>
          </Stack>
        ) : (
          <Loader size="xl" />
        )}
      </Center>

      <Text mt="md" size="lg">
        Status: <strong>{getStatusDisplay(state)}</strong>
      </Text>

      {(state === "STAGING" || state === "STAGING_INPUTS") && (
        <Text size="sm" color="dimmed" mt="xs">
          Preparing compute nodes and staging files.
        </Text>
      )}

      {state === "PENDING" && (
        <Text size="sm" color="dimmed" mt="xs">
          Job is queued and waiting for available resources.
        </Text>
      )}
      
      {state === "RUNNING" && (
        <Text size="sm" color="dimmed" mt="xs">
          Processing shapefile data.
        </Text>
      )}

      {error && (
        <>
          <Text color="red" mt="md">
            {error}
          </Text>
          <Button mt="md" onClick={() => nav(-1)}>
            Retry
          </Button>
        </>
      )}
    </Container>
  );
}
