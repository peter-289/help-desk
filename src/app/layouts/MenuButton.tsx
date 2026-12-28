import { Menu as MenuIcon } from 'lucide-react';
import type { Ref } from 'react';
import { IconButton } from '../../ui';
import { shellCopy } from './copy';

export interface MenuButtonProps {
  buttonRef?: Ref<HTMLButtonElement>;
  expanded: boolean;
  controlsId: string;
  onClick(): void;
}

export function MenuButton({ buttonRef, expanded, controlsId, onClick }: MenuButtonProps) {
  return (
    <IconButton
      ref={buttonRef}
      aria-label={shellCopy.menuOpen}
      aria-expanded={expanded}
      aria-controls={controlsId}
      onClick={onClick}
    >
      <MenuIcon aria-hidden="true" className="size-5" />
    </IconButton>
  );
}
