import { useState } from "react";
import { SegmentedControl, Text } from "@mantine/core";
import {
  IconShoppingCart,
  IconLicense,
  IconMessage2,
  IconBellRinging,
  IconMessages,
  IconFingerprint,
  IconKey,
  IconSettings,
  Icon2fa,
  IconUsers,
  IconFileAnalytics,
  IconDatabaseImport,
  IconReceipt2,
  IconReceiptRefund,
  IconLogout,
  IconSwitchHorizontal,
} from "@tabler/icons-react";
import { NavLink } from "@remix-run/react";
import classes from "./NavbarSegmented.module.css";
import classNames from "classnames";

const tabs = {
  training: [
    { link: "1", label: "Notifications", icon: IconBellRinging },
    { link: "1", label: "Billing", icon: IconReceipt2 },
    { link: "1", label: "Security", icon: IconFingerprint },
    { link: "1", label: "SSH Keys", icon: IconKey },
    { link: "1", label: "Databases", icon: IconDatabaseImport },
    { link: "1", label: "Authentication", icon: Icon2fa },
    { link: "1", label: "Other Settings", icon: IconSettings },
  ],
  inference: [
    { link: "submit", label: "Submit", icon: IconShoppingCart },
    { link: "result", label: "Result", icon: IconLicense },
    { link: "1", label: "Reviews", icon: IconMessage2 },
    { link: "1", label: "Messages", icon: IconMessages },
    { link: "1", label: "Customers", icon: IconUsers },
    { link: "1", label: "Refunds", icon: IconReceiptRefund },
    { link: "1", label: "Files", icon: IconFileAnalytics },
  ],
};

export function NavbarSegmented() {
  const [section, setSection] = useState<"training" | "inference">("inference");
  // const [active, setActive] = useState('Billing');

  const links = tabs[section].map((item) => (
    // <a
    //   className={classes.link}
    //   data-active={item.label === active || undefined}
    //   href={item.link}
    //   key={item.label}
    //   onClick={(event) => {
    //     event.preventDefault();
    //     setActive(item.label);
    //   }}
    // >
    <NavLink
      to={item.link}
      key={item.label}
      className={({ isActive }) =>
        classNames(classes.link, { [classes.active]: isActive })
      }
    >
      <item.icon className={classes.linkIcon} stroke={1.5} />
      <span>{item.label}</span>
    </NavLink>
  ));

  return (
    <nav className={classes.navbar}>
      <div>
        <Text fw={500} size="sm" className={classes.title} c="dimmed" mb="xs">
          bgluesticker@mantine.dev
        </Text>

        <SegmentedControl
          value={section}
          onChange={(value: any) => setSection(value)}
          transitionTimingFunction="ease"
          fullWidth
          data={[
            { label: "Training", value: "training" },
            { label: "Inference", value: "inference" },
          ]}
        />
      </div>

      <div className={classes.navbarMain}>{links}</div>

      <div className={classes.footer}>
        <a
          href="#"
          className={classes.link}
          onClick={(event) => event.preventDefault()}
        >
          <IconSwitchHorizontal className={classes.linkIcon} stroke={1.5} />
          <span>Change account</span>
        </a>

        <a
          href="#"
          className={classes.link}
          onClick={(event) => event.preventDefault()}
        >
          <IconLogout className={classes.linkIcon} stroke={1.5} />
          <span>Logout</span>
        </a>
      </div>
    </nav>
  );
}
