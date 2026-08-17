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
  Divider,
  Badge,
  Select,
  Paper,
  Box,
} from "@mantine/core";
import { IconInfoCircle, IconCheck, IconArrowRight } from "@tabler/icons-react";
import { DEFAULT_SYSTEM, SubmitData, allowed_systems, fetchAndReturnData } from "~/utils/utils";
import { useCookies } from "react-cookie";
import { ModelSelector } from "~/components/ModelSelector/ModelSelector";

export async function loader({ params }: LoaderFunctionArgs) {
  const { pipeid } = params;
  return json({ pipeid });
}

export default function ClassifierSetup() {
  const { pipeid } = useLoaderData() as { pipeid: string };
  const navigate = useNavigate();
  const [cookie] = useCookies(["tapis-token"]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  const [numClasses, setNumClasses] = useState(1);
  const [classes, setClasses] = useState<Array<{ class_name: string; source_image_path: string }>>([
    { class_name: "", source_image_path: "" }
  ]);
  const [input_json_path, setInput_json_path] = useState("");
  const [input_images_dir, setInput_images_dir] = useState("");
  const [system, setSystem] = useState(DEFAULT_SYSTEM);
  const [selectedModelName, setSelectedModelName] = useState("");

  useEffect(() => {
    fetchConfig();
    tryPrefillFromObjectDetector();
  }, []);

  useEffect(() => {
    if (numClasses > classes.length) {
      const newClasses = [...classes];
      while (newClasses.length < numClasses) {
        newClasses.push({ class_name: "", source_image_path: "" });
      }
      setClasses(newClasses);
    } else if (numClasses < classes.length) {
      setClasses(classes.slice(0, numClasses));
    }
  }, [numClasses]);

  const tryPrefillFromObjectDetector = async () => {
    try {
      const token = cookie["tapis-token"]?.["access_token"];
      if (!token) return;

      const paths = await fetchAndReturnData(`/api/pipeline/${pipeid}/object_detector/paths`, token);
      if (paths?.jsonPath) {
        setInput_json_path(paths.jsonPath);
      }
      if (paths?.imagesPath) {
        setInput_images_dir(paths.imagesPath);
      }
    } catch (e) {
      console.log("Could not prefill from object detector:", e);
    }
  };

  const fetchConfig = async () => {
    try {
      const token = cookie["tapis-token"]?.["access_token"];
      if (!token) {
        console.error("No token found in cookies");
        return;
      }
      
      const data = await fetchAndReturnData(`/api/pipeline/${pipeid}/classifier/configure`, token);
      if (data.config) {
        const configs = data.config.class_configs || [];
        if (configs.length > 0) {
          setNumClasses(configs.length);
          setClasses(configs.map((c: any) => ({
            class_name: c.class_name || "",
            source_image_path: c.source_image_path || ""
          })));
        }
        setInput_json_path(data.config.input_json_path || "");
        setInput_images_dir(data.config.input_images_dir || "");
        setSystem(data.config.system || DEFAULT_SYSTEM);
        const mn = data.config?.model_name;
        setSelectedModelName(typeof mn === "string" && mn.trim() ? mn.trim() : "");
      }
    } catch (error: any) {
      console.error("Error fetching config:", error);
    }
  };

  const updateClass = (index: number, field: string, value: string) => {
    const updated = [...classes];
    updated[index] = { ...updated[index], [field]: value };
    setClasses(updated);
  };

  const handleNext = async () => {
    if (!input_json_path || !input_json_path.trim()) {
      setStatus("Please provide an input JSON path (object detector output)");
      return;
    }

    if (!input_images_dir || !input_images_dir.trim()) {
      setStatus("Please provide an input images directory");
      return;
    }
    if (!Number.isInteger(numClasses) || numClasses <= 0) {
      setStatus("Number of classes must be a positive whole number.");
      return;
    }

    const validClasses = classes.filter(c => c.class_name.trim() && c.source_image_path.trim());
    if (validClasses.length === 0) {
      setStatus("Please add at least one class with name and source image path");
      return;
    }

    if (validClasses.length !== numClasses) {
      setStatus("Please fill in all class names and source image paths");
      return;
    }
    if (!selectedModelName.trim()) {
      setStatus("Please select a classifier model");
      return;
    }

    setLoading(true);
    setStatus("");

    try {
      const token = cookie["tapis-token"]?.["access_token"];
      if (!token) {
        setStatus("Error: No authentication token found");
        return;
      }

      const classData = validClasses.map(c => ({
        class_name: c.class_name.trim(),
        source_image_path: c.source_image_path.trim(),
        crop_coordinates: [0, 0, 100, 100]
      }));

      await SubmitData(`/api/pipeline/${pipeid}/classifier/configure`, {
        class_configs: classData,
        input_json_path: input_json_path.trim(),
        input_images_dir: input_images_dir.trim(),
        system: system,
        model_name: selectedModelName.trim(),
      }, token);

      navigate(`/pipeline/${pipeid}/classifier/crop`);
    } catch (error: any) {
      setStatus(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container size="md" py="xl">
      <Stack>
        <Title order={2}>Object Classification Setup</Title>
        
        <Alert icon={<IconInfoCircle size={16} />} color="blue">
          Step 1 of 2: Configure the number of classes and provide source images. 
          In the next step, you'll crop reference patches from each image.
        </Alert>

        <Card shadow="sm" padding="lg" radius="md" withBorder>
          <Stack>
            <Select
              label="Filesystem System"
              placeholder="Pick a system"
              data={allowed_systems}
              value={system}
              onChange={(value) => setSystem(value || DEFAULT_SYSTEM)}
              required
            />
            
            <TextInput
              label="Input JSON Path (Object Detector Output)"
              placeholder="e.g., /path/to/object_detector_output/overall_results.json"
              description="Path to the object detector JSON output file"
              value={input_json_path}
              onChange={(event) => setInput_json_path(event.currentTarget.value)}
              required
            />

            <TextInput
              label="Input Images Directory"
              placeholder="e.g., /path/to/images"
              description="Path to the directory containing target images"
              value={input_images_dir}
              onChange={(event) => setInput_images_dir(event.currentTarget.value)}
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
                  filterList={["dinov3", "dino v3", "vit-s/16"]}
                  tapisToken={cookie["tapis-token"]?.["access_token"] || ""}
                />
              </Box>
            </Paper>
          </Stack>
        </Card>

        <Card shadow="sm" padding="lg" radius="md" withBorder>
          <Stack>
            <Group justify="space-between">
              <Text fw={500}>Number of Classes</Text>
            </Group>

            <NumberInput
              label="Number of Classes"
              placeholder="1"
              min={1}
              max={20}
              value={numClasses}
              onChange={(value) => setNumClasses(typeof value === 'number' ? value : 1)}
              description="How many different classes do you want to classify?"
            />

            <Divider />

            <Text fw={500} mt="md">Class Configuration</Text>

            {classes.map((cls, index) => (
              <Card key={index} withBorder padding="md" style={{ backgroundColor: "#f8f9fa" }}>
                <Stack>
                  <Group justify="space-between">
                    <Badge size="lg" variant="light">
                      Class {index + 1}
                    </Badge>
                  </Group>

                  <TextInput
                    label="Class Name"
                    placeholder="e.g., plant, weed, crop"
                    value={cls.class_name}
                    onChange={(event) => updateClass(index, "class_name", event.currentTarget.value)}
                    required
                  />

                  <TextInput
                    label="Source Image Path"
                    placeholder="e.g., /path/to/reference_image.jpg"
                    description="Path to the reference image for this class"
                    value={cls.source_image_path}
                    onChange={(event) => updateClass(index, "source_image_path", event.currentTarget.value)}
                    required
                  />
                </Stack>
              </Card>
            ))}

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
                onClick={handleNext}
                loading={loading}
                rightSection={<IconArrowRight size={16} />}
                disabled={
                  !input_json_path.trim() ||
                  !input_images_dir.trim() ||
                  classes.some(c => !c.class_name.trim() || !c.source_image_path.trim()) ||
                  !selectedModelName.trim()
                }
              >
                Next: Crop Reference Patches
              </Button>
            </Group>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}

