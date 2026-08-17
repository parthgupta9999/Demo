import { Button, Card, Group, Stack, Text, SimpleGrid } from "@mantine/core";
import { Link, useLoaderData } from "@remix-run/react";
import { useLocation, useNavigate } from "@remix-run/react";
import { useState } from "react";
import { HeroSubTitle } from "~/components/HeroTitle/HeroTitle";
import { NewClass1 } from "~/components/NewImage/NewClass";
import axios from "axios";
import { SubmitData, fetchAndReturnData, getC } from "~/utils/utils";
import { useCookies } from "react-cookie";

export default function PillsPage() {
  const location = useLocation();
  const { pills } = location.state || { pills: [] };
  const navigate = useNavigate();
  const imgs = useLoaderData().imgs;
  const totalImages = useLoaderData().imgnumber;
  const totalClasses = pills.length;
  const pipeId = useLoaderData().pipeid;
  const [cookie, setCookie] = useCookies(["tapis-token"]);
  const [currentPillIndex, setCurrentPillIndex] = useState(0);
  const [selectedImages, setSelectedImages] = useState({});
  const [labeledImages, setLabeledImages] = useState({});
  const [submittedImages, setSubmittedImages] = useState<number[]>([]);
  const [activePage, setActivePage] = useState(1);
  const [totalLabeledData, setTotalLabeledData] = useState([]);
  const token = cookie["tapis-token"]["access_token"];
  console.log(token);

  const selectedCount =
    selectedImages[currentPillIndex]?.filter(Boolean).length || 0;

  const selectedForOtherClasses = new Set();
  Object.entries(selectedImages).forEach(([classIdx, boolArr]) => {
    if (parseInt(classIdx) !== currentPillIndex) {
      boolArr?.forEach((v, idx) => {
        if (v) selectedForOtherClasses.add(imgs[idx]);
      });
    }
  });

  const availableImages = imgs.filter(
    (img) => !selectedForOtherClasses.has(img),
  );

  const currentSelected =
    selectedImages[currentPillIndex] || new Array(imgs.length).fill(false);
  const filteredSelected = availableImages.map(
    (img) => currentSelected[imgs.indexOf(img)],
  );

  const classProgress = pills.map((label, idx) => ({
    label,
    count: labeledImages[label]?.length || 0,
  }));

  const handleSubmission = () => {
    const expectedPerClass = parseInt(totalImages);
    let hasIncompleteClass = false;

    for (const [key, value] of Object.entries(labeledImages)) {
      if (value.length !== expectedPerClass) {
        hasIncompleteClass = true;
        break;
      }
    }

    if (hasIncompleteClass && expectedPerClass !== 0) {
      alert(`Please select exactly ${expectedPerClass} images for each class.`);
      return;
    }

    SubmitData(
      "/label/" + pipeId,
      labeledImages,
      cookie["tapis-token"]["access_token"],
    ).then((res) => navigate("/pipeline/" + pipeId + "/overview"));
  };

  return (
    <Group align="flex-start">
      <Stack style={{ flex: 1, minWidth: 0 }}>
        <SimpleGrid cols={2}>
          <div style={{ width: "100%" }}>
            <select
              value={currentPillIndex}
              onChange={(e) => {
                const newIndex = parseInt(e.target.value);
                setCurrentPillIndex(newIndex);
                setSelectedImages((prev) => ({
                  ...prev,
                  [newIndex]: prev[newIndex] || new Array(30).fill(false),
                }));
              }}
              style={{
                fontSize: "18px",
                fontWeight: "bold",
                padding: "5px",
                borderRadius: "5px",
                border: "1px solid gray",
              }}
            >
              {pills.map((label, index) => (
                <option key={index} value={index}>
                  {`Labeling Class: ${label}`}
                </option>
              ))}
            </select>

            {/* Display the current class with selected count */}
            <Text mt="xs">
              Please select the images that belong to {pills[currentPillIndex]}
              <span>
                <strong>
                  ({selectedCount}/{totalImages})
                </strong>
              </span>
            </Text>
          </div>

          <div
            style={{
              width: "100%",
              maxHeight: 320,
              overflowY: "auto",
              border: "1px solid #e0e0e0",
              borderRadius: 12,
              background: "linear-gradient(135deg, #f8fafc 80%, #e9ecef 100%)",
              marginLeft: 24,
              padding: 16,
              fontSize: 15,
              boxShadow: "0 2px 8px 0 #f0f1f2",
            }}
          >
            <div
              style={{
                fontWeight: 700,
                marginBottom: 12,
                fontSize: 16,
                letterSpacing: 0.5,
              }}
            >
              Class Progress
            </div>
            {classProgress.map((item, idx) => (
              <div
                key={idx}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "7px 0",
                  borderBottom:
                    idx !== classProgress.length - 1
                      ? "1px solid #f0f0f0"
                      : "none",
                  fontWeight: 500,
                }}
              >
                <span style={{ color: "#333" }}>{item.label}</span>
                <span style={{ color: "#1976d2", fontWeight: 600 }}>
                  {item.count}/{totalImages}
                </span>
              </div>
            ))}
          </div>
        </SimpleGrid>
        <Card shadow="md" radius="md" withBorder>
          <Stack mt="md">
            <Stack gap="1" mt="md">
              <NewClass1
                key={currentPillIndex}
                selectedImages={filteredSelected}
                setSelectedImages={(newSelection) => {
                  const updated = [...currentSelected];
                  for (let i = 0; i < availableImages.length; ++i) {
                    updated[imgs.indexOf(availableImages[i])] = newSelection[i];
                  }
                  setSelectedImages((prev) => ({
                    ...prev,
                    [currentPillIndex]: updated,
                  }));
                  setLabeledImages((prev) => ({
                    ...prev,
                    [pills[currentPillIndex]]: imgs.filter(
                      (_, idx) => updated[idx],
                    ),
                  }));
                }}
                submittedImages={submittedImages}
                activePage={activePage}
                setActivePage={setActivePage}
                images={availableImages}
                pipeid={pipeId}
                token={token}
                label={pills[currentPillIndex]}
                totalLabeledImages={labeledImages}
                setTotalLabeledImages={setLabeledImages}
              />
            </Stack>
          </Stack>
        </Card>
        <Group position="right" mt="md">
          <Button onClick={handleSubmission}>Submit</Button>
        </Group>
      </Stack>
    </Group>
  );
}

export async function loader({ params, request }) {
  let data = await fetchAndReturnData(
    "/getimgs/" + params.pipeid,
    getC(request.headers.get("Cookie")),
  );
  return {
    pipeid: params.pipeid,
    imgs: data["img"],
    imgnumber: data["num"],
  };
}
