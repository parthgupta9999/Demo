import { Select, TextInput } from "@mantine/core";
import classes from "./ContainedInput.module.css";

export function ContainedModel() {
  return (
    <>
      <Select
        mt="md"
        comboboxProps={{ withinPortal: true }}
        data={["ViT_tiny_patch2_32", "ViT", "ResNet"]}
        classNames={classes}
      />
    </>
  );
}
