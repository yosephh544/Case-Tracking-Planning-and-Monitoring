export const environment = {
  apiUrl: 'http://localhost:5163/api',
  assetsUrl: 'http://localhost:5163/assets',
  appName: 'Case Tracking',
  portal: 'auto' as 'auto' | 'public' | 'employees',
  // With portal 'auto', this port serves the staff portal and any other port the public one.
  employeePortalPort: '4201',
  publicPortalUrl: 'http://localhost:4200/track',
};
