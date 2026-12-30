import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';

// The game shell owns room links; a wildcard Angular route would discard legacy invitations.
export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners()],
};
