import {
  Container,
  Stack,
  Card,
  Group,
  Select,
  Button,
  Title,
  NumberInput,
  Checkbox,
  TextInput,
  Divider,
  Text,
  Alert,
  Loader,
  SegmentedControl,
} from "@mantine/core";
import { useLoaderData, useNavigate } from "@remix-run/react";
import type { LoaderFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { Formik, Field } from "formik";
import FormikTapisFileWrapper from "~/components/FileExplorer/FormikTapisFileWrapper";
import { useCookies } from "react-cookie";
import { allowed_systems, DEFAULT_SYSTEM, SubmitData } from "~/utils/utils";
import { useState } from "react";
import { SubmitButton } from "~/components/formik-mantine/index";

export const loader: LoaderFunction = async ({ params }) => {
  const pipeid = params.pipeid;
  if (!pipeid) throw new Response("Missing pipeid", { status: 400 });
  return json({ pipeid });
};

export default function ShapefileGenerate() {
  const { pipeid } = useLoaderData<{ pipeid: string }>();
  const navigate = useNavigate();
  const [cookie] = useCookies(["tapis-token"]);
  const token = cookie["tapis-token"]["access_token"];

  const [system, setSystem] = useState(DEFAULT_SYSTEM);
  const [generatorMode, setGeneratorMode] = useState<"detection" | "residue">("detection");
  const [customSprayMode, setCustomSprayMode] = useState(false);
  const [cameraCalibration, setCameraCalibration] = useState(false);
  const [sprayLevels, setSprayLevels] = useState([
    { name: "Low", threshold: 5 },
    { name: "Medium", threshold: 15 },
    { name: "High", threshold: 999 },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const initialValues = {
    system: DEFAULT_SYSTEM,
    generatorMode: "detection",
    jsonPath: "",
    imgDir: "",
    gridWidth: 30,
    gridHeight: 30,
    fovWidthFt: 29,
    fovHeightFt: 22,
    gpsOffsetXFt: 0,
    gpsOffsetYFt: 0,
    imageWidthPx: 4000,
    imageHeightPx: 3000,
  };


  const isPositiveInteger = (v: any) =>
    typeof v === "number" && Number.isFinite(v) && Number.isInteger(v) && v > 0;

  const validateForm = (values: any): string | null => {
    const mode = values.generatorMode || generatorMode;
    if (!values.system) return "Please select a filesystem system.";
    if (!values.jsonPath || !String(values.jsonPath).trim()) return "Please provide a JSON path.";
    if (mode === "detection" && (!values.imgDir || !String(values.imgDir).trim())) {
      return "Please provide an images directory.";
    }
    if (!isPositiveInteger(values.gridWidth) || !isPositiveInteger(values.gridHeight)) {
      return "Grid width and grid height must be positive whole numbers (no decimals, no zero).";
    }
    if (mode === "detection" && customSprayMode) {
      if (sprayLevels.length === 0) return "Please define at least one spray level.";
      const seenNames = new Set<string>();
      const thresholds: number[] = [];
      for (const level of sprayLevels) {
        if (!level.name || level.name.trim() === "") return "Each spray level must have a name.";
        if (level.threshold === null || level.threshold === undefined) {
          return "Each spray level must have a threshold.";
        }
        const nm = level.name.trim().toLowerCase();
        if (seenNames.has(nm)) {
          return "Spray level names must be unique.";
        }
        seenNames.add(nm);
        if (typeof level.threshold !== "number" || !Number.isFinite(level.threshold)) {
          return "Spray thresholds must be numeric values.";
        }
        thresholds.push(level.threshold);
      }
      for (let i = 1; i < thresholds.length; i += 1) {
        if (!(thresholds[i] > thresholds[i - 1])) {
          return "Custom spray thresholds must be strictly increasing and cannot be equal.";
        }
      }
    }
    if (cameraCalibration) {
      if (!isPositiveInteger(values.imageWidthPx) || !isPositiveInteger(values.imageHeightPx)) {
        return "Image width/height must be positive whole numbers.";
      }
      if (
        typeof values.fovWidthFt !== "number" ||
        !Number.isFinite(values.fovWidthFt) ||
        values.fovWidthFt <= 0 ||
        typeof values.fovHeightFt !== "number" ||
        !Number.isFinite(values.fovHeightFt) ||
        values.fovHeightFt <= 0
      ) {
        return "Field-of-view width/height must be greater than 0.";
      }
    }
    return null;
  };

  const isFormValid = (values: any) => {
    return validateForm(values) === null;
  };

  const handleSubmit = (values: any) => {
    const validationError = validateForm(values);
    if (validationError) {
      setSubmitError(validationError);
      return;
    }
    setSubmitError("");

    setIsSubmitting(true);

    let sprayConfig: {
      mode: string;
      levels: string[];
      thresholds: number[];
    } = {
      mode: "binary",
      levels: [] as string[],
      thresholds: [] as number[]
    };

    if (values.generatorMode === "detection" && customSprayMode) {
      sprayConfig.mode = "custom";
      sprayConfig.levels = sprayLevels.map(level => level.name.trim());
      sprayConfig.thresholds = sprayLevels.map(level => level.threshold);
    }

    let value = {
      systemId: values["system"] || DEFAULT_SYSTEM,
      generatorMode: values["generatorMode"] || "detection",
      jsonPath: values["jsonPath"],
      imgDir: values["generatorMode"] === "detection" ? values["imgDir"] : "",
      gridWidth: values["gridWidth"] || 30,
      gridHeight: values["gridHeight"] || 30,
      sprayMode: sprayConfig.mode,
      sprayLevels: sprayConfig.levels,
      sprayThresholds: sprayConfig.thresholds,
      fovWidthFt: values["fovWidthFt"] || 29,
      fovHeightFt: values["fovHeightFt"] || 22,
      gpsOffsetXFt: values["gpsOffsetXFt"] || 0,
      gpsOffsetYFt: values["gpsOffsetYFt"] || 0,
      imageWidthPx: values["imageWidthPx"] || 4000,
      imageHeightPx: values["imageHeightPx"] || 3000,
    };

    SubmitData(`/api/pipeline/${pipeid}/heatmap/submit`, value, token).then(
      () => {
        navigate(`/pipeline/${pipeid}/shapefile/progress`);
      },
    ).catch(() => {
      setSubmitError("Failed to submit shapefile generation job.");
      setIsSubmitting(false);
    });
  };

  const addSprayLevel = () => {
    setSprayLevels([...sprayLevels, { name: `Level${sprayLevels.length + 1}`, threshold: 0 }]);
  };

  const removeSprayLevel = (index: number) => {
    setSprayLevels(sprayLevels.filter((_, i) => i !== index));
  };

  const updateSprayLevel = (index: number, field: 'name' | 'threshold', value: string | number) => {
    const newLevels = [...sprayLevels];
    newLevels[index] = { ...newLevels[index], [field]: value };
    setSprayLevels(newLevels);
  };

  return (
    <Container size="md" py="xl">
      <Title order={1}>Shapefile Generation</Title>

      <Card shadow="md" padding="md" radius="md" withBorder mt="lg">
        <Formik
          initialValues={initialValues}
          enableReinitialize={true}
          onSubmit={(values) => handleSubmit(values)}
        >
          {({ values, setFieldValue }) => (
          <form>
            <Stack gap="md">
              <Select
                mt="md"
                comboboxProps={{ withinPortal: true }}
                data={allowed_systems}
                label="Filesystem System"
                placeholder="Pick a system"
                defaultValue={DEFAULT_SYSTEM}
                name="system"
                onChange={(value) => {
                  setSystem(value || "");
                  setFieldValue("system", value || "");
                }}
              />

              <SegmentedControl
                value={values.generatorMode}
                onChange={(value) => {
                  const mode = value as "detection" | "residue";
                  setGeneratorMode(mode);
                  setFieldValue("generatorMode", mode);
                  if (mode === "residue") {
                    setCustomSprayMode(false);
                    setCameraCalibration(false);
                  }
                }}
                fullWidth
                data={[
                  { label: "Detection", value: "detection" },
                  { label: "Residue", value: "residue" },
                ]}
              />

              <FormikTapisFileWrapper
                name="jsonPath"
                label={values.generatorMode === "residue" ? "Residue JSON file" : "Result JSON file"}
                required={true}
                description="Browse to result.json"
                systemId={system}
                disabled={!system}
                files={true}
                dirs={false}
              />

              {values.generatorMode === "detection" && (
                <FormikTapisFileWrapper
                  name="imgDir"
                  label="Images directory"
                  required={true}
                  description="Browse to images directory"
                  systemId={system}
                  disabled={!system}
                  files={false}
                  dirs={true}
                />
              )}

              <Divider label="Grid Configuration" labelPosition="center" />

              <Group grow>
                <Field name="gridWidth">
                  {({ field }: any) => (
                    <NumberInput
                      label="Grid Width (feet)"
                      description="Width of each polygon in feet"
                      placeholder="30"
                      min={1}
                      max={1000}
                      value={field.value}
                      onChange={(value) => {
                        field.onChange({ target: { name: field.name, value: value } });
                      }}
                      onBlur={field.onBlur}
                      name={field.name}
                    />
                  )}
                </Field>
                <Field name="gridHeight">
                  {({ field }: any) => (
                    <NumberInput
                      label="Grid Height (feet)"
                      description="Height of each polygon in feet"
                      placeholder="30"
                      min={1}
                      max={1000}
                      value={field.value}
                      onChange={(value) => {
                        field.onChange({ target: { name: field.name, value: value } });
                      }}
                      onBlur={field.onBlur}
                      name={field.name}
                    />
                  )}
                </Field>
              </Group>

              {values.generatorMode === "detection" && (
                <>
                  <Divider label="Spray Level Configuration" labelPosition="center" />

                  <Checkbox
                    label="Use custom spray levels (uncheck for binary Yes/No)"
                    checked={customSprayMode}
                    onChange={(event) => setCustomSprayMode(event.currentTarget.checked)}
                  />

                  {customSprayMode && (
                    <Card withBorder p="md">
                      <Text size="sm" mb="md">
                        Define custom spray levels with thresholds. Higher threshold = higher spray intensity.
                      </Text>

                      {sprayLevels.map((level, index) => (
                        <Group key={index} mb="sm" align="flex-end">
                          <TextInput
                            label={`Level ${index + 1} Name`}
                            placeholder="e.g., Low, Medium, High"
                            value={level.name}
                            onChange={(event) => updateSprayLevel(index, 'name', event.currentTarget.value)}
                            style={{ flex: 1 }}
                            error={!level.name || level.name.trim() === '' ? "Name is required" : null}
                          />
                          <NumberInput
                            label={`Level ${index + 1} Threshold`}
                            placeholder="0"
                            value={level.threshold}
                            onChange={(value) => updateSprayLevel(index, 'threshold', value || 0)}
                            min={0}
                            style={{ flex: 1 }}
                            error={level.threshold === null || level.threshold === undefined ? "Threshold is required" : null}
                          />
                          {sprayLevels.length > 1 && (
                            <Button
                              color="red"
                              variant="outline"
                              onClick={() => removeSprayLevel(index)}
                              size="sm"
                            >
                              Remove
                            </Button>
                          )}
                        </Group>
                      ))}
                      <Button
                        variant="outline"
                        onClick={addSprayLevel}
                        size="sm"
                        mt="sm"
                      >
                        Add Level
                      </Button>
                    </Card>
                  )}

                  {!customSprayMode && (
                    <Alert color="blue" title="Binary Mode">
                      Spray levels will be binary: <strong>Yes</strong> (spray needed) or <strong>No</strong> (no spray needed)
                    </Alert>
                  )}

                  <Divider label="Camera Calibration" labelPosition="center" />

                  <Checkbox
                    label="Enable camera calibration"
                    checked={cameraCalibration}
                    onChange={(event) => setCameraCalibration(event.currentTarget.checked)}
                  />

                  {cameraCalibration && (
                    <Card withBorder p="md">
                      <Text size="sm" mb="md">
                        This assumes GPS and camera are at the center of the image.
                      </Text>
                      <Group grow>
                        <Field name="fovWidthFt">
                          {({ field }: any) => (
                            <NumberInput
                              label="Field of View Width (feet)"
                              min={1}
                              value={field.value}
                              onChange={(value) => {
                                field.onChange({ target: { name: field.name, value: value } });
                              }}
                              onBlur={field.onBlur}
                              name={field.name}
                            />
                          )}
                        </Field>
                        <Field name="fovHeightFt">
                          {({ field }: any) => (
                            <NumberInput
                              label="Field of View Height (feet)"
                              min={1}
                              value={field.value}
                              onChange={(value) => {
                                field.onChange({ target: { name: field.name, value: value } });
                              }}
                              onBlur={field.onBlur}
                              name={field.name}
                            />
                          )}
                        </Field>
                      </Group>
                      <Group grow mt="sm">
                        <Field name="gpsOffsetXFt">
                          {({ field }: any) => (
                            <NumberInput
                              label="GPS Offset X (feet)"
                              value={field.value}
                              onChange={(value) => {
                                field.onChange({ target: { name: field.name, value: value } });
                              }}
                              onBlur={field.onBlur}
                              name={field.name}
                            />
                          )}
                        </Field>
                        <Field name="gpsOffsetYFt">
                          {({ field }: any) => (
                            <NumberInput
                              label="GPS Offset Y (feet)"
                              value={field.value}
                              onChange={(value) => {
                                field.onChange({ target: { name: field.name, value: value } });
                              }}
                              onBlur={field.onBlur}
                              name={field.name}
                            />
                          )}
                        </Field>
                      </Group>
                      <Group grow mt="sm">
                        <Field name="imageWidthPx">
                          {({ field }: any) => (
                            <NumberInput
                              label="Image Width (px)"
                              min={1}
                              value={field.value}
                              onChange={(value) => {
                                field.onChange({ target: { name: field.name, value: value } });
                              }}
                              onBlur={field.onBlur}
                              name={field.name}
                            />
                          )}
                        </Field>
                        <Field name="imageHeightPx">
                          {({ field }: any) => (
                            <NumberInput
                              label="Image Height (px)"
                              min={1}
                              value={field.value}
                              onChange={(value) => {
                                field.onChange({ target: { name: field.name, value: value } });
                              }}
                              onBlur={field.onBlur}
                              name={field.name}
                            />
                          )}
                        </Field>
                      </Group>
                    </Card>
                  )}
                </>
              )}

              <Group justify="flex-end" mt="md">
                {submitError ? (
                  <Alert color="red" title="Validation error" mb="sm" w="100%">
                    {submitError}
                  </Alert>
                ) : null}
                {isSubmitting ? (
                  <Group gap="xs">
                    <Loader size="sm" color="blue" />
                    <Text size="sm" c="blue">Redirecting to progress page...</Text>
                  </Group>
                ) : (
                  <SubmitButton disabled={!isFormValid(values)}>
                    Start Generation
                  </SubmitButton>
                )}
              </Group>
            </Stack>
          </form>
          )}
        </Formik>
      </Card>
    </Container>
  );
}
