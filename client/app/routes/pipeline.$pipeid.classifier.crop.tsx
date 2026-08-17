import { useState, useEffect, useRef } from "react";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { json } from "@remix-run/node";
import type { LoaderFunctionArgs } from "@remix-run/node";
import {
  Container,
  Title,
  Text,
  Button,
  Stack,
  Group,
  Card,
  Alert,
  Badge,
  Modal,
  Box,
  Progress,
} from "@mantine/core";
import { IconInfoCircle, IconCheck, IconArrowRight, IconArrowLeft } from "@tabler/icons-react";
import { DEFAULT_SYSTEM, SubmitData, fetchAndReturnData, getBaseURL, getImg } from "~/utils/utils";
import { useCookies } from "react-cookie";
import ReactCrop, {
  centerCrop,
  makeAspectCrop,
  Crop,
  PixelCrop,
} from "react-image-crop";
import "node_modules/react-image-crop/dist/ReactCrop.css";

export async function loader({ params }: LoaderFunctionArgs) {
  const { pipeid } = params;
  return json({ pipeid });
}

function centerAspectCrop(
  mediaWidth: number,
  mediaHeight: number,
  aspect: number,
) {
  return centerCrop(
    makeAspectCrop(
      {
        unit: "%",
        width: 90,
      },
      aspect,
      mediaWidth,
      mediaHeight,
    ),
    mediaWidth,
    mediaHeight,
  );
}

export default function ClassifierCrop() {
  const { pipeid } = useLoaderData() as { pipeid: string };
  const navigate = useNavigate();
  const [cookie] = useCookies(["tapis-token"]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  const [classes, setClasses] = useState<Array<{
    class_name: string;
    source_image_path: string;
    crop_coordinates: number[];
    imageUrl?: string;
    imageLoaded?: boolean;
  }>>([]);
  const [currentClassIndex, setCurrentClassIndex] = useState(0);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const imgRef = useRef<HTMLImageElement>(null);
  const [naturalWidth, setNaturalWidth] = useState<number>(0);
  const [naturalHeight, setNaturalHeight] = useState<number>(0);
  const [system, setSystem] = useState(DEFAULT_SYSTEM);

  const restoreCropFromCoordinates = (coords: number[], imgWidth: number, imgHeight: number) => {
    if (!coords || coords.length !== 4) return undefined;
    const [x1, y1, x2, y2] = coords;
    const width = x2 - x1;
    const height = y2 - y1;
    if (width > 0 && height > 0 && x1 >= 0 && y1 >= 0 && x2 <= imgWidth && y2 <= imgHeight) {
      return {
        x: x1,
        y: y1,
        width: width,
        height: height,
        unit: 'px' as const,
      };
    }
    return undefined;
  };

  useEffect(() => {
    loadConfig();
  }, []);

  useEffect(() => {
    const token = cookie["tapis-token"]?.["access_token"];
    if (token && classes.length > 0 && currentClassIndex >= 0 && currentClassIndex < classes.length) {
      const currentClass = classes[currentClassIndex];
      if (currentClass?.source_image_path && (!currentClass.imageLoaded || !currentClass.imageUrl)) {
        loadImageForClass(currentClassIndex, currentClass.source_image_path, token);
      } else if (currentClass?.imageLoaded && imgRef.current && naturalWidth > 0 && naturalHeight > 0) {
        // Image is already loaded, restore crop if it exists
        if (currentClass.crop_coordinates && currentClass.crop_coordinates.length === 4) {
          const restoredCrop = restoreCropFromCoordinates(currentClass.crop_coordinates, naturalWidth, naturalHeight);
          if (restoredCrop) {
            setCrop(restoredCrop);
            setCompletedCrop(restoredCrop as PixelCrop);
          }
        }
      }
    }
  }, [currentClassIndex, classes.length]);

  const loadConfig = async () => {
    try {
      const token = cookie["tapis-token"]?.["access_token"];
      if (!token) {
        console.error("No token found in cookies");
        return;
      }
      
      const data = await fetchAndReturnData(`/api/pipeline/${pipeid}/classifier/configure`, token);
      if (data.config) {
        const configs = data.config.class_configs || [];
        setClasses(configs.map((c: any) => ({
          class_name: c.class_name || "",
          source_image_path: c.source_image_path || "",
          crop_coordinates: c.crop_coordinates || [0, 0, 100, 100],
          imageUrl: "",
          imageLoaded: false,
        })));
        setSystem(data.config.system || DEFAULT_SYSTEM);
        if (configs.length > 0) {
          loadImageForClass(0, configs[0].source_image_path, token);
        }
      }
    } catch (error: any) {
      console.error("Error fetching config:", error);
      setStatus("Error: Failed to load configuration");
    }
  };

  const loadImageForClass = async (index: number, imagePath: string, token: string) => {
    try {
      setClasses(prevClasses => {
        const className = prevClasses[index]?.class_name || `Class ${index + 1}`;
        setStatus(`Loading image for ${className}...`);
        return prevClasses;
      });
      
      let systemId = system;
      let cleanPath = imagePath;
      
      if (imagePath.startsWith("tapis://")) {
        const pathParts = imagePath.replace("tapis://", "").split("/");
        systemId = pathParts[0];
        cleanPath = pathParts.slice(1).join("/");
      } else {
        cleanPath = imagePath.replace(/^\/+/, "");
      }
      
      const imageUrlPath = `/get_img/${pipeid}/${systemId}?imgURL=${encodeURIComponent(cleanPath)}`;
      
      const imageDataUrl = await getImg(imageUrlPath, token);
      
      setClasses(prevClasses => {
        const updatedClasses = [...prevClasses];
        updatedClasses[index] = {
          ...updatedClasses[index],
          imageUrl: imageDataUrl,
          imageLoaded: true,
        };
        const className = updatedClasses[index]?.class_name || `Class ${index + 1}`;
        setStatus(`Image loaded for ${className}`);
        setTimeout(() => setStatus(""), 2000);
        return updatedClasses;
      });
    } catch (error: any) {
      console.error(`Error loading image for class ${index + 1}:`, error);
      setClasses(prevClasses => {
        const className = prevClasses[index]?.class_name || `Class ${index + 1}`;
        setStatus(`Error loading image for ${className}`);
        return prevClasses;
      });
    }
  };

  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    setNaturalWidth(width);
    setNaturalHeight(height);
    
    // Try to restore saved crop, otherwise use center crop
    const currentClass = classes[currentClassIndex];
    const imgWidth = width || 0;
    const imgHeight = height || 0;
    if (currentClass?.crop_coordinates && currentClass.crop_coordinates.length === 4 && imgWidth > 0 && imgHeight > 0) {
      const restoredCrop = restoreCropFromCoordinates(currentClass.crop_coordinates, imgWidth, imgHeight);
      if (restoredCrop) {
        setCrop(restoredCrop);
        setCompletedCrop(restoredCrop as PixelCrop);
      } else {
        setCrop(centerAspectCrop(imgWidth, imgHeight, 0));
      }
    } else if (imgWidth > 0 && imgHeight > 0) {
      setCrop(centerAspectCrop(imgWidth, imgHeight, 0));
    }
  };

  const onCropComplete = (crop: PixelCrop) => {
    setCompletedCrop(crop);
    if (imgRef.current) {
      const width = imgRef.current.naturalWidth || 0;
      const height = imgRef.current.naturalHeight || 0;
      setNaturalWidth(width);
      setNaturalHeight(height);
      
      // Auto-save crop when selection is completed
      const currentClass = classes[currentClassIndex];
      if (currentClass && width > 0 && height > 0) {
        const updatedClasses = [...classes];
        updatedClasses[currentClassIndex] = {
          ...updatedClasses[currentClassIndex],
          crop_coordinates: [
            crop.x,
            crop.y,
            crop.x + crop.width,
            crop.y + crop.height,
          ],
        };
        setClasses(updatedClasses);
        const className = currentClass.class_name || `Class ${currentClassIndex + 1}`;
        setStatus(`Crop saved for ${className}`);
      }
    }
  };

  const saveCropForCurrentClass = () => {
    if (!completedCrop || !imgRef.current) {
      setStatus("Please select a crop area first");
      return;
    }

    const currentClass = classes[currentClassIndex];
    if (!currentClass) {
      setStatus("Error: No class selected");
      return;
    }

    const updatedClasses = [...classes];
    updatedClasses[currentClassIndex] = {
      ...updatedClasses[currentClassIndex],
      crop_coordinates: [
        completedCrop.x,
        completedCrop.y,
        completedCrop.x + completedCrop.width,
        completedCrop.y + completedCrop.height,
      ],
    };
    setClasses(updatedClasses);
    const className = currentClass.class_name || `Class ${currentClassIndex + 1}`;
    setStatus(`Crop saved for ${className}`);
  };

  const handleNextClass = async () => {
    if (currentClassIndex < classes.length - 1) {
      // Auto-save current crop if it exists
      if (completedCrop && imgRef.current) {
        const currentClass = classes[currentClassIndex];
        if (currentClass) {
          const updatedClasses = [...classes];
          updatedClasses[currentClassIndex] = {
            ...updatedClasses[currentClassIndex],
            crop_coordinates: [
              completedCrop.x,
              completedCrop.y,
              completedCrop.x + completedCrop.width,
              completedCrop.y + completedCrop.height,
            ],
          };
          setClasses(updatedClasses);
        }
      }
      
      const nextIndex = currentClassIndex + 1;
      setStatus("");
      
      const token = cookie["tapis-token"]?.["access_token"];
      if (token) {
        setClasses(prevClasses => {
          const nextClass = prevClasses[nextIndex];
          if (nextClass?.source_image_path && (!nextClass.imageLoaded || !nextClass.imageUrl)) {
            loadImageForClass(nextIndex, nextClass.source_image_path, token);
          }
          return prevClasses;
        });
      }
      
      // Reset crop state - it will be restored when image loads
      setCrop(undefined);
      setCompletedCrop(undefined);
      setCurrentClassIndex(nextIndex);
    }
  };

  const handlePreviousClass = async () => {
    if (currentClassIndex > 0) {
      // Auto-save current crop if it exists
      if (completedCrop && imgRef.current) {
        const currentClass = classes[currentClassIndex];
        if (currentClass) {
          const updatedClasses = [...classes];
          updatedClasses[currentClassIndex] = {
            ...updatedClasses[currentClassIndex],
            crop_coordinates: [
              completedCrop.x,
              completedCrop.y,
              completedCrop.x + completedCrop.width,
              completedCrop.y + completedCrop.height,
            ],
          };
          setClasses(updatedClasses);
        }
      }
      
      const prevIndex = currentClassIndex - 1;
      setStatus("");
      
      const token = cookie["tapis-token"]?.["access_token"];
      if (token) {
        setClasses(prevClasses => {
          const prevClass = prevClasses[prevIndex];
          if (prevClass?.source_image_path && (!prevClass.imageLoaded || !prevClass.imageUrl)) {
            loadImageForClass(prevIndex, prevClass.source_image_path, token);
          }
          return prevClasses;
        });
      }
      
      // Reset crop state - it will be restored when image loads
      setCrop(undefined);
      setCompletedCrop(undefined);
      setCurrentClassIndex(prevIndex);
    }
  };

  const handleSubmit = async () => {
    const classesWithCrops = classes.filter(c => 
      c.crop_coordinates && 
      c.crop_coordinates.length === 4 &&
      c.crop_coordinates[2] > c.crop_coordinates[0] &&
      c.crop_coordinates[3] > c.crop_coordinates[1]
    );

    if (classesWithCrops.length !== classes.length) {
      setStatus("Please crop all classes before submitting");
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

      const configData = await fetchAndReturnData(`/api/pipeline/${pipeid}/classifier/configure`, token);
      const existingConfig = configData.config || {};
      const inputJsonPath = String(existingConfig.input_json_path || "").trim();
      const inputImagesDir = String(existingConfig.input_images_dir || "").trim();
      const savedModelName = String(existingConfig.model_name ?? "").trim();

      if (!inputJsonPath) {
        setStatus("Missing input JSON path. Please go back to classifier setup and fill it.");
        setLoading(false);
        return;
      }
      if (!inputImagesDir) {
        setStatus("Missing input images directory. Please go back to classifier setup and fill it.");
        setLoading(false);
        return;
      }
      if (!savedModelName) {
        setStatus("Missing classifier model name. Please reselect the model in setup.");
        setLoading(false);
        return;
      }

      const configResponse = await SubmitData(`/api/pipeline/${pipeid}/classifier/configure`, {
        class_configs: classesWithCrops.map(c => ({
          class_name: c.class_name,
          source_image_path: c.source_image_path,
          crop_coordinates: c.crop_coordinates,
        })),
        input_json_path: inputJsonPath,
        input_images_dir: inputImagesDir,
        system: system,
        model_name: savedModelName,
      }, token);

      if (configResponse.status !== 200) {
        throw new Error("Configuration failed");
      }

      const submitResponse = await SubmitData(`/api/pipeline/${pipeid}/classifier/submit`, {}, token);
      const data = submitResponse.data;
      
      if (data.status === "success") {
        setStatus("Classification job submitted successfully!");
        setTimeout(() => {
          navigate(`/pipeline/${pipeid}/classifier/progress`);
        }, 2000);
      } else {
        setStatus(`Error: ${data.message}`);
      }
    } catch (error: any) {
      setStatus(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const currentClass = classes[currentClassIndex];
  const progress = classes.length > 0 ? ((currentClassIndex + 1) / classes.length) * 100 : 0;
  const allClassesCropped = classes.every((c: { crop_coordinates?: number[] }) => 
    c.crop_coordinates && 
    c.crop_coordinates.length === 4 &&
    c.crop_coordinates[2] > c.crop_coordinates[0] &&
    c.crop_coordinates[3] > c.crop_coordinates[1]
  );

  return (
    <Container size="lg" py="xl">
      <Stack>
        <Title order={2}>Crop Reference Patches</Title>
        
        <Alert icon={<IconInfoCircle size={16} />} color="blue">
          Step 2 of 2: For each class, select a reference patch by cropping the source image. 
          This patch will be used to classify objects in your target images.
        </Alert>

        {classes.length > 0 && (
          <>
            <Progress value={progress} size="lg" radius="xl" />
            <Text size="sm" c="dimmed" ta="center">
              Class {currentClassIndex + 1} of {classes.length}: {currentClass?.class_name || 'Unnamed'}
            </Text>
            
            <Card shadow="sm" padding="lg" radius="md" withBorder>
              <Stack>
                <Group justify="space-between">
                  <Group>
                    <Badge size="lg" variant="light">
                      Class {currentClassIndex + 1}
                    </Badge>
                    {currentClass?.class_name && (
                      <Text fw={600} size="lg">
                        {currentClass.class_name}
                      </Text>
                    )}
                  </Group>
                  {currentClass?.crop_coordinates && 
                   currentClass.crop_coordinates[2] > currentClass.crop_coordinates[0] && (
                    <Badge color="green">Crop Saved</Badge>
                  )}
                </Group>

                <Text size="sm" c="dimmed">
                  Source Image: {currentClass?.source_image_path}
                </Text>

                {currentClass?.imageUrl && currentClass.imageLoaded ? (
                  <Box style={{ position: "relative", width: "100%", maxHeight: "600px", overflow: "auto" }}>
                    <ReactCrop
                      crop={crop}
                      onChange={(c: Crop | undefined) => setCrop(c)}
                      onComplete={onCropComplete}
                      aspect={undefined}
                    >
                      <img
                        ref={imgRef}
                        key={`img-${currentClassIndex}-${currentClass.class_name}`}
                        alt={`Reference for ${currentClass.class_name || `Class ${currentClassIndex + 1}`}`}
                        src={currentClass.imageUrl}
                        onLoad={onImageLoad}
                        style={{ maxWidth: "100%", height: "auto", display: "block" }}
                      />
                    </ReactCrop>
                  </Box>
                ) : currentClass?.source_image_path ? (
                  <Alert color="yellow">
                    Loading image for {currentClass.class_name || `Class ${currentClassIndex + 1}`}...
                  </Alert>
                ) : (
                  <Alert color="red">No source image path configured for this class</Alert>
                )}

                {completedCrop && (
                  <Alert icon={<IconInfoCircle size={16} />} color="blue">
                    Selected area: X={completedCrop.x.toFixed(0)}, Y={completedCrop.y.toFixed(0)}, 
                    Width={completedCrop.width.toFixed(0)}, Height={completedCrop.height.toFixed(0)}
                  </Alert>
                )}

                {status && (
                  <Alert
                    icon={status.includes("Error") ? <IconInfoCircle size={16} /> : <IconCheck size={16} />}
                    color={status.includes("Error") ? "red" : "green"}
                  >
                    {status}
                  </Alert>
                )}

                <Group justify="space-between">
                  <Button
                    variant="outline"
                    leftSection={<IconArrowLeft size={16} />}
                    onClick={handlePreviousClass}
                    disabled={currentClassIndex === 0}
                  >
                    Previous
                  </Button>

                  <Group>
                    <Button
                      variant="outline"
                      onClick={saveCropForCurrentClass}
                      disabled={!completedCrop}
                    >
                      Save Crop
                    </Button>
                    
                    {currentClassIndex < classes.length - 1 ? (
                      <Button
                        rightSection={<IconArrowRight size={16} />}
                        onClick={handleNextClass}
                      >
                        Next Class
                      </Button>
                    ) : (
                      <Button
                        onClick={handleSubmit}
                        loading={loading}
                        disabled={!allClassesCropped}
                        rightSection={<IconCheck size={16} />}
                      >
                        Submit Classification Job
                      </Button>
                    )}
                  </Group>
                </Group>
              </Stack>
            </Card>
          </>
        )}

        <Button
          variant="outline"
          onClick={() => navigate(`/pipeline/${pipeid}/classifier/setup`)}
        >
          Back to Setup
        </Button>
      </Stack>
    </Container>
  );
}

