import { useState, useEffect } from "react";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { json } from "@remix-run/node";
import type { LoaderFunctionArgs } from "@remix-run/node";
import {
  Container,
  Title,
  Text,
  TextInput,
  Button,
  Stack,
  Group,
  Card,
  NumberInput,
  Alert,
  ActionIcon,
  Divider,
  Badge,
  Select,
  Paper,
  Box,
} from "@mantine/core";
import { IconInfoCircle, IconCheck, IconPlus, IconTrash } from "@tabler/icons-react";
import { DEFAULT_SYSTEM, SubmitData, allowed_systems, fetchAndReturnData } from "~/utils/utils";
import { useCookies } from "react-cookie";
import { ModelSelector } from "~/components/ModelSelector/ModelSelector";

export async function loader({ params }: LoaderFunctionArgs) {
  const { pipeid } = params;
  return json({ pipeid });
}

export default function ObjectDetectorConfigure() {
  const { pipeid } = useLoaderData() as { pipeid: string };
  const navigate = useNavigate();
  const [cookie] = useCookies(["tapis-token"]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  const [class_configs, setClass_configs] = useState([
    { class_name: "", search_terms: "" }
  ]);
  const [confidence_threshold, setConfidence_threshold] = useState(0.1);
  const [input_path, setInput_path] = useState("");
  const [system, setSystem] = useState(DEFAULT_SYSTEM);
  const [selectedModelName, setSelectedModelName] = useState("");

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const token = cookie["tapis-token"]?.["access_token"];
      console.log("Cookie structure:", cookie);
      console.log("Token being sent:", token ? `${token.substring(0, 20)}...` : "No token");
      
      if (!token) {
        console.error("No token found in cookies");
        return;
      }
      
      const data = await fetchAndReturnData(`/api/pipeline/${pipeid}/object_detector/configure`, token);
      if (data.config) {
        setClass_configs(
          (data.config.class_configs || [{ class_name: "", search_terms: "" }]).map(
            (c: { class_name: string; search_terms: string | string[] }) => ({
              class_name: c.class_name,
              search_terms: Array.isArray(c.search_terms) ? c.search_terms.join(", ") : c.search_terms ?? "",
            })
          )
        );
        setConfidence_threshold(data.config.confidence_threshold || 0.1);
        setInput_path(data.config.input_path || "");
        setSystem(data.config.system || DEFAULT_SYSTEM);
        const mn = data.config?.model_name;
        setSelectedModelName(typeof mn === "string" && mn.trim() ? mn.trim() : "");
      }
    } catch (error: any) {
      console.error("Error fetching config:", error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        setStatus("Authentication failed. Please refresh the page and try again.");
      } else {
        setStatus("Error: Failed to load configuration");
      }
    }
  };

  const addClass = () => {
    setClass_configs([...class_configs, { class_name: "", search_terms: "" }]);
  };

  const removeClass = (index: number) => {
    if (class_configs.length > 1) {
      setClass_configs(class_configs.filter((_, i) => i !== index));
    }
  };

  const updateClass = (index: number, field: string, value: string) => {
    const updated = [...class_configs];
    updated[index] = { ...updated[index], [field]: value };
    setClass_configs(updated);
  };

  const handleSubmit = async () => {
    // Validate input path
    if (!input_path.trim()) {
      setStatus("Please provide an input path for the images");
      return;
    }

    // Validate all classes
    const validConfigs = class_configs.filter(config => 
      config?.class_name?.trim() && config?.search_terms?.trim()
    );

    if (validConfigs.length === 0) {
      setStatus("Please add at least one class configuration");
      return;
    }
    if (!selectedModelName.trim()) {
      setStatus("Please select a detection model");
      return;
    }

    setLoading(true);
    setStatus("");

    try {
      // Process search terms for each class
      const processedConfigs = validConfigs.map(config => ({
        class_name: config.class_name.trim(),
        search_terms: config.search_terms.split(",").map(term => term.trim()).filter(term => term)
      }));

      // First configure the detection system
      const token = cookie["tapis-token"]?.["access_token"];
      if (!token) {
        console.error("No token found for submit");
        setStatus("Error: No authentication token found");
        return;
      }
      
      const configPayload: Record<string, unknown> = {
        class_configs: processedConfigs,
        confidence_threshold: confidence_threshold,
        input_path: input_path.trim(),
        system: system,
        model_name: selectedModelName.trim(),
      };
      const configResponse = await SubmitData(
        `/api/pipeline/${pipeid}/object_detector/configure`,
        configPayload,
        token,
      );

      if (configResponse.status !== 200) {
        throw new Error("Configuration failed");
      }

      const submitResponse = await SubmitData(`/api/pipeline/${pipeid}/object_detector/submit`, {}, token);
      const submitData = submitResponse.data;

      if (submitData.status === "success") {
        setStatus("Detection job submitted successfully!");
        setTimeout(() => {
          navigate(`/pipeline/${pipeid}/object_detector/progress`);
        }, 2000);
      } else {
        setStatus(`Error: ${submitData.message || "Submit failed"}`);
      }
    } catch (error: any) {
      const msg =
        error?.response?.data?.message ||
        error?.message ||
        "Request failed";
      setStatus(`Error: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container size="md" py="xl">
      <Stack>
        <Title order={2}>Object Detection Configuration</Title>
        
        <Alert icon={<IconInfoCircle size={16} />} color="blue">
          Configure the Harvest detection system to identify multiple object classes in your images.
          Add class names and search terms that describe the objects you want to detect.
        </Alert>

        <Card shadow="sm" padding="lg" radius="md" withBorder>
          <Stack>
            <Select
              label="Filesystem System"
              placeholder="Pick a system"
              data={allowed_systems}
              value={system}
              onChange={(value) => setSystem(value || "expanse-tapis")}
              required
            />
            
            <TextInput
              label="Input Path"
              placeholder="e.g., /path/to/images or tapis://system/path/to/images"
              description="Path to the directory containing images to classify"
              value={input_path}
              onChange={(event) => setInput_path(event.currentTarget.value)}
              required
            />

            <Paper
              withBorder
              p="md"
              radius="md"
              style={{
                background: "linear-gradient(135deg, #f8fbff 0%, #f0f7ff 100%)",
              }}
            >
              <Box>
                <ModelSelector
                  selectionValue="display_name"
                  selectedModelIds={selectedModelName ? [selectedModelName] : []}
                  onModelSelect={(name) => setSelectedModelName(name)}
                  onModelDeselect={() => setSelectedModelName("")}
                  multiSelect={false}
                  filterList={[
                     "bounding-box",
                     "grounding dino",
                     "grounding",
                     "yoloe",
                     "sam3",
                     "sam 3",
                     "owlv2",
                     "owl-v2",
                     "OWLv2",
                  ]}
                  tapisToken={cookie["tapis-token"]?.["access_token"] || ""}
                />
              </Box>
            </Paper>
          </Stack>
        </Card>

        <Card shadow="sm" padding="lg" radius="md" withBorder>
          <Stack>
            <Group justify="space-between">
              <Text fw={500}>Object Classes</Text>
              <Button
                leftSection={<IconPlus size={16} />}
                variant="outline"
                size="sm"
                onClick={addClass}
              >
                Add Class
              </Button>
            </Group>

            {class_configs.map((config, index) => (
              <Card key={index} withBorder padding="md" style={{ backgroundColor: "#f8f9fa" }}>
                <Stack>
                  <Group justify="space-between">
                    <Badge size="lg" variant="light">
                      Class {index + 1}
                    </Badge>
                    {class_configs.length > 1 && (
                      <ActionIcon
                        color="red"
                        variant="subtle"
                        onClick={() => removeClass(index)}
                      >
                        <IconTrash size={16} />
                      </ActionIcon>
                    )}
                  </Group>

                  <TextInput
                    label="Class Name"
                    placeholder="Enter class name"
                    value={config.class_name}
                    onChange={(event) => updateClass(index, "class_name", event.currentTarget.value)}
                    required
                  />

                  <TextInput
                    label="Search Terms"
                    placeholder="Enter comma-separated terms that describe the objects you want to detect"
                    description="Enter comma-separated terms that describe the objects you want to detect"
                    value={config.search_terms}
                    onChange={(event) => updateClass(index, "search_terms", event.currentTarget.value)}
                    required
                  />
                </Stack>
              </Card>
            ))}

            <Divider />

            <NumberInput
              label="Confidence Threshold"
              placeholder="0.1"
              min={0.01}
              max={1.0}
              step={0.01}
              decimalScale={2}
              value={confidence_threshold}
              onChange={(value) => setConfidence_threshold(typeof value === 'number' ? value : 0.1)}
              description="Minimum confidence score for detections (0.01 - 1.0)"
            />

            {status && (
              <Alert
                icon={status.includes("Error") ? <IconInfoCircle size={16} /> : <IconCheck size={16} />}
                color={status.includes("Error") ? "red" : "green"}
              >
                {status}
              </Alert>
            )}

            <Group justify="flex-end">
              <Button
                variant="outline"
                onClick={() => navigate(`/pipeline/${pipeid}/overview`)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                loading={loading}
                disabled={
                  !input_path.trim() ||
                  !selectedModelName.trim() ||
                  class_configs.every(
                    (config) => !config?.class_name?.trim() || !config?.search_terms?.trim(),
                  )
                }
              >
                Submit Detection Job
              </Button>
            </Group>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
