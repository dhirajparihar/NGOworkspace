export const USER_ROLES = ['ADMIN', 'EMPLOYEE'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ACCOUNT_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ORG_TYPES = ['TRUST', 'SOCIETY', 'SECTION_8'] as const;
export type OrgType = (typeof ORG_TYPES)[number];

export const ORG_TYPE_LABELS: Record<OrgType, string> = {
  TRUST: 'Trust',
  SOCIETY: 'Society',
  SECTION_8: 'Section 8',
};

export const CLIENT_TYPES = ['CLIENT', 'LEAD'] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export const CLIENT_TYPE_LABELS: Record<ClientType, string> = {
  CLIENT: 'Client',
  LEAD: 'Lead',
};

export const LEAD_STAGES = [
  'NEW',
  'CONTACTED',
  'FOLLOW_UP',
  'QUOTED',
  'HOT',
  'COLD',
] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const LEAD_STAGE_LABELS: Record<LeadStage, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  FOLLOW_UP: 'Follow-Up',
  QUOTED: 'Quoted',
  HOT: 'Hot / Ready',
  COLD: 'Cold / No Need',
};

export const FOLLOWUP_CHANNELS = ['CALL', 'WHATSAPP', 'MEETING', 'EMAIL', 'OTHER'] as const;
export type FollowUpChannel = (typeof FOLLOWUP_CHANNELS)[number];

export const FOLLOWUP_CHANNEL_LABELS: Record<FollowUpChannel, string> = {
  CALL: 'Call',
  WHATSAPP: 'WhatsApp',
  MEETING: 'Meeting',
  EMAIL: 'Email',
  OTHER: 'Other',
};

export const FOLLOWUP_OUTCOMES = [
  'CONNECTED',
  'CALL_BACK',
  'NO_RESPONSE',
  'PHONE_OFF',
  'QUOTED',
  'NOT_INTERESTED',
] as const;
export type FollowUpOutcome = (typeof FOLLOWUP_OUTCOMES)[number];

export const FOLLOWUP_OUTCOME_LABELS: Record<FollowUpOutcome, string> = {
  CONNECTED: 'Connected',
  CALL_BACK: 'Call Back Later',
  NO_RESPONSE: 'No Response / CNP',
  PHONE_OFF: 'Phone Off / Unreachable',
  QUOTED: 'Requested / Sent Quote',
  NOT_INTERESTED: 'Not Interested / No Need',
};

export const CREDENTIAL_PORTAL_PRESETS = [
  'Primary Portal',
  'NGO Darpan',
  'Income Tax (12A/80G)',
  'MCA',
  'FCRA',
  'CSR-1',
  'GST',
  'Other',
] as const;

export const CONTACT_ROLE_PRESETS = [
  'President',
  'Secretary',
  'Treasurer',
  'Trustee',
  'Director',
  'Coordinator',
  'Accountant',
  'Authorized Signatory',
  'Founder',
  'Member',
  'Other',
] as const;

export const MONTH_OPTIONS = [
  { value: '1', label: 'January', short: 'Jan' },
  { value: '2', label: 'February', short: 'Feb' },
  { value: '3', label: 'March', short: 'Mar' },
  { value: '4', label: 'April', short: 'Apr' },
  { value: '5', label: 'May', short: 'May' },
  { value: '6', label: 'June', short: 'Jun' },
  { value: '7', label: 'July', short: 'Jul' },
  { value: '8', label: 'August', short: 'Aug' },
  { value: '9', label: 'September', short: 'Sep' },
  { value: '10', label: 'October', short: 'Oct' },
  { value: '11', label: 'November', short: 'Nov' },
  { value: '12', label: 'December', short: 'Dec' },
] as const;

export const MP_CITIES = [
  'Agar Malwa',
  'Alirajpur',
  'Amarkantak',
  'Anuppur',
  'Ashoknagar',
  'Ashta',
  'Balaghat',
  'Barwani',
  'Begumganj',
  'Betul',
  'Bhind',
  'Bhopal',
  'Bina',
  'Burhanpur',
  'Chhatarpur',
  'Chhindwara',
  'Dabra',
  'Damoh',
  'Datia',
  'Deori',
  'Dewas',
  'Dhar',
  'Dindori',
  'Gadarwara',
  'Ganj Basoda',
  'Guna',
  'Gwalior',
  'Harda',
  'Indore',
  'Itarsi',
  'Jabalpur',
  'Jaora',
  'Jhabua',
  'Katni',
  'Khandwa',
  'Khargone',
  'Khurai',
  'Maihar',
  'Malajkhand',
  'Mandla',
  'Mandsaur',
  'Mauganj',
  'Mhow',
  'Morena',
  'Multai',
  'Nagda',
  'Narmadapuram (Hoshangabad)',
  'Narsinghpur',
  'Neemuch',
  'Nepanagar',
  'Niwari',
  'Obedullaganj',
  'Orchha',
  'Pachmarhi',
  'Pandhurna',
  'Panna',
  'Pipariya',
  'Pithampur',
  'Raghogarh',
  'Raisen',
  'Rajgarh',
  'Ratlam',
  'Rewa',
  'Sagar',
  'Sanchi',
  'Sanawad',
  'Sarangpur',
  'Satna',
  'Sehore',
  'Sendhwa',
  'Seoni',
  'Shahdol',
  'Shajapur',
  'Sheopur',
  'Shivpuri',
  'Shujalpur',
  'Sidhi',
  'Sihora',
  'Singrauli',
  'Sohagpur',
  'Tikamgarh',
  'Ujjain',
  'Umaria',
  'Vidisha',
  'Waidhan',
] as const;
export type MpCity = (typeof MP_CITIES)[number];

export const OTHER_STATE_CITIES = [
  // Uttar Pradesh (UP)
  'Agra',
  'Aligarh',
  'Ambedkar Nagar',
  'Amethi',
  'Amroha',
  'Auraiya',
  'Ayodhya',
  'Azamgarh',
  'Baghpat',
  'Bahraich',
  'Ballia',
  'Balrampur',
  'Banda',
  'Barabanki',
  'Bareilly',
  'Basti',
  'Bhadohi',
  'Bijnor',
  'Budaun',
  'Bulandshahr',
  'Chandauli',
  'Chitrakoot',
  'Deoria',
  'Etah',
  'Etawah',
  'Farrukhabad',
  'Fatehpur',
  'Firozabad',
  'Ghaziabad',
  'Ghazipur',
  'Gonda',
  'Gorakhpur',
  'Greater Noida',
  'Hamirpur',
  'Hapur',
  'Hardoi',
  'Hathras',
  'Jalaun',
  'Jaunpur',
  'Jhansi',
  'Kannauj',
  'Kanpur',
  'Kasganj',
  'Kaushambi',
  'Kushinagar',
  'Lakhimpur Kheri',
  'Lalitpur',
  'Lucknow',
  'Maharajganj',
  'Mahoba',
  'Mainpuri',
  'Mathura',
  'Mau',
  'Meerut',
  'Mirzapur',
  'Moradabad',
  'Muzaffarnagar',
  'Noida',
  'Orai',
  'Pilibhit',
  'Pratapgarh',
  'Prayagraj',
  'Raebareli',
  'Rampur',
  'Saharanpur',
  'Sambhal',
  'Sant Kabir Nagar',
  'Shahjahanpur',
  'Shamli',
  'Shravasti',
  'Siddharthnagar',
  'Sitapur',
  'Sonbhadra',
  'Sultanpur',
  'Unnao',
  'Varanasi',

  // Chhattisgarh (CG)
  'Ambikapur',
  'Balod',
  'Baloda Bazar',
  'Balrampur (CG)',
  'Bemetara',
  'Bhilai',
  'Bijapur (CG)',
  'Bilaspur',
  'Dantewada',
  'Dhamtari',
  'Durg',
  'Gariaband',
  'Jagdalpur',
  'Janjgir-Champa',
  'Jashpur',
  'Kanker',
  'Kawardha (Kabirdham)',
  'Kondagaon',
  'Korba',
  'Koriya',
  'Mahasamund',
  'Mungeli',
  'Narayanpur',
  'Raigarh',
  'Raipur',
  'Rajnandgaon',
  'Sukma',
  'Surajpur',
  'Surguja',

  // Maharashtra (MH)
  'Ahmednagar',
  'Akola',
  'Amravati',
  'Chhatrapati Sambhajinagar (Aurangabad)',
  'Chandrapur',
  'Dhule',
  'Jalgaon',
  'Kolhapur',
  'Latur',
  'Mumbai',
  'Nagpur',
  'Nanded',
  'Nashik',
  'Navi Mumbai',
  'Palghar',
  'Pune',
  'Sangli',
  'Satara',
  'Solapur',
  'Thane',
  'Wardha',
  'Yavatmal',

  // Rajasthan (RJ)
  'Ajmer',
  'Alwar',
  'Banswara',
  'Baran',
  'Barmer',
  'Bharatpur',
  'Bhilwara',
  'Bikaner',
  'Bundi',
  'Chittorgarh',
  'Churu',
  'Dausa',
  'Dholpur',
  'Dungarpur',
  'Hanumangarh',
  'Jaipur',
  'Jaisalmer',
  'Jhalawar',
  'Jhunjhunu',
  'Jodhpur',
  'Kota',
  'Nagaur',
  'Pali',
  'Pratapgarh (RJ)',
  'Rajsamand',
  'Sawai Madhopur',
  'Sikar',
  'Sri Ganganagar',
  'Tonk',
  'Udaipur',

  // Gujarat (GJ)
  'Ahmedabad',
  'Anand',
  'Bharuch',
  'Bhavnagar',
  'Bhuj',
  'Dahod',
  'Gandhinagar',
  'Jamnagar',
  'Junagadh',
  'Mehsana',
  'Navsari',
  'Rajkot',
  'Surat',
  'Vadodara',
  'Valsad',

  // Delhi NCR, North, East & South India
  'Agartala',
  'Aizawl',
  'Ambala',
  'Amritsar',
  'Bengaluru',
  'Bhubaneswar',
  'Bokaro',
  'Chandigarh',
  'Chennai',
  'Coimbatore',
  'Cuttack',
  'Dehradun',
  'Delhi',
  'Dhanbad',
  'Dimapur',
  'Faridabad',
  'Gangtok',
  'Gaya',
  'Gurugram',
  'Guwahati',
  'Haldwani',
  'Haridwar',
  'Hisar',
  'Hyderabad',
  'Imphal',
  'Itanagar',
  'Jammu',
  'Jamshedpur',
  'Karnal',
  'Kochi',
  'Kohima',
  'Kolkata',
  'Kozhikode',
  'Ludhiana',
  'Madurai',
  'Mangaluru',
  'Mysuru',
  'New Delhi',
  'Panaji',
  'Panipat',
  'Patna',
  'Puducherry',
  'Ranchi',
  'Rohtak',
  'Roorkee',
  'Rourkela',
  'Shillong',
  'Shimla',
  'Siliguri',
  'Srinagar',
  'Thiruvananthapuram',
  'Tiruchirappalli',
  'Tirupati',
  'Vijayawada',
  'Visakhapatnam',
] as const;

export const INDIA_CITIES: readonly string[] = Array.from(
  new Set<string>([...MP_CITIES, ...OTHER_STATE_CITIES])
).sort((a, b) => a.localeCompare(b));

export const TASK_STATUSES = [
  'AVAILABLE',
  'IN_PROGRESS',
  'AWAITING_CLIENT',
  'RELEASED',
  'PENDING_APPROVAL',
  'COMPLETED',
  'ARCHIVED',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  AVAILABLE: 'Available',
  IN_PROGRESS: 'In Progress',
  AWAITING_CLIENT: 'Awaiting Client',
  RELEASED: 'Released',
  PENDING_APPROVAL: 'Pending Approval',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
};

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export const TASK_ACTION_TYPES = [
  'CREATED',
  'PICKED_UP',
  'RELEASED',
  'TRANSFERRED',
  'REASSIGNED',
  'STATUS_CHANGED',
  'PROGRESS_UPDATED',
  'REMARK_ADDED',
  'CHECKLIST_VERIFIED',
  'DOCUMENT_UPLOADED',
  'COMPLETED',
  'ARCHIVED',
] as const;
export type TaskActionType = (typeof TASK_ACTION_TYPES)[number];

export const RECURRENCE_CADENCES = ['MONTHLY', 'QUARTERLY', 'ANNUAL'] as const;
export type RecurrenceCadence = (typeof RECURRENCE_CADENCES)[number];

export const NOTIFICATION_CATEGORIES = [
  'HANDOVER',
  'DEADLINE',
  'ASSIGNMENT',
  'DOCUMENT',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const DEFAULT_SERVICES: Array<{ name: string; defaultChecklistSteps: string[] }> = [
  {
    name: 'Legal Compliances',
    defaultChecklistSteps: [
      'Verify statutory registration certificate & PAN',
      'Review governing body resolution',
      'Upload compliance filing acknowledgement',
    ],
  },
  {
    name: 'FCRA',
    defaultChecklistSteps: [
      'Reconcile foreign contribution bank statement',
      'Verify donor-wise receipt schedules',
      'Confirm quarterly/annual FCRA portal upload',
    ],
  },
  {
    name: 'Permanent 12A',
    defaultChecklistSteps: [
      'Verify certified Trust Deed and NGO PAN card',
      'Reconcile 3 years of audited financial statements',
      'Cross-check Form 10AB activity annexures',
      'Obtain signed Trustee resolution & DSC confirmation',
    ],
  },
  {
    name: '80G',
    defaultChecklistSteps: [
      'Verify active 12A registration certificate',
      'Check Form 10G / 10AB donor exemption annexures',
      'Confirm portal submission receipt',
    ],
  },
  {
    name: 'Sanshodhan',
    defaultChecklistSteps: [
      'Review amendment deed / resolution draft',
      'Verify trustee KYC documents',
      'Upload Charity Commissioner filing receipt',
    ],
  },
  {
    name: 'Members Name Change',
    defaultChecklistSteps: [
      'Verify outgoing/incoming member ID & consent',
      'Check updated governing body minutes',
      'Confirm Change Report filing receipt',
    ],
  },
  {
    name: 'Dhara 28',
    defaultChecklistSteps: [
      'Verify statutory application & supporting affidavit',
      'Confirm trustee signatories',
    ],
  },
  {
    name: 'Trust RC',
    defaultChecklistSteps: [
      'Verify original Trust Registration Certificate details',
      'Confirm certified copy issuance',
    ],
  },
  {
    name: 'Trust Compliance',
    defaultChecklistSteps: [
      'Verify annual audit report & balance sheet',
      'Check Schedule IX-C / Charity Commissioner return',
      'Upload filing acknowledgement',
    ],
  },
  {
    name: 'Copy of Inspection',
    defaultChecklistSteps: [
      'Submit inspection copy request',
      'Verify & archive certified inspection extract',
    ],
  },
  {
    name: 'Member Certified Copy',
    defaultChecklistSteps: [
      'Verify member register extract',
      'Upload certified copy PDF',
    ],
  },
  {
    name: 'Org PAN Card',
    defaultChecklistSteps: [
      'Verify Trust Deed / Incorporation certificate',
      'Submit PAN application or correction',
      'Deliver verified e-PAN copy',
    ],
  },
  {
    name: 'Other Support',
    defaultChecklistSteps: ['Confirm scope of advisory deliverable', 'Deliver final client summary'],
  },
];

export const PAYMENT_STATUSES = ['UNPAID', 'PARTIAL', 'PAID', 'WAIVED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: 'Unpaid',
  PARTIAL: 'Partial',
  PAID: 'Paid',
  WAIVED: 'Waived',
};

export const PAYMENT_MODES = ['UPI', 'BANK_TRANSFER', 'CASH', 'CHEQUE', 'CARD', 'OTHER'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  UPI: 'UPI',
  BANK_TRANSFER: 'Bank Transfer / NEFT',
  CASH: 'Cash',
  CHEQUE: 'Cheque',
  CARD: 'Card',
  OTHER: 'Other',
};

export const QUOTATION_STATUSES = [
  'DRAFT',
  'SENT',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'CONVERTED',
] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  EXPIRED: 'Expired',
  CONVERTED: 'Converted',
};

export const QUOTATION_FEE_TYPES = ['PROFESSIONAL', 'STATUTORY'] as const;
export type QuotationFeeType = (typeof QUOTATION_FEE_TYPES)[number];

export const QUOTATION_FEE_TYPE_LABELS: Record<QuotationFeeType, string> = {
  PROFESSIONAL: 'Professional Fee',
  STATUTORY: 'Statutory / Govt Fee',
};
