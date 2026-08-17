import DrawSharp from "@mui/icons-material/DrawSharp";
import Refresh from "@mui/icons-material/Refresh";
import ZoomIn from "@mui/icons-material/ZoomIn";
import ZoomOut from "@mui/icons-material/ZoomOut";
import CropSquareIcon from '@mui/icons-material/CropSquare';
import SsidChartIcon from '@mui/icons-material/SsidChart';
import ImageIcon from '@mui/icons-material/Image';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import { Box, Button, ButtonGroup, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, TextField, Tooltip, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useControls } from "react-zoom-pan-pinch";
import { SAM3_MODES } from "./utils";

const Controls = (props: {
   isEditable: boolean;
   isDrawing: boolean;
   handleDrawingStateChange: (isDrawing: boolean) => void;
   isEnableBoxEdit: boolean;
   handleEnableBoxEditChange: (isEnableBoxEdit: boolean) => void;
   isGraphEnabled?: boolean;
   handleDisplayTypeSwitch?: (type: string) => void;
   handleSAM3BoxPrediction?: (mode: string, sam3Prediction: boolean, labelValue?: string, textPrompts?: string[], isSAHIenabled?: boolean, patchSize?: number) => void;
   sam3loading?: boolean;
   onResetAllControls?: () => void;
}) => {
   const { zoomIn, zoomOut, resetTransform } = useControls();
   const [isDrawing, setIsDrawing] = useState(props.isDrawing);
   const [isEnableBoxEdit, setIsEnableBoxEdit] = useState(props.isEnableBoxEdit);
   const [inGraphMode, setInGraphMode] = useState(false);
   const [isSAM3, setIsSAM3] = useState(false);
   // const [inImageMode, setInImageMode] = useState(true);
   const [openDialog, setOpenDialog] = useState(false);
   const [labelValue, setLabelValue] = useState("");
   const [mode, setMode] = useState<SAM3_MODES>(SAM3_MODES.SINGLE_CLICK);
   const [textPrompts, setTextPrompts] = useState<string[]>([]);
   const [patchSize, setPatchSize] = useState<number>(640);
   const [isSAHIenabled, setIsSAHIenabled] = useState(false);

   useEffect(() => {
      props.handleDrawingStateChange(isDrawing);
   }, [isDrawing]);

   useEffect(() => {
      props.handleEnableBoxEditChange(isEnableBoxEdit);
   }, [isEnableBoxEdit]);

   useEffect(() => {
      if (props.onResetAllControls) {
         props.onResetAllControls();
      }
   }, [props.onResetAllControls]);

   const resetAllControls = () => {
      setIsDrawing(false);
      setIsEnableBoxEdit(false);
      setInGraphMode(false);
      setIsSAM3(false);
      setOpenDialog(false);
      setLabelValue("");
      setTextPrompts([]);
      setPatchSize(640);
      props.handleDrawingStateChange(false);
      props.handleEnableBoxEditChange(false);
      props.handleSAM3BoxPrediction?.("", false);
   };

   // Listen for reset signal from parent
   useEffect(() => {
      const handleResetSignal = () => resetAllControls();
      window.addEventListener("canvas-escape-pressed", handleResetSignal);
      return () => window.removeEventListener("canvas-escape-pressed", handleResetSignal);
   }, []);

   return (
      <>
         <div
            style={{
               position: "sticky",
               top: 0,
               left: 0,
               zIndex: 10,
               background: "rgba(255,255,255,0.92)",
               backdropFilter: "blur(4px)",
               borderRadius: "0 0 8px 0",
               boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
               display: "flex",
               alignItems: "center",
               justifyContent: "space-between",
               paddingRight: "16px",
            }}
         >
         <div
            className="tools"
            style={{
               display: "flex",
               alignItems: "center",
               justifyContent: "left",
            }}
         >
            <ButtonGroup variant="text">
               <Tooltip title="Zoom-in">
                  <IconButton
                     onClick={() => zoomIn()}
                     disabled={props.isDrawing}
                     color="primary"
                  >
                     <ZoomIn></ZoomIn>
                  </IconButton>
               </Tooltip>
               <Tooltip title="Zoom-out">
                  <IconButton
                     onClick={() => zoomOut()}
                     disabled={props.isDrawing}
                     color="primary"
                  >
                     <ZoomOut></ZoomOut>
                  </IconButton>
               </Tooltip>
               <Tooltip title="refresh">
                  <IconButton onClick={() => resetTransform()} color="primary">
                     <Refresh></Refresh>
                  </IconButton>
               </Tooltip>
            </ButtonGroup>
            <Divider orientation="vertical" flexItem />
            <Tooltip
               title="Draw"
               onClick={() => {
                  setIsDrawing(!isDrawing);
                  setIsEnableBoxEdit(false);
                  setIsSAM3(false);
                  props.handleSAM3BoxPrediction && props.handleSAM3BoxPrediction("", false);
               }}
            >
               <IconButton
                  disabled={!props.isEditable}
               >
                  <DrawSharp
                     sx={{
                        color: !isDrawing ? "black" : "orange",
                     }}
                  ></DrawSharp>
               </IconButton>
            </Tooltip>
            <Divider orientation="vertical" flexItem />
            <Tooltip
               title="Edit Box"
               onClick={() => {
                  setIsEnableBoxEdit(prev => !prev);
                  setIsDrawing(false);
                  setIsSAM3(false);
                  props.handleSAM3BoxPrediction && props.handleSAM3BoxPrediction("", false);
               }}
            >
               <IconButton
                  disabled={!props.isEditable}
               >
                  <CropSquareIcon
                     sx={{
                        color: !isEnableBoxEdit ? "black" : "orange",
                     }}
                  ></CropSquareIcon>
               </IconButton>
            </Tooltip>
            <Divider orientation="vertical" flexItem />
            <Tooltip
               title="Graph Mode"
               onClick={() => {
                  resetTransform();
                  setInGraphMode(true);
                  setIsDrawing(false);
                  setIsEnableBoxEdit(false);
                  props.handleDisplayTypeSwitch && props.handleDisplayTypeSwitch('GRAPH');
               }}
            >
               <IconButton
                  disabled={!props.isGraphEnabled}
               >
                  <SsidChartIcon
                     sx={{
                        color: props.isGraphEnabled ? !inGraphMode ? "black" : "orange" : "lightgrey",
                     }}
                  ></SsidChartIcon>
               </IconButton>
            </Tooltip>
            <Tooltip
               title="Image Mode"
               onClick={() => {
                  setInGraphMode(false);
                  props.handleDisplayTypeSwitch && props.handleDisplayTypeSwitch('IMAGE');
               }}
            >
               <IconButton
               >
                  <ImageIcon
                     sx={{
                        color: inGraphMode ? "black" : "orange",
                     }}
                  ></ImageIcon>
               </IconButton>
            </Tooltip>
            <Divider orientation="vertical" flexItem />
            <Tooltip
               title="SAM3 Segmentation Assisted Annotation"
            >
               <>
                  <IconButton
                     disabled={!props.isEditable}
                     onClick={() => {
                        setOpenDialog(true);
                     }}
                  >
                     <AutoFixHighIcon
                        sx={{
                           color: !isSAM3 ? "black" : "orange",
                        }}
                     ></AutoFixHighIcon>
                  </IconButton>
               </>
            </Tooltip>
         </div>
         {props.sam3loading && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
               <CircularProgress size={20} />
               <Typography variant="body2" color="text.secondary" fontWeight={500}>
                  Prediction in progress...
               </Typography>
            </Box>
         )}
         </div>
         <Dialog
            open={openDialog}
            onClose={() => {
               setOpenDialog(false);
            }}
            maxWidth="xs"
            fullWidth
         >
            <DialogTitle sx={{ fontFamily: "system-ui" }}>Segmentation Assisted Annotation (SAM3)</DialogTitle>
            <DialogContent>
               <TextField
                  select
                  fullWidth
                  label="Mode"
                  value={mode}
                  onChange={(e) => {
                     console.log(e.target.value);
                     setMode(e.target.value == "SINGLE_CLICK" ? SAM3_MODES.SINGLE_CLICK : SAM3_MODES.TEXT_PROMPTS)}
                  }
                  variant="filled"
                  SelectProps={{
                     native: true,
                  }}
                  sx={{ mb: 2 }}
               >
               
                  <option value={SAM3_MODES.SINGLE_CLICK}>Single Click</option>
                  <option value={SAM3_MODES.TEXT_PROMPTS}>Text Prompt</option>
               </TextField>
                  {mode === SAM3_MODES.SINGLE_CLICK ?
                    <TextField
                      variant="filled"
                      autoFocus
                      fullWidth
                      label="Label"
                      value={labelValue}
                      onChange={(e) => setLabelValue(e.target.value)}
                      placeholder={"e.g., person, cat"}
                    /> : (
                      <TextField
                        variant="filled"
                        autoFocus
                        fullWidth
                        value={textPrompts}
                        label="Text Prompt/s"
                        onChange={(e) => setTextPrompts(e.target.value.split(","))}
                        placeholder="Enter prompts separated by commas"
                      />
                    )}
                  <Box sx={{ mt: 2, mb: 2 }}>
                     <Typography variant="body2" sx={{ mb: 1 }}>Enable SAHI</Typography>
                     <Button
                        variant={isSAHIenabled ? "contained" : "outlined"}
                        onClick={() => setIsSAHIenabled(!isSAHIenabled)}
                        fullWidth
                     >
                        {isSAHIenabled ? "SAHI Enabled" : "SAHI Disabled"}
                     </Button>
                  </Box>
                  {isSAHIenabled && (
                     <TextField
                        variant="filled"
                        fullWidth
                        label="Crop Size (patch_size)"
                        type="number"
                        value={patchSize}
                        onChange={(e) => setPatchSize(Math.max(0, Number(e.target.value)))}
                        placeholder="Enter crop size for SAHI (e.g., 640)"
                        sx={{ mt: 2 }}
                     />
                  )}
            </DialogContent>
            <DialogActions>
               <Button
                  onClick={() => {
                     setOpenDialog(false);
                     setIsSAM3(false);
                     props.handleSAM3BoxPrediction && props.handleSAM3BoxPrediction(mode, false, "");
                     setLabelValue("");
                     setTextPrompts([]);
                  }}
               >
                  Exit
               </Button>
               <Button variant="contained" onClick={() => {
                  setIsSAM3(true);
                  setIsDrawing(false);
                  setIsEnableBoxEdit(false);
                  props.handleSAM3BoxPrediction && props.handleSAM3BoxPrediction(mode, true, labelValue, textPrompts, isSAHIenabled,patchSize);
                  setOpenDialog(false);
               }}>
                  Enter
               </Button>
            </DialogActions>
         </Dialog>
      </>
   );
};

export default Controls;