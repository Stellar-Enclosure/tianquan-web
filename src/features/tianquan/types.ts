export type DataScopeType =
  | 'ALL'
  | 'ORG_AND_SUB'
  | 'ORG'
  | 'DEPT_AND_SUB'
  | 'DEPT'
  | 'REGION'
  | 'CUSTOM'
  | 'SELF'

export type ButtonDataScopeType = 'FOLLOW_PAGE' | DataScopeType
export type FieldAccessLevel = 'HIDDEN' | 'MASKED' | 'READONLY' | 'WRITABLE'

export const PAGE_SCOPE_OPTIONS: readonly { value: DataScopeType; label: string }[] = [
  { value: 'ALL', label: '不限制（本租户全部）' },
  { value: 'ORG_AND_SUB', label: '本组织及下级' },
  { value: 'ORG', label: '本组织' },
  { value: 'DEPT_AND_SUB', label: '本部门及下级' },
  { value: 'DEPT', label: '本部门' },
  { value: 'REGION', label: '按监管区划（关联组织）' },
  { value: 'CUSTOM', label: '自定义（指定部门 / 区划）' },
  { value: 'SELF', label: '仅本人' },
]

export const BUTTON_SCOPE_OPTIONS: readonly { value: ButtonDataScopeType; label: string }[] = [
  { value: 'FOLLOW_PAGE', label: '跟随页面查询范围' },
  ...PAGE_SCOPE_OPTIONS,
]

export const FIELD_ACCESS_OPTIONS: readonly { value: FieldAccessLevel; label: string }[] = [
  { value: 'HIDDEN', label: '不可见' },
  { value: 'MASKED', label: '脱敏可见' },
  { value: 'READONLY', label: '明文只读' },
  { value: 'WRITABLE', label: '明文可写' },
]

export const FIELD_ACCESS_RANK: Readonly<Record<FieldAccessLevel, number>> = {
  HIDDEN: 0,
  MASKED: 1,
  READONLY: 2,
  WRITABLE: 3,
}

const ALLOWED_CHILD_SCOPES: Readonly<Record<DataScopeType, readonly DataScopeType[]>> = {
  ALL: ['ALL', 'ORG_AND_SUB', 'ORG', 'DEPT_AND_SUB', 'DEPT', 'REGION', 'CUSTOM', 'SELF'],
  ORG_AND_SUB: ['ORG_AND_SUB', 'ORG', 'DEPT_AND_SUB', 'DEPT', 'SELF'],
  ORG: ['ORG', 'DEPT_AND_SUB', 'DEPT', 'SELF'],
  DEPT_AND_SUB: ['DEPT_AND_SUB', 'DEPT', 'SELF'],
  DEPT: ['DEPT', 'SELF'],
  REGION: ['REGION', 'SELF'],
  CUSTOM: ['CUSTOM', 'SELF'],
  SELF: ['SELF'],
}

export function isScopeWithin(btnScope: ButtonDataScopeType, pageScope: DataScopeType): boolean {
  if (btnScope === 'FOLLOW_PAGE') return true
  return (ALLOWED_CHILD_SCOPES[pageScope] ?? ['SELF']).includes(btnScope)
}

export function accessLevelLabel(level: string): string {
  return FIELD_ACCESS_OPTIONS.find((x) => x.value === level)?.label ?? level
}

export interface ScopeTarget {
  type: 'DEPT' | 'REGION'
  id: number
  includeSub: boolean
}

export interface TenantAdminUserItem {
  userId: number
  staffId: number
  username: string
  realName: string
  mobile?: string
  email?: string
  roleCode: string
  roleName: string
  superAdmin?: boolean
}

export type AppValidityStatus = 'ACTIVE' | 'PENDING' | 'EXPIRED'

export interface TenantAppSubscriptionItem {
  appCode: string
  appName?: string
  effectiveFrom: string
  effectiveTo?: string | null
  createdAt?: string
  updatedAt?: string
  validityStatus: AppValidityStatus
}

export interface TenantBootstrapEventItem {
  id: number
  eventId: string
  tenantId: number
  tenantCode: string
  tenantName: string
  triggerSource: 'BIND_ADMIN' | 'MANUAL_RETRY' | string
  exchangeName: string
  subscribedApps: string[]
  adminUsers: TenantAdminUserItem[]
  payload: Record<string, unknown>
  publishStatus: string
  publishMessage: string
  publishedAt?: string | null
  createdAt?: string
}

export interface TenantItem {
  id: number
  code: string
  name: string
  subdomain?: string
  domain: string
  baseDomain?: string
  subscribedApps: string[]
  configuredApps?: string[]
  appSubscriptions?: TenantAppSubscriptionItem[]
  adminUsers?: TenantAdminUserItem[]
  contactName: string
  contactPhone: string
  status: string
  routeSyncStatus?: string
  routeSyncMessage?: string
  routeSyncedAt?: string | null
  bootstrapStatus?: string
  bootstrapEventId?: string | null
  bootstrapTriggerSource?: string | null
  bootstrapExchange?: string
  bootstrapMessage?: string
  bootstrapAt?: string | null
  note: string
}

export interface TenantGatewayMeta {
  enabled: boolean
  namespace: string
  gatewayName: string
  baseDomain: string
  rabbitmqEnabled?: boolean
  bootstrapExchange?: string
}

export type AnnouncementCategory = 'NOTICE' | 'SYSTEM' | 'POLICY' | 'ACTIVITY'
export type AnnouncementPriority = 'NORMAL' | 'IMPORTANT' | 'URGENT'
export type AnnouncementStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'

export interface AnnouncementItem {
  id: number
  tenantId: number
  title: string
  category: AnnouncementCategory
  priority: AnnouncementPriority
  pinned: boolean
  summary: string
  content: string
  status: AnnouncementStatus
  effectiveStatus?: string
  publisherName: string
  publishTime?: string | null
  expireTime?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface RegionLevelItem {
  id?: number
  levelNo: number
  levelName: string
}

export interface RegionItem {
  id: number
  parentId: number | null
  code: string
  name: string
  levelNo: number
  sortOrder: number
  status: string
}

export interface ModelingCurrencyRef {
  id: number
  code: string
  name: string
  nameEn?: string
  symbol?: string
  decimalPlaces?: number
  status?: string
}

export interface ModelingFunctionTypeRef {
  id: number
  countryCode: string
  code: string
  name: string
  description?: string
  status?: string
}

export interface ModelingAdminRegionRef {
  id: number
  countryCode: string
  parentId: number | null
  parentCode?: string
  code: string
  name: string
  nameEn?: string
  levelNo: number
  status?: string
}

export interface ModelingTaxIdTypeRef {
  id: number
  countryCode: string
  code: string
  name: string
  idCategory?: string
  sampleValue?: string
  status?: string
}

export interface ModelingIndustryRef {
  id: number
  countryCode: string
  standardName?: string
  parentId: number | null
  code: string
  name: string
  nameEn?: string
  levelNo?: number
  status?: string
}

export interface OrgItem {
  id: number
  parentId: number | null
  regionId: number | null
  regionName?: string
  code: string
  name: string
  shortName?: string
  orgForm?: string
  description?: string
  isAccountingOrg?: boolean
  accountingOrgType?: string
  countryCode?: string
  currencyCode?: string
  functionTypeCodes?: string[]
  adminRegionId?: number | null
  adminRegionPath?: number[]
  contactName: string
  contactPhone: string
  address: string
  postalCode?: string
  fax?: string
  email?: string
  idTypeCode?: string
  registrationNo?: string
  creditCode: string
  branchCode?: string
  dunsCode?: string
  companyName?: string
  companyType?: string
  legalRep: string
  registeredAddress?: string
  establishedDate?: string
  businessTermEnd?: string
  industryCode?: string
  businessScope?: string
  taxpayerId?: string
  companyPhone?: string
  bankName?: string
  bankAccount?: string
  taxpayerType?: string
  status: string
}

export interface DeptItem {
  id: number
  orgId: number
  orgName?: string
  parentId: number | null
  code: string
  name: string
  managerStaffId: number | null
  managerName?: string
  status: string
}

export interface PositionItem {
  id: number
  deptId: number | null
  deptName?: string
  code: string
  name: string
  sequence: 'BASIC' | 'MANAGEMENT'
  grade: string
  status: string
  activeStaffCount: number
}

export interface AttachmentRef {
  name: string
  url?: string
  size?: string
}

export type IdentityDocType =
  | 'CITIZENSHIP'
  | 'PERMANENT_RESIDENT'
  | 'GREEN_CARD'
  | 'WORK_VISA'
  | 'OTHER'

export const IDENTITY_DOC_TYPE_OPTIONS: readonly { value: IdentityDocType; label: string }[] = [
  { value: 'CITIZENSHIP', label: '国籍' },
  { value: 'PERMANENT_RESIDENT', label: '永居' },
  { value: 'GREEN_CARD', label: '绿卡' },
  { value: 'WORK_VISA', label: '工作签证 / 长期居留' },
  { value: 'OTHER', label: '其他居留身份' },
]

export function identityDocTypeLabel(docType?: string, legacy?: string): string {
  const matched = IDENTITY_DOC_TYPE_OPTIONS.find((item) => item.value === docType)
  if (matched) return matched.label
  return legacy || docType || '国籍'
}

export interface IdentityDocItem {
  country: string
  docType?: IdentityDocType | string
  nationalityType?: string
  idCardNo?: string
  passportNo?: string
  driverLicenseNo?: string
  validFrom?: string
  validUntil?: string
  note?: string
  attachments?: AttachmentRef[]
}

export interface BankCardItem {
  bankName: string
  cardNo: string
  accountHolder?: string
  usage?: string
  currency?: string
  note?: string
  attachments?: AttachmentRef[]
}

export interface UserItem {
  id: number
  username: string
  realName: string
  avatarUrl: string
  gender: string
  ethnicity: string
  email: string
  mobile: string
  identityDocs: IdentityDocItem[]
  bankCards: BankCardItem[]
  status: string
}

export interface ExperienceItem {
  company?: string
  title?: string
  school?: string
  major?: string
  degree?: string
  startDate?: string
  endDate?: string
  note?: string
  attachments?: AttachmentRef[]
}

export interface StaffItem {
  id: number
  userId: number
  username?: string
  empNo: string
  name: string
  orgId: number | null
  orgName?: string
  deptId: number | null
  deptName?: string
  extraDeptIds: number[]
  positionId: number | null
  positionName?: string
  extraPositionIds: number[]
  hireDate: string
  leaveDate: string
  bio: string
  workExperiences: ExperienceItem[]
  educationExperiences: ExperienceItem[]
  resumes: AttachmentRef[]
  status: string
  roles: { id: number; code: string; name: string }[]
}

export interface EmpNoRule {
  prefix: string
  dateFormat: string
  seqLength: number
  nextSeq: number
  preview: string
}

export interface RoleGroupItem {
  id: number
  tenantId: number
  originType: 'PLATFORM' | 'PRESET' | 'CUSTOM'
  code: string
  name: string
  note: string
}

export interface RoleItem {
  id: number
  tenantId: number
  originType: 'PLATFORM' | 'PRESET' | 'CUSTOM'
  groupId: number | null
  appCode: string
  code: string
  name: string
  isPlatformAdmin: boolean
  status: string
  note: string
  editable: boolean
  parentRoleIds: number[]
  mutexRoleIds: number[]
  staffCount: number
  pageCount: number
  actionCount: number
}

export interface CatalogAction {
  id: number
  menuId: number
  code: string
  name: string
}

export interface CatalogField {
  id: number
  menuId: number
  key: string
  name: string
  sensitive: boolean
  defaultAccess: FieldAccessLevel
}

export interface CatalogMenu {
  id: number
  appCode: string
  group: string
  code: string
  name: string
  route: string
  superOnly: boolean
  actions: CatalogAction[]
  fields: CatalogField[]
}

export interface CatalogApp {
  appCode: string
  appName: string
  domain: string
  defaultPath: string
  status: string
  menus: CatalogMenu[]
}

export interface RoleGrantResponse {
  roleId: number
  roleCode: string
  roleName: string
  editable: boolean
  pages: Record<string, { scope: DataScopeType; targets: ScopeTarget[] }>
  actions: Record<string, { scope: ButtonDataScopeType; targets: ScopeTarget[] }>
  fields: Record<string, FieldAccessLevel>
  inheritedPages: Record<string, { roleName: string; scope: DataScopeType; targets: ScopeTarget[] }[]>
  inheritedActions: Record<string, { roleName: string; scope: ButtonDataScopeType; targets: ScopeTarget[] }[]>
  inheritedFields: Record<string, { roleName: string; accessLevel: FieldAccessLevel }[]>
  ceiling: { menuIds: number[]; actionIds: number[]; fields: Record<string, FieldAccessLevel> } | null
}

export interface OAuthClientItem {
  id: number
  tenantId: number
  clientId: string
  name: string
  clientType: 'PUBLIC_PKCE' | 'CONFIDENTIAL_M2M'
  secretVersion: number
  grantTypes: string[]
  redirectUris: string
  scopes: string
  accessTokenTtl: string
  status: string
  resourceGrants: { serverCode: string; scopes: string[] }[]
}

export interface ResourceServerItem {
  id: number
  code: string
  name: string
  audience: string
  scopes: string
  status: string
  note: string
}

export interface DeviceSessionItem {
  id: number
  sessionKey: string
  tenantId: number
  tenantCode?: string
  userId: number
  staffId: number | null
  username: string
  channel: 'BROWSER' | 'APP'
  platform: string
  clientId: string
  clientName: string
  ipAddress: string
  loginAt: string
  expiresAt: string
  activeDevicesForUser: number
  maxDevicesPerUser: number
}

export interface SigningKeyItem {
  id: number
  kid: string
  algorithm: string
  use: string
  keyStatus: 'ACTIVE' | 'VERIFY_ONLY' | 'REVOKED'
  publicJwk: Record<string, unknown>
  createdAt: string
  expiresAt: string
}

export interface OperationLogItem {
  id: number
  timestamp: string
  biz: string
  tenantId: number
  tenantCode?: string
  appCode: string
  staffId: number | null
  staffName?: string
  orgId: number | null
  orgName?: string
  action: string
  result: string
  summary: Record<string, unknown>
}

export interface LoginLogItem {
  id: number
  tenantId: number
  tenantCode?: string
  userId: number | null
  staffId: number | null
  orgId: number | null
  orgName?: string
  username: string
  displayName?: string
  channel: 'BROWSER' | 'APP' | string
  platform: string
  clientId?: string
  clientName: string
  ipAddress: string
  result: 'SUCCESS' | 'FAILED' | string
  message: string
  loginAt: string
}
