import {
   Box,
   Group,
   Text,
   ScrollArea,
   Paper,
   Stack,
   Alert,
   Badge,
   Tooltip,
   ActionIcon,
   Loader,
   Modal,
   PasswordInput,
   Button,
} from "@mantine/core";
import { IconInfoCircle, IconLock, IconAlertCircle, IconCheck } from "@tabler/icons-react";
import React, { useEffect, useState } from "react";
import { getBaseURL } from "~/utils/utils";
import { PatraCard, PatraModelDetails, PatraDetailsContent } from "~/components/PatraModelCards/PatraModelCards";
import { checkSecretExists, saveHfTokenToVault } from "~/utils/hfTokenManager";
import { useCookies } from "react-cookie";

type SelectionValueKind = "mc_id" | "display_name";

interface ModelSelectorProps {
   selectedModelIds: string[];
   onModelSelect: (modelId: string) => void;
   onModelDeselect: (modelId: string) => void;
   /** When "display_name", selectedModelIds / callbacks use Patra card title (name) instead of mc_id. */
   selectionValue?: SelectionValueKind;
   title?: string;
   maxHeight?: number;
   multiSelect?: boolean;
   filterList: string[];
   onHfTokenRequired?: (modelId: string, modelName: string) => void;
   tapisToken?: string;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
   selectedModelIds,
   onModelSelect,
   onModelDeselect,
   selectionValue = "mc_id",
   title = "Select Model",
   maxHeight = 220,
   multiSelect = false,
   filterList = [],
   onHfTokenRequired,
   tapisToken = "",
}) => {
   const [patraCards, setPatraCards] = useState<PatraCard[]>([]);
   const [patraDetailsMap, setPatraDetailsMap] = useState<Map<string, PatraModelDetails>>(new Map());
   const [patraLoading, setPatraLoading] = useState(false);
   const [hfModalOpen, setHfModalOpen] = useState(false);
   const [hfTokenValue, setHfTokenValue] = useState("");
   const [hfTokenError, setHfTokenError] = useState<string | null>(null);
   const [hfTokenSaving, setHfTokenSaving] = useState(false);
   const [pendingModelId, setPendingModelId] = useState<string | null>(null);
   const [pendingModelName, setPendingModelName] = useState<string | null>(null);
   const [detailsModalId, setDetailsModalId] = useState<string | null>(null);
   const [detailsLoading, setDetailsLoading] = useState<boolean>(false);
   const [cookie] = useCookies(["tapis-token"]);

   const openDetails = (mc_id: string) => {
      setDetailsModalId(mc_id);
      if (patraDetailsMap.has(mc_id)) return;
      setDetailsLoading(true);
      fetch(`${getBaseURL()}/patra/download_mc/${mc_id}?new=true`, {
         headers: {
            "Tapis-Token": cookie["tapis-token"]["access_token"],
         },
      })
         .then((res) => res.json())
         .then((details: PatraModelDetails) => {
            setPatraDetailsMap((prev) => new Map(prev).set(mc_id, details));
         })
         .catch((e) => console.error("Failed to fetch Patra details:", e))
         .finally(() => setDetailsLoading(false));
   };

   const getOurModelById = (id: string): PatraModelDetails | null => {
      if (!Array.isArray(patraCards)) {
         return null;
      }
      const model = patraCards.find((m: PatraCard) => String(m.mc_id) === String(id));
      return (model as PatraModelDetails) ?? null;
   };

   const getOurModelBySelection = (key: string): PatraModelDetails | null => {
      if (!Array.isArray(patraCards)) return null;
      if (selectionValue === "display_name") {
         const model = patraCards.find((m: PatraCard) => String(m.name) === String(key));
         return (model as PatraModelDetails) ?? null;
      }
      return getOurModelById(key);
   };

   const selectionKeyForCard = (card: PatraCard): string =>
      selectionValue === "display_name" ? String(card.name) : String(card.mc_id);

   useEffect(() => {
      setPatraLoading(true);
      fetch(`${getBaseURL()}/patra/list?new=true`, {
         headers: {
            "Tapis-Token": cookie["tapis-token"]["access_token"],
         },
      })
         .then((res) => res.json())
         .then((data) => setPatraCards(data))
         .catch((e) => console.error("Failed to fetch Patra model cards:", e))
         .finally(() => setPatraLoading(false));
   }, []);

   const getFilteredModels = (cards: PatraCard[]): PatraCard[] => {
      if (!cards || !Array.isArray(cards)) return [];
      if (filterList.length === 0) return cards;

      return cards.filter((card) => {
         const selKey = selectionKeyForCard(card);
         if (selectedModelIds.map(String).includes(selKey)) return true;
         const details = getOurModelById(card.mc_id) as PatraCard | PatraModelDetails | null;
         if (!details) return false;
         const nm = typeof details.name === "string" ? details.name.toLowerCase() : "";
         const sd =
            typeof details.short_description === "string"
               ? details.short_description.toLowerCase()
               : "";
         const hay = `${nm} ${sd}`;
         return filterList.some((filter) =>
            hay.includes(String(filter || "").trim().toLowerCase()),
         );
      });
   };

   const handleModelClick = async (card: PatraCard) => {
      const mcId = String(card.mc_id);
      const details = getOurModelById(mcId);

      const details_any = details as PatraCard & PatraModelDetails;

      if (details_any?.is_gated && tapisToken) {
         const secretExists = await checkSecretExists(tapisToken);
         if (!secretExists) {
            setPendingModelId(mcId);
            setPendingModelName(details_any?.name || mcId);
            setHfTokenValue("");
            setHfTokenError(null);
            setHfModalOpen(true);
            if (onHfTokenRequired) {
               onHfTokenRequired(mcId, details_any?.name || mcId);
            }
            return;
         }
      }

      const outwardKey = selectionKeyForCard(card);
      const isAlreadySelected = selectedModelIds.map(String).includes(outwardKey);

      if (isAlreadySelected) {
         onModelDeselect(outwardKey);
      } else {
         if (!multiSelect && selectedModelIds.length > 0) {
            onModelDeselect(String(selectedModelIds[0]));
         }
         onModelSelect(outwardKey);
      }
   };

   const handleClearAll = () => {
      selectedModelIds.forEach((modelId) => onModelDeselect(modelId));
   };

   const saveHfToken = async () => {
      if (!tapisToken) {
         setHfTokenError("Tapis token not available");
         return;
      }

      setHfTokenSaving(true);
      const result = await saveHfTokenToVault(hfTokenValue, tapisToken);
      setHfTokenSaving(false);

      if (!result.success) {
         setHfTokenError(result.error || "Failed to save token");
         return;
      }

      setHfModalOpen(false);
      if (pendingModelId) {
         const card = patraCards.find((c) => String(c.mc_id) === String(pendingModelId));
         if (card) void handleModelClick(card);
         setPendingModelId(null);
         setPendingModelName(null);
      }
   };

   const renderCard = (card: PatraCard) => {
      const isSelected = selectedModelIds.map(String).includes(selectionKeyForCard(card));
      const details = getOurModelById(card.mc_id);
      const details_any = details as PatraCard & PatraModelDetails;

      return (
         <Paper
            key={card.mc_id}
            withBorder
            p="sm"
            radius="md"
            style={{
               borderColor: isSelected
                  ? "var(--mantine-color-blue-6)"
                  : "var(--mantine-color-gray-3)",
               backgroundColor: isSelected ? "var(--mantine-color-blue-0)" : "white",
               cursor: "pointer",
               boxShadow: isSelected
                  ? "0 0 0 1px var(--mantine-color-blue-4), 0 6px 14px rgba(59,130,246,0.16)"
                  : "0 1px 2px rgba(15,23,42,0.05)",
               transition: "all 140ms ease",
            }}
            onClick={() => void handleModelClick(card)}
         >
            <Group justify="space-between" wrap="nowrap">
               <Box style={{ flex: 1, minWidth: 0 }}>
                  <Group gap="xs" mb={2}>
                     <Text size="sm" fw={600}>
                        {card.name}
                     </Text>
                     <Badge size="xs" variant="light">
                        {card.version}
                     </Badge>
                     {details_any?.is_gated && (
                        <Badge
                           size="xs"
                           color="yellow"
                           variant="light"
                           leftSection={<IconLock size={10} />}
                        >
                           Gated
                        </Badge>
                     )}
                     {isSelected && !multiSelect && (
                        <IconCheck size={16} color="var(--mantine-color-green-6)" />
                     )}
                  </Group>
                  <Text size="xs" c="dimmed" lineClamp={2}>
                     {card.short_description}
                  </Text>
               </Box>
               <Tooltip label="View full details">
                  <ActionIcon
                     variant="subtle"
                     size="sm"
                     onClick={(e) => {
                        e.stopPropagation();
                        openDetails(card.mc_id);
                     }}
                  >
                     <IconInfoCircle size={16} />
                  </ActionIcon>
               </Tooltip>
            </Group>
         </Paper>
      );
   };

   const filteredModels = getFilteredModels(patraCards) || [];

   return (
      <Box>
         <Text size="sm" fw={700} mb={8}>
            {title}
         </Text>

         <Box mt="sm">
            {patraLoading ? (
               <Group justify="center" py="md">
                  <Loader size="sm" />
               </Group>
            ) : (
               <ScrollArea h={maxHeight} type="scroll" offsetScrollbars>
                  <Stack gap="xs">
                     {filteredModels.length === 0 ? (
                        <Text size="sm" c="dimmed" ta="center" py="lg">
                           No models available for this selection
                        </Text>
                     ) : (
                        filteredModels.map((card) => renderCard(card))
                     )}
                  </Stack>
               </ScrollArea>
            )}
         </Box>

         {selectedModelIds.length > 0 && (
            <Alert
               icon={<IconInfoCircle size={16} />}
               title={
                  multiSelect ? `Selected Models (${selectedModelIds.length})` : "Selected Model"
               }
               color="blue"
               mt="sm"
            >
               <Stack gap={4}>
                  {selectedModelIds.map(String).map((modelId) => {
                     const model = getOurModelBySelection(modelId);
                     const md = model as PatraCard & PatraModelDetails | null;
                     const modelName =
                        selectionValue === "display_name"
                           ? modelId
                           : md?.ai_model?.name ?? md?.name ?? modelId;
                     return (
                        <Group key={modelId} justify="space-between" gap="xs">
                           <Text size="sm" fw={500}>
                              {modelName}
                           </Text>
                           {multiSelect && (
                              <ActionIcon
                                 size="xs"
                                 variant="light"
                                 color="red"
                                 onClick={() => onModelDeselect(modelId)}
                              >
                                 ×
                              </ActionIcon>
                           )}
                        </Group>
                     );
                  })}
                  {multiSelect && selectedModelIds.length > 1 && (
                     <Button
                        size="xs"
                        variant="light"
                        color="gray"
                        onClick={handleClearAll}
                        fullWidth
                        mt="xs"
                     >
                        Clear All
                     </Button>
                  )}
               </Stack>
            </Alert>
         )}

         <Modal
            opened={hfModalOpen}
            onClose={() => setHfModalOpen(false)}
            title="Hugging Face Token Required"
            centered
         >
            <Stack gap="md">
               <Alert icon={<IconAlertCircle size={16} />} color="yellow">
                  <Text size="sm">
                     The model "<strong>{pendingModelName}</strong>" is gated and requires a
                     Hugging Face API token to access. Please provide your token to continue.
                  </Text>
               </Alert>

               <PasswordInput
                  label="Hugging Face API Token"
                  placeholder="hf_xxxxxxxxxxxxx"
                  value={hfTokenValue}
                  onChange={(e) => {
                     setHfTokenValue(e.currentTarget.value);
                     setHfTokenError(null);
                  }}
                  disabled={hfTokenSaving}
               />

               {hfTokenError && (
                  <Alert icon={<IconAlertCircle size={16} />} color="red">
                     <Text size="sm">{hfTokenError}</Text>
                  </Alert>
               )}

               <Group justify="flex-end">
                  <Button
                     variant="default"
                     onClick={() => setHfModalOpen(false)}
                     disabled={hfTokenSaving}
                  >
                     Cancel
                  </Button>
                  <Button onClick={saveHfToken} loading={hfTokenSaving} disabled={!hfTokenValue.trim()}>
                     Save Token
                  </Button>
               </Group>
            </Stack>
         </Modal>

         <Modal
            opened={detailsModalId !== null}
            onClose={() => setDetailsModalId(null)}
            title="Model Card Details"
            size="lg"
            scrollAreaComponent={ScrollArea.Autosize}
         >
            {detailsLoading &&
            detailsModalId !== null &&
            !patraDetailsMap.has(detailsModalId) ? (
               <Group justify="center" py="xl">
                  <Text>Loading...</Text>
               </Group>
            ) : detailsModalId !== null && patraDetailsMap.has(detailsModalId) ? (
               <PatraDetailsContent
                  details={patraDetailsMap.get(detailsModalId!)!}
                  onUse={() => {
                     if (detailsModalId) {
                        const d = patraDetailsMap.get(detailsModalId);
                        const key =
                           selectionValue === "display_name"
                              ? String(d?.name ?? detailsModalId)
                              : detailsModalId;
                        onModelSelect(key);
                     }
                     setDetailsModalId(null);
                  }}
               />
            ) : null}
         </Modal>
      </Box>
   );
};
