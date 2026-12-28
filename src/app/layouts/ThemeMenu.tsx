import { Monitor, Moon, Sun } from 'lucide-react';
import {
  IconButton,
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from '../../ui';
import { useTheme, type ThemePreference } from '../providers/ThemeProvider';
import { shellCopy } from './copy';

export interface ThemeMenuProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  onCloseAutoFocus?: (event: Event) => void;
}

export function ThemeMenu({ open, onOpenChange, onCloseAutoFocus }: ThemeMenuProps) {
  const { theme, setTheme } = useTheme();
  const Icon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;

  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger asChild>
        <IconButton aria-label={shellCopy.themeTrigger} aria-haspopup="menu">
          <Icon aria-hidden="true" className="size-5" />
        </IconButton>
      </MenuTrigger>
      <MenuContent align="end" onCloseAutoFocus={onCloseAutoFocus}>
        <MenuRadioGroup
          value={theme}
          onValueChange={(value) => {
            if (value === 'light' || value === 'dark' || value === 'system') {
              setTheme(value satisfies ThemePreference);
            }
          }}
        >
          <MenuRadioItem value="light">{shellCopy.themeLight}</MenuRadioItem>
          <MenuRadioItem value="dark">{shellCopy.themeDark}</MenuRadioItem>
          <MenuRadioItem value="system">{shellCopy.themeSystem}</MenuRadioItem>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
