export type Role =
  | 'SUPER_ADMIN'
  | 'NATIONAL_COORDINATOR'
  | 'STATE_ADMIN'
  | 'DISTRICT_ADMIN'
  | 'MUNICIPAL_OPERATOR'
  | 'EMERGENCY_RESPONDER'
  | 'DISASTER_MANAGEMENT_OFFICER'
  | 'EOC_OPERATOR'
  | 'RESCUE_COORDINATOR'
  | 'OBSERVER';

export type ScopeLevel = 'INDIA' | 'STATE' | 'DISTRICT' | 'MUNICIPAL' | 'INCIDENT';

export type Permission =
  // SOS
  | 'sos.view'
  | 'sos.acknowledge'
  | 'sos.escalate'
  | 'sos.exact_location'
  | 'sos.mask_phone'
  // Incidents
  | 'incident.view'
  | 'incident.manage'
  | 'incident.priority.change'
  // Rescue
  | 'rescue.view'
  | 'rescue.assign'
  | 'rescue.dispatch'
  // IVR & Voice
  | 'campaign.view'
  | 'campaign.create'
  // Alerts
  | 'alert.publish'
  // Admin
  | 'users.manage'
  | 'system.config'
  | 'audit.view';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  permissions: Permission[];
  sentinelId?: string;
  scopeLevel?: ScopeLevel;
  stateName?: string | null;
  districtName?: string | null;
  municipalityName?: string | null;
  validUntil?: string | null;
  isFounder?: boolean;
}
