import { productionHost } from './production-host';

export const environment = {
  ...productionHost,
  appName: 'Case Tracking',
  portal: 'public' as const,
  employeePortalPort: '',
};
