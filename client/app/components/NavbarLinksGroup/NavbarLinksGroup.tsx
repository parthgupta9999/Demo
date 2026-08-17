import { useState } from "react";
import {
  Group,
  Box,
  Collapse,
  ThemeIcon,
  UnstyledButton,
  rem,
} from "@mantine/core";
import {
  IconChevronRight,
  IconCircleCheck,
  IconCircle,
} from "@tabler/icons-react";
import classes from "./NavbarLinksGroup.module.css";
import classNames from "classnames";
import { NavLink } from "@remix-run/react";

const CheckIcon = IconCircleCheck;
const NotCheckIcon = IconCircle;

interface LinksGroupProps {
  icon: React.FC<any>;
  label: string;
  initiallyOpened?: boolean;
  links?: {
    done: boolean;
    label: string;
    link: string;
  }[];
}

export function LinksGroup({
  icon: Icon,
  label,
  initiallyOpened,
  links,
}: LinksGroupProps) {
  const hasLinks = Array.isArray(links);
  const [opened, setOpened] = useState(initiallyOpened || false);
  const items = (hasLinks ? links : []).map((link) => (
    <NavLink
      to={link.link}
      key={link.label}
      className={({ isActive }) =>
        classNames(classes.link, { [classes.active]: isActive })
      }
    >
      <Group
        key={link.label}
        justify="space-between"
        style={{ paddingRight: rem(15) }}
      >
        {link.label}

        {link.done && (
          <ThemeIcon variant="light" size={30} radius={"xl"} color="green">
            <CheckIcon style={{ width: rem(18), height: rem(18) }} />
          </ThemeIcon>
        )}
        {!link.done && (
          <ThemeIcon variant="light" size={30} radius={"xl"} color="red">
            <NotCheckIcon style={{ width: rem(18), height: rem(18) }} />
          </ThemeIcon>
        )}
      </Group>
    </NavLink>
  ));

  return (
    <>
      <UnstyledButton
        onClick={() => setOpened((o) => !o)}
        className={classes.control}
      >
        <Group justify="space-between" gap={0}>
          <Box style={{ display: "flex", alignItems: "center" }}>
            <ThemeIcon variant="light" size={30}>
              <Icon style={{ width: rem(18), height: rem(18) }} />
            </ThemeIcon>
            <Box ml="md">{label}</Box>
          </Box>
          {hasLinks && (
            <IconChevronRight
              className={classes.chevron}
              stroke={1.5}
              style={{
                width: rem(16),
                height: rem(16),
                transform: opened ? "rotate(-90deg)" : "none",
              }}
            />
          )}
        </Group>
      </UnstyledButton>
      {hasLinks ? <Collapse in={opened}>{items}</Collapse> : null}
    </>
  );
}
