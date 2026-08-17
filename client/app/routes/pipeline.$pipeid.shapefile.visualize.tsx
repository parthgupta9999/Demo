import { useEffect, useState } from "react";
import type { LoaderFunction, LinksFunction } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import {
  Container,
  Title,
  Select,
  Text,
  Button,
  Group,
  Notification,
  Loader,
  Alert,
  List,
  Stack,
  Card,
} from "@mantine/core";
import { useCookies } from "react-cookie";
import { fetchAndReturnData, downloadFileWithToken } from "~/utils/utils";

export const links: LinksFunction = () => [
  {
    rel: "stylesheet",
    href: "https://unpkg.com/leaflet@1.9.3/dist/leaflet.css",
  },
];

export const loader: LoaderFunction = async ({ params }) => {
  if (!params.pipeid) throw new Response("Missing pipeid", { status: 400 });
  return json({ pipeid: params.pipeid });
};

export default function HeatmapVisualize() {
  const { pipeid } = useLoaderData<{ pipeid: string }>();
  const [cookie] = useCookies(["tapis-token"]);
  const token = cookie["tapis-token"]["access_token"];

  const [missing, setMissing] = useState<string[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [loadingLabels, setLoadingLabels] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sprayConfig, setSprayConfig] = useState<{
    generatorMode: string;
    sprayMode: string;
    levels: string[];
    thresholds: number[];
  } | null>(null);

  const [selected, setSelected] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    if ((window as any).L) return;
    const s = document.createElement("script");
    s.src = "https://unpkg.com/leaflet@1.9.3/dist/leaflet.js";
    document.body.appendChild(s);
  }, []);

  useEffect(() => {
    fetchAndReturnData(`/api/standalone/${pipeid}/heatmap/missing`, token)
      .then((missingData) => {
        setMissing(missingData);
      })
      .catch((error) => {
        console.log("Missing images fetch error:", error);
      });
  }, [pipeid, token]);

  useEffect(() => {
    setLoadingLabels(true);
    fetchAndReturnData(`/api/standalone/${pipeid}/heatmap/labels`, token)
      .then((arr) => {
        setLabels(arr);
        setSelected(arr[0] || null);
      })
      .catch((e: any) => {
        setError(e.message);
      })
      .finally(() => {
        setLoadingLabels(false);
      });
  }, [pipeid, token]);

  useEffect(() => {
    fetchAndReturnData(`/api/standalone/${pipeid}/heatmap/config`, token)
      .then((config) => {
        setSprayConfig(config);
      })
      .catch((error) => {
        console.log("Spray config fetch error:", error);
        setSprayConfig({ generatorMode: "detection", sprayMode: "binary", levels: [], thresholds: [] });
      });
  }, [pipeid, token]);

  useEffect(() => {
    if (!showMap || !selected) return;
    const L = (window as any).L as typeof import("leaflet");
    if (!L) return setMapError("Leaflet failed to load");
    const container = document.getElementById("map")!;
    container.innerHTML = "";
    const map = L.map("map", { zoomControl: true }).setView([0, 0], 2);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(
      map,
    );

    fetchAndReturnData(
      `/api/standalone/${pipeid}/heatmap/geojson/${encodeURIComponent(selected)}`,
      token,
    )
      .then((geojson) => {
        const layer = L.geoJSON(geojson, {
          style: (f: any) => {
            const sprayDecision = f.properties.spray_deci;
            const residueDecision = f.properties.res_deci || sprayDecision;

            if (sprayConfig?.generatorMode === "residue") {
              const residueLevels = ["No_Data", "Very_Low", "Low", "Medium", "High", "Very_High"];
              if (!residueDecision || residueDecision === "No_Data") {
                return { fillColor: "transparent", weight: 1 };
              }
              const idx = residueLevels.indexOf(residueDecision);
              const n = residueLevels.length - 1;
              const hue = idx <= 0 ? 120 : 120 - (idx * 120) / n;
              return { fillColor: `hsl(${hue}, 80%, 50%)`, fillOpacity: 0.7, weight: 2 };
            }

            if (sprayConfig?.sprayMode === "binary") {
              if (sprayDecision === "Yes" || sprayDecision === "yes") {
                return { fillColor: "red", fillOpacity: 0.7, weight: 2 };
              } else {
                return { fillColor: "transparent", weight: 1 };
              }
            } else {
              if (sprayDecision && sprayDecision !== "No" && sprayDecision !== "no" && sprayConfig) {
                const labelIndex = sprayConfig.levels.indexOf(sprayDecision);
                const totalLabels = sprayConfig.levels.length;

                if (labelIndex === -1) {
                  return { fillColor: "gray", fillOpacity: 0.7, weight: 2 };
                }
                
                if (totalLabels === 1) {
                  return { fillColor: "red", fillOpacity: 0.7, weight: 2 };
                } else {
                  const hue = (120 - (labelIndex * 120 / (totalLabels - 1)));
                  const saturation = 80;
                  const lightness = 50;
                  const color = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
                  return { 
                    fillColor: color, 
                    fillOpacity: 0.7, 
                    weight: 2 
                  };
                }
              } else {
                return { fillColor: "transparent", weight: 1 };
              }
            }
          },
        }).addTo(map);
        map.fitBounds(layer.getBounds(), { padding: [20, 20] });
      })
      .catch((e) => setMapError(e.message));
  }, [showMap, selected, pipeid, token, sprayConfig]);

  const getLegendItems = () => {
    if (!sprayConfig) return null;

    if (sprayConfig.generatorMode === "residue") {
      const residueLevels = ["No_Data", "Very_Low", "Low", "Medium", "High", "Very_High"];
      return (
        <Stack gap="xs">
          <Text size="sm" fw={500}>Legend:</Text>
          {residueLevels.map((level, index) => {
            if (level === "No_Data") {
              return (
                <Group key={level} gap="xs">
                  <div style={{ width: 20, height: 20, backgroundColor: "transparent", border: "1px solid #ccc" }}></div>
                  <Text size="sm">{level}</Text>
                </Group>
              );
            }
            const hue = 120 - (index * 120 / (residueLevels.length - 1));
            const color = `hsl(${hue}, 80%, 50%)`;
            return (
              <Group key={level} gap="xs">
                <div style={{ width: 20, height: 20, backgroundColor: color, opacity: 0.7, border: "1px solid #ccc" }}></div>
                <Text size="sm">{level}</Text>
              </Group>
            );
          })}
        </Stack>
      );
    }

    if (sprayConfig.sprayMode === "binary") {
      return (
        <Stack gap="xs">
          <Text size="sm" fw={500}>Legend:</Text>
          <Group gap="xs">
            <div style={{ width: 20, height: 20, backgroundColor: "red", opacity: 0.7, border: "1px solid #ccc" }}></div>
            <Text size="sm">Yes (Spray needed)</Text>
          </Group>
          <Group gap="xs">
            <div style={{ width: 20, height: 20, backgroundColor: "transparent", border: "1px solid #ccc" }}></div>
            <Text size="sm">No (No spray needed)</Text>
          </Group>
        </Stack>
      );
    } else {
      return (
        <Stack gap="xs">
          <Text size="sm" fw={500}>Legend:</Text>
          {sprayConfig.levels.map((level, index) => {
            const totalLevels = sprayConfig.levels.length;
            const hue = (120 - (index * 120 / (totalLevels - 1)));
            const color = `hsl(${hue}, 80%, 50%)`;
            return (
              <Group key={level} gap="xs">
                <div style={{ width: 20, height: 20, backgroundColor: color, opacity: 0.7, border: "1px solid #ccc" }}></div>
                <Text size="sm">{level} (≥{sprayConfig.thresholds[index]} instances)</Text>
              </Group>
            );
          })}
        </Stack>
      );
    }
  };

  return (
    <Container size="md" py="xl">
      <Title order={2}>Shapefile Visualization</Title>

      {missing.length > 0 && (
        <Alert color="yellow" mb="md">
          <Text fw={500}>
            Following JSON entries don't have corresponding images:
          </Text>
          <List withPadding mt="xs">
            {missing.map((fn) => (
              <List.Item key={fn}>{fn}</List.Item>
            ))}
          </List>
        </Alert>
      )}

      {loadingLabels ? (
        <Loader mt="xl" />
      ) : error ? (
        <Notification color="red" mt="md">
          {error}
        </Notification>
      ) : labels.length === 0 ? (
        <Text mt="md">
          No shapefiles generated yet. Go back and "Generate Shapefiles."
        </Text>
      ) : (
        <>
          <Group justify="space-between" align="flex-start">
            <div style={{ flex: 1 }}>
              <Select
                label="Select Label"
                mt="md"
                data={labels.map((l) => ({ value: l, label: l }))}
                value={selected}
                onChange={(v) => {
                  setSelected(v);
                  setShowMap(false);
                  setMapError(null);
                }}
              />

              <Group mt="md">
                <Button onClick={() => setShowMap(true)} disabled={!selected}>
                  Show Heatmap
                </Button>
              </Group>

              {mapError && (
                <Notification color="red" mt="md">
                  {mapError}
                </Notification>
              )}
            </div>

            {sprayConfig && (
              <Card withBorder p="md" style={{ minWidth: 250 }}>
                {getLegendItems()}
              </Card>
            )}
          </Group>

          {showMap && (
            <div
              id="map"
              style={{
                width: "100%",
                height: 500,
                marginTop: 20,
                border: "1px solid #ddd",
                borderRadius: 4,
              }}
            />
          )}

          {showMap && selected && (
            <Group justify="flex-end" mt="md">
              <Button
                onClick={async () => {
                  try {
                    await downloadFileWithToken(
                      `/api/standalone/${pipeid}/heatmap/download-farm/${encodeURIComponent(selected!)}`,
                      token,
                      `${selected!}_farm_boundary.zip`,
                    );
                  } catch (err: any) {
                    setMapError("Download failed: " + err.message);
                  }
                }}
                disabled={!token}
              >
                Farm Area Shapefile
              </Button>
              <Button
                onClick={async () => {
                  try {
                    await downloadFileWithToken(
                      `/api/standalone/${pipeid}/heatmap/download/${encodeURIComponent(selected!)}`,
                      token,
                      `${selected!}_shapefile.zip`,
                    );
                  } catch (err: any) {
                    setMapError("Download failed: " + err.message);
                  }
                }}
                disabled={!token}
              >
                Spot Spraying Shapefile
              </Button>
              {!token && (
                <Text color="red" ml="md">
                  Token required for download
                </Text>
              )}
            </Group>
          )}
        </>
      )}
    </Container>
  );
}
