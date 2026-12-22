import { productionHost } from './production-host';

export const environment = {
  ...productionHost,
  appName: 'Case Tracking',
  portal: 'employees' as const,
  employeePortalPort: '',
};
