import type { ReactNode } from 'react';
import { IconActionButton } from './IconActionButton';
import { AppIcon } from './AppIcon';
import { useHeaderSocial } from './HeaderSocial';

export interface StickyWorkspaceHeaderMenuToggle {
  onClick: () => void;
  label?: string;
}

export interface StickyWorkspaceHeaderProps {
  /** Page/section title rendered in the header. */
  title: string;
  /** The title is a name the learner wrote (a folder): shown as written, in every app language. */
  titleAsWritten?: boolean;
  /** Optional short uppercase line under the title (e.g. the study streak on Learn). */
  subtitle?: ReactNode;
  /** Optional icon shown next to the title (e.g. folder icon). */
  leftSlot?: ReactNode;
  /** Optional content rendered on the right side of the header row (e.g. profile avatar). */
  rightContent?: ReactNode;
  /** The study-together button, in the top-right corner: the app's by default; a node replaces it, `false` leaves it out. */
  social?: ReactNode | false;
  /**
   * When provided, renders a quiet hamburger button overlaid on the left at all
   * breakpoints. Same slot as `onBack`; it centers with the title row so nav
   * stays reachable from the workspace header on desktop too.
   */
  menuToggle?: StickyWorkspaceHeaderMenuToggle;
  /** When provided, renders a quiet back button overlaid on the left. */
  onBack?: () => void;
  backLabel?: string;
  className?: string;
}

/**
 * Canonical top-level workspace sticky header.
 * Single source of truth for gradient fade, blur, height, paddings and title
 * typography across Books / Library / Dictionary (AGENTS.md rule 32).
 * All colors are ui-* / brand-* tokens — never hardcode.
 */
export function StickyWorkspaceHeader({
  title,
  titleAsWritten = false,
  subtitle,
  leftSlot,
  rightContent,
  social,
  menuToggle,
  onBack,
  backLabel = 'Back',
  className = '',
}: StickyWorkspaceHeaderProps) {
  const socialButton = useHeaderSocial(social, true);

  return (
    <div
      className={`sticky top-0 z-40 flex w-full origin-top flex-col items-center bg-gradient-to-b from-ui-canvas from-85% to-transparent pb-1 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] md:pb-2 md:pt-2 ${className}`}
    >
      {/* The title sits in the middle while there is room, and gives way to wider buttons (a shared folder's faces) instead of running under them. */}
      <div className="relative z-20 grid h-14 w-full grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-x-2 px-4 text-center md:px-6">
        <div className="-ml-1 flex items-center md:-ml-3">
          {menuToggle && (
            <IconActionButton
              onClick={menuToggle.onClick}
              variant="quiet"
              size="lg"
              label={menuToggle.label ?? 'Menu'}
              icon={<AppIcon name="menu" size={22} />}
            />
          )}
          {onBack && (
            <IconActionButton
              onClick={onBack}
              variant="quiet"
              size="lg"
              label={backLabel}
              icon={<AppIcon name="back" size={22} />}
            />
          )}
        </div>

        <div className="min-w-0">
          <div className="flex min-w-0 items-center justify-center gap-2">
            {leftSlot && <div className="shrink-0 text-ui-ink [&>svg]:h-6 [&>svg]:w-6">{leftSlot}</div>}
            <h1 translate={titleAsWritten ? 'no' : undefined} className="truncate text-xl font-extrabold tracking-tight text-ui-ink sm:text-2xl md:text-[26px]">
              {title}
            </h1>
          </div>
          {subtitle && (
            <p className="mt-0.5 text-[11px] font-black uppercase tracking-widest text-ui-muted md:text-[12px]">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-1">
          {rightContent}
          {socialButton}
        </div>
      </div>
    </div>
  );
}