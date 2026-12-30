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

  // Left controls (back button / menu toggle) are ~44px wide at left-3, so the
  // title row needs ~64px of horizontal padding at every breakpoint to avoid
  // overlapping them. Clear the padding zone whenever either control is present.
  const hasLeftControl = Boolean(onBack || menuToggle);
  const rowPaddingClass = hasLeftControl ? 'px-16 md:px-16' : 'px-16 md:px-4';

  return (
    <div
      className={`sticky top-0 z-40 flex w-full origin-top flex-col items-center bg-gradient-to-b from-ui-canvas from-85% to-transparent pb-1 pt-[calc(0.5rem+env(safe-area-inset-top,0px))] md:pb-2 md:pt-2 ${className}`}
    >
      <div
        className={`relative z-20 flex h-14 w-full flex-col items-center justify-center text-center ${rowPaddingClass}`}
      >
        {menuToggle && (
          <div className="absolute left-3 top-1/2 z-20 flex -translate-y-1/2 items-center">
            <IconActionButton
              onClick={menuToggle.onClick}
              variant="quiet"
              size="lg"
              label={menuToggle.label ?? 'Menu'}
              icon={<AppIcon name="menu" size={22} />}
            />
          </div>
        )}

        {onBack && (
          <div className="absolute left-3 top-1/2 z-20 flex -translate-y-1/2 items-center">
            <IconActionButton
              onClick={onBack}
              variant="quiet"
              size="lg"
              label={backLabel}
              icon={<AppIcon name="back" size={22} />}
            />
          </div>
        )}

        <div className="flex min-w-0 max-w-full items-center justify-center gap-2">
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

        {(socialButton || rightContent) && (
          <div className="absolute right-4 top-1/2 z-20 flex -translate-y-1/2 items-center justify-end gap-1 md:right-6">
            {rightContent}
            {socialButton}
          </div>
        )}
      </div>
    </div>
  );
}