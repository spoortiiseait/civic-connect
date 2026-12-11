export const CHIKKAMAGALURU_CENTER = [13.3161, 75.7720];

export const COMPLAINT_CATEGORIES = [
  'Potholes and road damage',
  'Garbage accumulation',
  'Broken streetlights',
  'Drainage problems',
  'Water leakage',
  'Waterlogging',
  'Sanitation problems',
  'Damaged footpaths',
  'Other public infrastructure problems',
];

export const COMPLAINT_STATUSES = [
  'Submitted',
  'Reviewed',
  'Verified',
  'Assigned',
  'Accepted',
  'In Progress',
  'RESOLVED_PENDING_VERIFICATION',
  'Resolved',
  'Reopened',
  'ESCALATED',
  'Rejected',
];

export const PRIORITY_LEVELS = ['Low', 'Medium', 'High', 'Critical'];

export const CATEGORY_DEPARTMENT_MAP = {
  'Potholes and road damage': 'Road Department',
  Potholes: 'Road Department',
  'Damaged footpaths': 'Road Department',
  'Garbage accumulation': 'Sanitation Department',
  'Sanitation problems': 'Sanitation Department',
  'Broken streetlights': 'Electrical Department',
  'Water leakage': 'Water Supply Department',
  Waterlogging: 'Drainage Department',
  'Drainage problems': 'Drainage Department',
  'Other public infrastructure problems': 'Municipal General Department',
  'Other public infrastructure issues': 'Municipal General Department',
};

export const CHIKKAMAGALURU_LANDMARKS = [
  { name: 'MG Road (Azad Park)', lat: 13.3182, lng: 75.7745, ward: 'Ward 12 - MG Road' },
  { name: 'IG Road (District Stadium)', lat: 13.3204, lng: 75.7712, ward: 'Ward 15 - IG Road' },
  { name: 'KSRTC Bus Stand', lat: 13.3144, lng: 75.7768, ward: 'Ward 08 - Market Area' },
  { name: 'Basavanahalli Main Road', lat: 13.3118, lng: 75.7689, ward: 'Ward 04 - Basavanahalli' },
  { name: 'AIT Circle (Jyothinagar)', lat: 13.3328, lng: 75.7586, ward: 'Ward 21 - Jyothinagar' },
  { name: 'Vijayapura Extension', lat: 13.3245, lng: 75.7814, ward: 'Ward 19 - Vijayapura' },
];

export const STATUS_COLORS = {
  Submitted: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
  Reviewed: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  Verified: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  Assigned: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  Accepted: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  'In Progress': 'bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  RESOLVED_PENDING_VERIFICATION:
    'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  Resolved: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  Reopened: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  ESCALATED: 'bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
  Rejected: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
};

export const PRIORITY_COLORS = {
  Low: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  Medium: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  High: 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  Critical: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
};
