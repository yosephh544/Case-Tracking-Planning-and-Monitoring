import { environment } from '../../environments/environment';

const portal: string = environment.portal;

export const isEmployeePortal =
  portal === 'employees' || (portal === 'auto' && window.location.port === environment.employeePortalPort);
