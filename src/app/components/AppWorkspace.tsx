import React from 'react';
import { LayoutShell } from './LayoutShell';
import { AppRoutes } from './AppRoutes';
import { AppActivityModals } from './AppActivityModals';
import { AppFeedbackToast } from './AppFeedbackToast';

interface AppWorkspaceProps {
  shell: Omit<React.ComponentProps<typeof LayoutShell>, 'children' | 'activityModals'>;
  activityModals: React.ComponentProps<typeof AppActivityModals>;
  routes: React.ComponentProps<typeof AppRoutes>;
}

/** The workspace shell: side nav, routed tab screens, the practice modal, and short messages over all of them. */
export function AppWorkspace({ shell, activityModals, routes }: AppWorkspaceProps) {
  return (
    <>
      <LayoutShell {...shell} activityModals={<AppActivityModals {...activityModals} />}>
        <AppRoutes {...routes} />
      </LayoutShell>
      <AppFeedbackToast />
    </>
  );
}
