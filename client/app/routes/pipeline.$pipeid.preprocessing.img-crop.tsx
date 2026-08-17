import { Button, Card, Group, Select, Stack } from "@mantine/core";
import React, { useState, useRef } from "react";
import { HeroTitle } from "~/components/HeroTitle/HeroTitle";
import { fetchAndReturnData, getC, getImg, SubmitData } from "~/utils/utils";
import { useLoaderData, useNavigate } from "@remix-run/react";
import { Systems } from "@tapis/tapis-typescript";
import ReactCrop, {
  centerCrop,
  makeAspectCrop,
  Crop,
  PixelCrop, // Import PixelCrop
} from "react-image-crop";
import { Box, Modal } from "@mui/material";
import "node_modules/react-image-crop/dist/ReactCrop.css";
import "../styles/img-crop.css";
import { Formik } from "formik";
import FormikTapisFileWrapper from "~/components/FileExplorer/FormikTapisFileWrapper";
import { SubmitButton } from "~/components/formik-mantine";
import { allowed_systems } from "~/utils/utils";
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

export default function ImgCrop() {
  const [images, setImages] = useState<string[]>([]);
  const navigate = useNavigate();
  const formikRef = useRef();

  interface LoaderData {
    token: string;
    pipeid: string;
  }

  const { token, pipeid } = useLoaderData<LoaderData>();
  const [system, setSystem] = useState("");

  const style = {
    position: "absolute" as "absolute",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "80vh", // Use a responsive unit
    maxHeight: "90vh", // Prevent content from going off screen
    overflowY: "auto", // Allow scrolling if content is too tall
    bgcolor: "background.paper",
    border: "2px solid #000",
    boxShadow: 24,
    p: 4,
  };

  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const imgRef = useRef<HTMLImageElement>(null);
  const [naturalWidth, setNaturalWidth] = useState<Number>(0);
  const [naturalHeight, setNaturalHeight] = useState<Number>(0);

  const handleClose = () => {
    setOpen(false);
    setSelectedImage(null); // Clear selected image
    setCrop(undefined); // Clear current crop

    if (completedCrop) {
      console.log("Modal closed. Last completed crop:", completedCrop);
    }
  };

  const onCropComplete = (crop: PixelCrop) => {
    setCompletedCrop(crop);
    setNaturalHeight(imgRef.current?.naturalHeight || 0);
    setNaturalWidth(imgRef.current?.naturalWidth || 0);
    console.log("Crop Coordinates (PixelCrop):", {
      x: crop.x,
      y: crop.y,
      width: crop.width,
      height: crop.height,
    });
  };

  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    setCrop(centerAspectCrop(width, height, 16 / 9));
  };

  function handleSubmit(values): void {
    console.log("Form values:", values);
    const srcImgDir = values["srcImgDir"];
    const destImgDir = values["destImgDir"];

    if (!srcImgDir || !destImgDir || !completedCrop) {
      alert(
        "Please provide both source and destination image directories, and select a crop area.",
      );
      return;
    }

    if (naturalWidth === 0 || naturalHeight === 0) {
      alert(
        "Could not get original image dimensions (naturalWidth/naturalHeight are 0). Please ensure image is loaded correctly.",
      );
      return;
    }

    const x_percent = (completedCrop.x / naturalWidth) * 100;
    const y_percent = (completedCrop.y / naturalHeight) * 100;
    const width_percent = (completedCrop.width / naturalWidth) * 100;
    const height_percent = (completedCrop.height / naturalHeight) * 100;

    // Derive the four corner points using these percentage values
    const px1 = x_percent;
    const py1 = y_percent;

    // Top-Right (x2, y2)
    const px2 = x_percent + width_percent;
    const py2 = y_percent;

    // Bottom-Right (x3, y3)
    const px3 = x_percent + width_percent;
    const py3 = y_percent + height_percent;

    // Bottom-Left (x4, y4)
    const px4 = x_percent;
    const py4 = y_percent + height_percent;

    const precision = 4;
    const formattedCoordinates =
      `${px1.toFixed(precision)},${py1.toFixed(precision)}:` +
      `${px2.toFixed(precision)},${py2.toFixed(precision)}:` +
      `${px3.toFixed(precision)},${py3.toFixed(precision)}:` +
      `${px4.toFixed(precision)},${py4.toFixed(precision)}`;

    SubmitData(
      `/img-crop/${pipeid}`,
      {
        input_path: srcImgDir,
        output_path: destImgDir,
        points: formattedCoordinates,
        system: system,
      },
      token,
    );
    navigate(`/pipeline/${pipeid}/overview`);

    console.log({
      srcImgDir,
      destImgDir,
      capturedCropCoordinates: formattedCoordinates,
      originalImageNaturalDimensions: { naturalWidth, naturalHeight },
    });
  }

  const fetchImages = async () => {
    console.log("Fetching images...");
    if (!formikRef.current) {
      console.error("Formik ref is not set");
      return;
    }
    const srcImgDir = formikRef.current.values.srcImgDir;
    try {
      if (!srcImgDir) {
        alert("Please select a source image directory.");
        return;
      }
      const ecodedPath = encodeURIComponent(srcImgDir);
      await fetchAndReturnData(
        `/get-imgs-in-dir/${pipeid}/${system}?dir=${ecodedPath}&n=3`,
        token,
      )
        .then(async (res) => {
          if (!res) {
            alert("Failed to fetch images. Please check the source directory.");
            return;
          }

          if (!res["imgs"] || res["imgs"].length === 0) {
            alert("Failed to fetch images. Please check the source directory.");
            return;
          }
          let imgs: string[] = [];
          for (const img of res["imgs"]) {
            const imgURL = `/get_img/${pipeid}/${system}?imgURL=${encodeURIComponent(
              img.replace("tapis://", ""),
            )}`;
            try {
              const res = await getImg(imgURL, token);
              imgs.push(res);
            } catch (error) {
              console.error("Error fetching image:", error);
              return "";
            }
          }
          setImages(imgs);
          setSelectedImage(null);
          setCrop(undefined);
          setCompletedCrop(undefined);
          setOpen(false);
        })
        .catch((error) => {
          console.error("Error fetching images:", error);
        });
    } catch (error) {
      console.error("Error fetching images:", error);
    }
  };

  const handleImageClick = (imageSrc: string) => {
    setSelectedImage(imageSrc);
    setCrop(undefined);
    setCompletedCrop(undefined);
    setOpen(true);
  };

  return (
    <Stack>
      <HeroTitle title={"Data Preprocessing : Crop - Images"}></HeroTitle>
      <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
        <Formik
          innerRef={formikRef}
          initialValues={{
            srcImgDir: "",
            system: "",
            destImgDir: ""
          }}
          onSubmit={(values) => handleSubmit(values)}
        >
          <form>
            <Select
              mt="md"
              comboboxProps={{ withinPortal: true }}
              data={allowed_systems}
              label="Training System"
              placeholder="Pick one Training System"
              defaultValue=""
              value={system}
              name="system"
              onChange={(value, option) => setSystem(value)}
            />

            <FormikTapisFileWrapper
              name="srcImgDir"
              label="Source Image Directory"
              required={false}
              description="Enter full path to source image directory"
              placeholder="path/to/source-directory"
              systemId={system}
              disabled={!system}
              files={false}
              dirs={true}
            />
            <Button
              onClick={() => fetchImages()}
              className="load-button"
              style={{
                width: "28%",
                margin: "auto",
              }}
            >
              Load Images
            </Button>

            <FormikTapisFileWrapper
              label="Destination Image Directory"
              required={false}
              name="destImgDir"
              description="Enter full path to destination image directory"
              placeholder="path/to/destination-directory"
              systemId={system}
              disabled={!system}
              files={false}
              dirs={true}
            />

            <Group justify="flex-end" mt="md">
              <SubmitButton>Submit</SubmitButton>
            </Group>
          </form>
        </Formik>
      </Card>
      <Card shadow="md" padding="md" radius="md" mt="lg" withBorder>
        <div className="image-cards">
          {images.length > 0 && (
            <Stack mt="md" spacing="xs" className="stack-image">
              {images.map((image: string, index: number) => (
                <div
                  key={index}
                  style={{
                    position: "relative",
                    width: "100px",
                    height: "100px",
                    cursor: "pointer",
                    border: selectedImage === image ? "2px solid blue" : "none",
                  }}
                >
                  <img
                    src={image}
                    alt={`Image ${index + 1}`}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }}
                    onClick={() => handleImageClick(image)}
                  />
                </div>
              ))}
            </Stack>
          )}

          <Modal
            open={open}
            onClose={handleClose}
            aria-labelledby="crop-modal-title"
            aria-describedby="crop-modal-description"
          >
            <Box sx={style}>
              <h2 id="crop-modal-title">Crop Image</h2>
              {selectedImage && (
                <ReactCrop
                  crop={crop}
                  onChange={(c) => setCrop(c)}
                  onComplete={onCropComplete}
                  aspect={undefined}
                >
                  <img
                    ref={imgRef}
                    alt="Crop"
                    src={selectedImage}
                    onLoad={onImageLoad}
                    style={{ maxWidth: "100%", height: "auto" }}
                  />
                </ReactCrop>
              )}
              <Button onClick={handleClose} style={{ marginTop: "1em" }}>
                Close
              </Button>

              {completedCrop && (
                <div style={{ marginTop: "1em" }}>
                  <p>Last Cropped Area (Pixels):</p>
                  <p>
                    X: {completedCrop.x}, Y: {completedCrop.y}, Width:{" "}
                    {completedCrop.width}, Height: {completedCrop.height}
                  </p>
                </div>
              )}
            </Box>
          </Modal>
        </div>
      </Card>
    </Stack>
  );
}

export async function loader({ params, request }) {
  return {
    pipeid: params.pipeid,
    token: getC(request.headers.get("Cookie")),
  };
}
