export type UserRole =
  | 'admin'
  | 'financeiro'
  | 'comercial'
  | 'compras'
  | 'operacoes'
  | 'rh'
  | 'logistica';

export type RebacScope = 'own_only' | 'department' | 'all';

export type AppModuleId =
  | 'dashboard'
  | 'finance'
  | 'commercial'
  | 'operations'
  | 'logistics'
  | 'purchasing'
  | 'people'
  | 'fiscal'
  | 'documents'
  | 'metrics'
  | 'registry'
  | 'audit'
  | 'settings'
  | 'help';

export type MetricsAreaId =
  | 'saude'
  | 'financeiro'
  | 'comercial'
  | 'operacoes'
  | 'logistica'
  | 'compras'
  | 'pessoas'
  | 'fiscal';

export interface AccessPolicy {
  id: string; // e.g. 'role:comercial' or 'user:email@empresa.com'
  subjectType: 'role' | 'user';
  subjectKey: string; // role name or lowercase email
  employeeId?: string | null;
  role: UserRole;
  rebacScope: RebacScope;
  allowedModules: AppModuleId[];
  allowedMetrics: MetricsAreaId[];
  canExportData: boolean;
  canApprovePurchases: boolean;
  canManagePayroll: boolean;
  active: boolean;
  updatedBy?: string;
  updatedAt: string;
}

export type AuditCategory =
  | 'security'
  | 'finance'
  | 'commercial'
  | 'purchasing'
  | 'people'
  | 'fiscal'
  | 'system';

export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  category?: AuditCategory;
  severity?: AuditSeverity;
  entity?: string;
}

export interface UserSession {
  email: string;
  name: string;
  picture?: string;
  role: UserRole;
}

export type AccountType = 'checking' | 'savings' | 'cash' | 'investment';

export interface BankAccount {
  id: string;
  name: string;
  bankName: string;
  type: AccountType;
  initialBalanceCents: number;
  ofxBankId?: string;
  ofxAccountId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreditCard {
  id: string;
  name: string;
  brand: string;
  limitCents: number;
  closingDay: number; // 1-31
  dueDay: number; // 1-31
  accountId: string; // Conta bancária vinculada para pagamento da fatura
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DreGroup =
  | 'receita_bruta'
  | 'deducoes_impostos'
  | 'custos_variaveis'
  | 'despesas_operacionais'
  | 'resultado_financeiro'
  | 'investimentos_distribuicao'
  | 'transferencia';

export interface Category {
  id: string;
  name: string;
  dreGroup: DreGroup;
  type: 'income' | 'expense' | 'both';
  color: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CostCenter {
  id: string;
  name: string;
  code: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TransactionType = 'income' | 'expense' | 'transfer';
export type TransactionStatus = 'pending' | 'settled' | 'cancelled';
export type RecurrenceFrequency = 'none' | 'weekly' | 'monthly' | 'yearly';

export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  description: string;
  amountCents: number; // sempre positivo
  competenceDate: string; // YYYY-MM-DD (regime de competência)
  dueDate: string; // YYYY-MM-DD (vencimento / previsão)
  settledDate: string | null; // YYYY-MM-DD (baixa / regime de caixa)
  accountId: string; // conta origem (ou conta principal da receita/despesa)
  destinationAccountId?: string | null; // preenchido apenas para type === 'transfer'
  creditCardId?: string | null; // se lançado no cartão de crédito
  invoiceMonth?: string | null; // YYYY-MM da fatura do cartão
  categoryId: string;
  costCenterId?: string | null;
  partnerId?: string | null;
  installmentGroupId?: string | null;
  installmentNumber?: number | null;
  installmentTotal?: number | null;
  recurrenceFrequency?: RecurrenceFrequency;
  recurrenceGroupId?: string | null;
  ofxFitId?: string | null;
  ofxImportId?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  transactionId: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: string;
}

export interface OfxImport {
  id: string;
  fileName: string;
  accountId: string;
  bankId?: string;
  acctId?: string;
  startDate?: string;
  endDate?: string;
  ledgerBalanceCents?: number;
  totalTransactions: number;
  importedCount: number;
  matchedCount: number;
  createdAt: string;
}

export interface BalanceSheetSnapshot {
  id: string;
  month: string; // YYYY-MM
  grossDebtCents: number; // Dívida Bruta
  equityCents: number; // Patrimônio Líquido
  currentAssetsCents: number; // Ativo Circulante
  currentLiabilitiesCents: number; // Passivo Circulante
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type PartnerRole = 'customer' | 'supplier' | 'both';

export interface Partner {
  id: string;
  name: string;
  role: PartnerRole;
  contactPerson?: string; // Pessoa física de contato
  document?: string; // CPF/CNPJ
  email?: string;
  phone?: string;
  zipCode?: string;
  street?: string;
  streetNumber?: string;
  city?: string;
  state?: string;
  country?: string;
  lat?: number;
  lng?: number;
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetItem {
  id: string;
  month: string; // YYYY-MM
  categoryId: string;
  costCenterId?: string | null;
  targetCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClosedMonth {
  month: string; // YYYY-MM (primary key)
  closedBy: string;
  closedAt: string;
}

export interface SlaPolicy {
  criticalHours: number;
  highHours: number;
  mediumHours: number;
  lowHours: number;
  updatedBy?: string;
  updatedAt?: string;
}

export type PayrollTaxRegime = 'simples_anexo_1_3' | 'simples_anexo_4_presumido' | 'custom';

export type DocumentTemplateKind =
  | 'proposal'
  | 'purchase_order'
  | 'payslip'
  | 'accountant_package'
  | 'audit_report'
  | 'logistics_romaneio'
  | 'business_doc';

export interface DocumentTemplate {
  kind: DocumentTemplateKind;
  headerTitle: string;
  accentColor: string;
  introText: string;
  footerNotes: string;
  showLogo: boolean;
  showSignatureBlock: boolean;
}

export interface FinanceSettings {
  id: string; // 'default'
  emergencyReserveMonths: number;
  monthlySalesTargetCents?: number;
  crmStalledDays?: number;
  defaultContractAdjustmentIndex?: 'IPCA' | 'IGP-M' | 'INPC' | 'Fixo';
  commercialTargetMarginPct?: number;
  logisticsMaintWarnKm?: number;
  logisticsMaintWarnDays?: number;
  logisticsFuelDropPct?: number;
  logisticsDocWarnDays?: number;
  logisticsCorrectiveBenchmarkCents?: number;
  enableDriverChecklistPortal?: boolean;
  purchaseApprovalLimitCents?: number;
  stockCoverageAlertDays?: number;
  payrollTaxRegime?: PayrollTaxRegime;
  payrollInssPatronalPct?: number;
  payrollFgtsPct?: number;
  fiscalRegime?: 'simples_comercio' | 'simples_servicos' | 'simples_iva_fora' | 'lucro_presumido';
  cbsRatePct?: number;
  ibsRatePct?: number;
  accountantName?: string;
  accountantEmail?: string;
  accountantWhatsApp?: string;
  companyName?: string;
  companyDocument?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyLogoDataUrl?: string;
  documentTemplates?: Partial<Record<DocumentTemplateKind, DocumentTemplate>>;
  inactivityTimeoutMinutes?: number;
  slaPolicy?: SlaPolicy;
  updatedAt: string;
}

export interface OfxRule {
  id: string;
  keyword: string; // substring case-insensitive na descrição do OFX
  type: 'income' | 'expense' | 'both';
  categoryId: string;
  partnerId?: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CatalogItemType = 'service' | 'contract' | 'product';

export type CatalogRecurringFrequency =
  | 'diaria'
  | 'semanal'
  | 'quinzenal'
  | 'mensal'
  | 'trimestral'
  | 'semestral';

export interface MarketPricePoint {
  date: string; // YYYY-MM-DD
  avgPriceCents: number;
  source: 'mercadolivre';
}

export interface CatalogItem {
  id: string;
  name: string;
  type: CatalogItemType;
  recurringFrequency?: CatalogRecurringFrequency;
  sku?: string;
  priceCents: number;
  costCents: number;
  supplierId?: string | null;
  productUrl?: string;
  deliveryDays?: number;
  freightCents?: number;
  paymentType?: 'cash' | 'installments';
  installmentsCount?: number;
  discountType?: 'value' | 'percent';
  discountCents?: number;
  paymentDiscountPercent?: number;
  trackStock: boolean;
  stockQty: number;
  minStockQty: number;
  description?: string;
  marketPriceHistory?: MarketPricePoint[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DealStage =
  | 'lead'
  | 'contact'
  | 'meeting'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost';

export type LeadSource =
  | 'indicacao'
  | 'trafego_pago'
  | 'prospeccao_ativa'
  | 'site'
  | 'outro';

export type LossReason = 'preco' | 'concorrente' | 'timing' | 'sem_resposta' | 'outro';

export interface ProposalLineItem {
  id: string;
  catalogItemId?: string | null;
  name: string;
  type: CatalogItemType;
  quantity: number;
  unitPriceCents: number;
}

export type LeadTemperature = 'cold' | 'warm' | 'hot';

export type DealContactOutcome = 'sucesso' | 'falha' | 'reagendar';

export interface DealContactAttempt {
  id: string;
  dateTime: string; // YYYY-MM-DDTHH:mm
  outcome: DealContactOutcome;
  notes?: string;
  actor: string;
}

export type DealSentiment = 'ruim' | 'ok' | 'bom' | 'otimo';

export interface DealDiagnosis {
  firstImpressions?: string; // max 500 chars
  attentionPoints?: string; // max 1000 chars
  sentiment?: DealSentiment;
  mainPain?: string;
  decisionMakerIdentified?: boolean;
  urgency?: 'baixa' | 'media' | 'alta';
  estimatedBudgetCents?: number;
  currentCompetitor?: string;
}

export interface Deal {
  id: string;
  code?: string;
  title: string;
  partnerId?: string | null;
  contractId?: string | null;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  ownerName?: string;
  ownerEmail?: string;
  temperature?: LeadTemperature;
  stage: DealStage;
  source: LeadSource;
  lossReason?: LossReason;
  lossNotes?: string;
  futureReopenDate?: string; // YYYY-MM-DD (3-6 meses)
  contactAttempts?: DealContactAttempt[];
  diagnosis?: DealDiagnosis;
  items: ProposalLineItem[];
  discountCents: number;
  paymentType: 'cash' | 'installments' | 'recurring';
  installmentsCount: number;
  recurringMonths: number;
  commissionPercent: number;
  nextFollowUpDate?: string; // YYYY-MM-DD
  nextFollowUpChannel?: 'whatsapp' | 'ligacao' | 'email' | 'reuniao';
  validUntil?: string; // YYYY-MM-DD
  notes?: string;
  convertedToFinanceAt?: string;
  wonAt?: string;
  lostAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DealActivity {
  id: string;
  dealId: string;
  channel: 'whatsapp' | 'ligacao' | 'email' | 'reuniao' | 'nota';
  summary: string;
  createdBy?: string;
  createdAt: string;
}

export interface MessageTemplate {
  id: string;
  name: string;
  channel: 'whatsapp' | 'email';
  body: string;
  createdAt: string;
  updatedAt: string;
}

export type ContractStatus = 'negotiating' | 'review' | 'active' | 'renewing' | 'cancelled';
export type ContractRecurrence = 'unica' | 'semanal' | 'mensal' | 'trimestral' | 'semestral';

export interface CustomerContract {
  id: string;
  code?: string;
  dealId?: string | null;
  partnerId: string;
  title: string;
  monthlyValueCents: number;
  recurrence?: ContractRecurrence;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  adjustmentIndex?: string; // IPCA, IGP-M, Fixo
  status: ContractStatus;
  churnReason?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type PurchaseOrderStatus =
  | 'quotation'
  | 'pending_approval'
  | 'approved'
  | 'ordered'
  | 'received'
  | 'cancelled';

export interface PurchaseQuote {
  id: string;
  supplierId?: string | null;
  supplierName: string;
  totalCents: number;
  freightCents?: number;
  deliveryDays: number;
  paymentTerms: string;
  selected: boolean;
}

export type MlDeliveryType = 'full' | 'flex' | 'envios' | 'retira';

export interface PurchaseItemProductQuote {
  id: string;
  code: string;
  storeName?: string;
  title?: string;
  url?: string;
  priceCents: number;
  freightCents?: number;
  deliveryDays?: number;
  source: 'mercadolivre' | 'web' | 'manual';
  selected?: boolean;
}

export interface PurchaseItemMarketStats {
  minCents: number;
  avgCents: number;
  maxCents: number;
  checkedAt: string;
}

export interface PurchaseOrderItem {
  id: string;
  catalogItemId?: string | null;
  name: string;
  quantity: number;
  unitCostCents: number;
  freightCents?: number;
  productUrl?: string;
  categoryId?: string | null;
  productQuotes?: PurchaseItemProductQuote[];
  marketStats?: PurchaseItemMarketStats;
  selectionReason?: string; // max 120 chars
  trackingCode?: string;
  estimatedDeliveryDate?: string; // YYYY-MM-DD
  mlDeliveryType?: MlDeliveryType;
  received?: boolean;
  receivedAt?: string;
  actualDeliveryDate?: string; // YYYY-MM-DD
  qualityRating?: number; // 1..5
  partialOrDivergent?: boolean;
  receiptNotes?: string; // max 120 chars
}

export interface PurchaseTrackingCode {
  id: string;
  code: string;
  carrier?: string;
  estimatedDeliveryDate: string; // YYYY-MM-DD
  notes?: string;
  addedAt: string;
}

export interface PurchaseOrderAuditEvent {
  id: string;
  step: PurchaseOrderStatus;
  action: string;
  actor: string;
  timestamp: string;
  details?: string;
}

export interface PurchasePayableAdjustment {
  adjustedTotalCents: number;
  who: string;
  how: string;
  reason: string; // max 120 chars
  adjustedAt: string;
}

export interface PurchaseOrder {
  id: string;
  code: string;
  title: string;
  supplierId?: string | null;
  supplierName?: string;
  status: PurchaseOrderStatus;
  postApprovalStage?: 'order_sent' | 'tracking' | 'receiving';
  sameTrackingForAll?: boolean;
  items: PurchaseOrderItem[];
  quotes: PurchaseQuote[];
  trackingCodes?: PurchaseTrackingCode[];
  auditTrail?: PurchaseOrderAuditEvent[];
  marketBenchmarkCents?: number;
  deliveryDays?: number;
  freightCents: number;
  discountCents: number;
  totalCents: number;
  paymentType: 'cash' | 'installments';
  installmentsCount: number;
  expectedDeliveryDate: string; // YYYY-MM-DD
  actualDeliveryDate?: string; // YYYY-MM-DD
  receivedAt?: string;
  settledAt?: string;
  settledBy?: string;
  invoiceNumber?: string;
  payableAdjustment?: PurchasePayableAdjustment;
  quotationExceptionReason?: string;
  convertedToFinanceAt?: string;
  qualityRating?: number; // 1..5
  partialReceipt?: boolean;
  receiptNotes?: string;
  costCenterId?: string | null;
  requisitionId?: string | null;
  notes?: string;
  createdBy?: string;
  sentToApprovalBy?: string;
  sentToApprovalAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type PurchaseRequisitionStatus = 'pending' | 'approved' | 'rejected' | 'converted';
export type PurchaseRequisitionUrgency = 'low' | 'medium' | 'high';

export interface PurchaseRequisition {
  id: string;
  code: string;
  title: string;
  catalogItemId?: string | null;
  quantity: number;
  urgency: PurchaseRequisitionUrgency;
  costCenterId?: string | null;
  requester: string;
  neededByDate: string; // YYYY-MM-DD
  justification?: string;
  status: PurchaseRequisitionStatus;
  purchaseOrderId?: string | null;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string; // max 120 chars
  createdAt: string;
  updatedAt: string;
}

export type WorkOrderStage = 'todo' | 'in_progress' | 'review' | 'done';

export interface WorkOrderTask {
  id: string;
  label: string;
  done: boolean;
}

export interface WorkOrder {
  id: string;
  code: string;
  title: string;
  dealId?: string | null;
  partnerId?: string | null;
  stage: WorkOrderStage;
  assignee?: string;
  dueDate: string; // YYYY-MM-DD
  budgetedCostCents: number;
  actualCostCents: number;
  loggedHours?: number;
  hourlyRateCents?: number;
  tasks: WorkOrderTask[];
  notes?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type EmploymentType = 'clt' | 'pj' | 'socio' | 'estagio';
export type TerminationCategory =
  | 'resignation'
  | 'performance'
  | 'cost_reduction'
  | 'contract_end'
  | 'other';

export interface Employee {
  id: string;
  name: string;
  email?: string;
  roleTitle: string;
  department?: string;
  managerName?: string;
  employmentType: EmploymentType;
  monthlyCompensationCents: number;
  benefitsCents?: number;
  transportVoucherCents?: number;
  dependentsCount?: number;
  commissionPercent?: number;
  costCenterId?: string | null;
  careerTrackId?: string | null;
  careerLevelOrder?: number;
  admissionDate: string; // YYYY-MM-DD
  terminationDate?: string; // YYYY-MM-DD
  terminationCategory?: TerminationCategory;
  terminationReason?: string;
  documentMasked?: string; // e.g. ***.902.123-**
  documentHash?: string; // SHA-256 hex
  pixKey?: string;
  driverCode?: string; // Ex.: MOT-01 (para portal de checklist sem login)
  cnhNumber?: string;
  cnhCategory?: string; // A, B, AB, C, D, E
  cnhExpiresAt?: string; // YYYY-MM-DD
  cnhEar?: boolean; // Exerce Atividade Remunerada
  schoolCourseExpiresAt?: string; // YYYY-MM-DD (Curso Transporte Escolar)
  passengerCourseExpiresAt?: string; // YYYY-MM-DD (Curso Transporte Coletivo)
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CareerLevel {
  order: number;
  name: string; // Ex.: Júnior I, Pleno, Sênior
  minRaisePercent: number; // % mínimo de aumento ao atingir este nível
  qualifications: string[];
}

export interface CareerTrack {
  id: string;
  name: string;
  department?: string;
  levels: CareerLevel[];
  createdAt: string;
  updatedAt: string;
}

export interface OneOnOneActionItem {
  id: string;
  label: string;
  done: boolean;
}

export interface OneOnOneMeeting {
  id: string;
  employeeId: string;
  conductorName: string;
  meetingDate: string; // YYYY-MM-DD
  moodScore: number; // 1..5
  agendaAndNotes: string;
  privateHrNotes?: string; // visível apenas para RH e Admin
  actionItems: OneOnOneActionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeCertification {
  id: string;
  employeeId: string;
  name: string;
  issuer: string;
  issuedAt: string; // YYYY-MM-DD
  expiresAt?: string; // YYYY-MM-DD
  credentialUrlOrCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SalaryAdjustment {
  id: string;
  employeeId: string;
  effectiveDate: string; // YYYY-MM-DD
  previousSalaryCents: number;
  newSalaryCents: number;
  raisePercent: number;
  reason: string;
  targetLevelName?: string;
  metMinimumRaise?: boolean;
  approvedBy?: string;
  createdAt: string;
}

export type PayrollRunStatus = 'draft' | 'closed';

export interface PayrollEntry {
  employeeId: string;
  employeeName: string;
  employmentType: EmploymentType;
  costCenterId?: string | null;
  baseSalaryCents: number;
  benefitsCents: number;
  commissionsCents: number;
  bonusOrOvertimeCents: number;
  discountsCents: number;
  employeeInssCents?: number;
  irrfCents?: number;
  vtDiscountCents?: number;
  dependentsCount?: number;
  transportVoucherCents?: number;
  netPayCents: number;
  fgtsCents: number;
  inssPatronalCents: number;
  provision13thAndVacationCents: number;
  totalCompanyCostCents: number;
}

export interface PayrollRun {
  id: string;
  month: string; // YYYY-MM
  status: PayrollRunStatus;
  entries: PayrollEntry[];
  totalNetPayCents: number;
  totalTaxesAndProvisionsCents: number;
  totalCompanyCostCents: number;
  generatedTransactionIds?: string[];
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type LeaveType = 'vacation' | 'medical' | 'day_off' | 'unpaid';
export type LeaveStatus = 'scheduled' | 'approved' | 'taken' | 'cancelled';

export interface LeaveRecord {
  id: string;
  employeeId: string;
  type: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  daysCount: number;
  status: LeaveStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type TaxObligationStatus = 'pending' | 'paid';

export interface TaxObligation {
  id: string;
  name: string; // DAS, ISS, FGTS, INSS, IRPJ
  competenceMonth: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD
  amountCents: number;
  status: TaxObligationStatus;
  transactionId?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplianceDocument {
  id: string;
  title: string; // Certificado Digital A1, Alvará, Contrato Social
  category: 'certificado' | 'alvara' | 'contrato' | 'certidao' | 'outro';
  expiresAt?: string; // YYYY-MM-DD
  fileName?: string;
  fileDataUrl?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type FiscalInvoiceType = 'nfe' | 'nfse' | 'nfce';
export type FiscalInvoiceDirection = 'issued' | 'received';
export type FiscalInvoiceStatus = 'authorized' | 'cancelled';

export interface FiscalInvoice {
  id: string;
  type: FiscalInvoiceType;
  direction: FiscalInvoiceDirection;
  status: FiscalInvoiceStatus;
  number: string;
  series?: string;
  accessKey?: string; // 44 dígitos
  partnerId?: string | null;
  partnerName: string;
  competenceMonth: string; // YYYY-MM
  issueDate: string; // YYYY-MM-DD
  grossAmountCents: number;
  issRetainedCents: number;
  irrfRetainedCents: number;
  csrfRetainedCents: number;
  cbsCents?: number;
  ibsCents?: number;
  isCents?: number;
  fileName?: string;
  fileDataUrl?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type TicketPriority = 'low' | 'medium' | 'high' | 'critical';
export type TicketStatus = 'open' | 'in_progress' | 'waiting_customer' | 'resolved';

export interface InlineImage {
  id: string;
  name: string;
  dataUrl: string;
}

export interface TicketComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface TicketStatusEntry {
  status: TicketStatus;
  enteredAt: string; // ISO datetime
  exitedAt?: string; // ISO datetime
}

export interface SupportTicket {
  id: string;
  code: string;
  title: string;
  partnerId: string;
  workOrderId?: string | null;
  linkedArticleId?: string | null;
  category: 'duvida' | 'problema' | 'solicitacao' | 'campo';
  priority: TicketPriority;
  status: TicketStatus;
  statusHistory?: TicketStatusEntry[];
  assignee?: string;
  slaDueAt: string; // ISO datetime or YYYY-MM-DDTHH:mm
  slaHoursApplied?: number;
  resolvedAt?: string;
  csatScore?: number; // 1-5
  description?: string;
  images?: InlineImage[];
  comments?: TicketComment[];
  createdAt: string;
  updatedAt: string;
}

export interface NpsSurvey {
  id: string;
  partnerId: string;
  score: number; // 0-10
  comment?: string;
  respondedAt: string; // YYYY-MM-DD
  createdAt: string;
}

export interface OnboardingChecklist {
  id: string;
  partnerId: string;
  title: string;
  assignee?: string;
  hoursSpent?: number;
  steps: WorkOrderTask[];
  startDate: string; // YYYY-MM-DD
  targetDate: string; // YYYY-MM-DD
  status: 'active' | 'completed';
  createdAt: string;
  updatedAt: string;
}

export interface FieldVisit {
  id: string;
  partnerId: string;
  workOrderId?: string | null;
  title: string;
  visitDate: string; // YYYY-MM-DD
  durationHours?: number;
  assignee?: string;
  status: 'scheduled' | 'done' | 'cancelled';
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: 'sop' | 'faq' | 'implantacao' | 'suporte';
  content: string;
  images?: InlineImage[];
  viewCount?: number;
  lastViewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type BoletoStatus = 'pending' | 'approved' | 'paid' | 'suspicious';

export interface BoletoRecord {
  id: string;
  digitableLine: string;
  bankCode: string;
  bankName: string;
  issuerName: string;
  issuerDocument?: string;
  dueDate: string; // YYYY-MM-DD
  amountCents: number;
  status: BoletoStatus;
  transactionId?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type VehicleType =
  | 'carro'
  | 'van'
  | 'micro_onibus'
  | 'onibus'
  | 'caminhao'
  | 'moto'
  | 'utilitario';
export type VehicleFuelType = 'flex' | 'gasolina' | 'etanol' | 'diesel' | 'eletrico';
export type VehicleStatus = 'available' | 'in_route' | 'maintenance' | 'inactive';

export interface Vehicle {
  id: string;
  code: string; // VEI-1
  plate: string; // ABC1D23
  model: string;
  brand?: string;
  year?: number;
  type: VehicleType;
  fuelType: VehicleFuelType;
  odometerKm: number;
  passengerCapacity?: number;
  status: VehicleStatus;
  costCenterId?: string | null;
  crlvExpiresAt?: string; // YYYY-MM-DD
  ipvaExpiresAt?: string; // YYYY-MM-DD
  insuranceExpiresAt?: string; // YYYY-MM-DD
  insuranceCompany?: string;
  schoolInspectionExpiresAt?: string; // YYYY-MM-DD (Vistoria semestral escolar)
  tachographExpiresAt?: string; // YYYY-MM-DD (Aferição INMETRO)
  anttLicenseExpiresAt?: string; // YYYY-MM-DD (Fretamento ANTT/EMTU)
  appInsuranceExpiresAt?: string; // YYYY-MM-DD (Seguro APP Passageiros)
  notes?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenancePlan {
  id: string;
  vehicleId: string;
  title: string;
  intervalKm?: number;
  intervalDays?: number;
  lastDoneKm?: number;
  lastDoneDate?: string; // YYYY-MM-DD
  estimatedCostCents?: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MaintenanceKind = 'preventive' | 'corrective';
export type MaintenanceStatus = 'predicted' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export interface VehicleMaintenance {
  id: string;
  code: string; // MAN-1
  vehicleId: string;
  planId?: string | null;
  checklistId?: string | null;
  kind: MaintenanceKind;
  status: MaintenanceStatus;
  title: string;
  description?: string;
  scheduledDate?: string; // YYYY-MM-DD
  completedDate?: string; // YYYY-MM-DD
  odometerKm?: number;
  workshopName?: string;
  costCents: number;
  transactionId?: string | null;
  requisitionId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ChecklistItemStatus = 'ok' | 'attention' | 'defect';

export interface VehicleChecklistItem {
  key: string;
  label: string;
  group: string;
  critical: boolean;
  status: ChecklistItemStatus;
  notes?: string;
}

export interface VehicleChecklist {
  id: string;
  vehicleId: string;
  plate: string;
  driverEmployeeId?: string | null;
  driverCode?: string;
  driverName: string;
  odometerKm: number;
  source: 'portal' | 'internal';
  items: VehicleChecklistItem[];
  overallStatus: 'approved' | 'attention' | 'blocked';
  notes?: string;
  generatedMaintenanceId?: string | null;
  createdAt: string;
}

export type RoutePurpose =
  | 'entrega'
  | 'visita_tecnica'
  | 'coleta'
  | 'administrativo'
  | 'escolar'
  | 'excursao_fretamento';
export type RouteStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';

export interface RoutePassenger {
  id: string;
  name: string;
  document?: string;
  seatNumber?: string;
  isMinor?: boolean;
  guardianName?: string;
  guardianPhone?: string;
  specialNotes?: string;
  feeCents?: number;
  paymentStatus?: 'pending' | 'paid' | 'overdue';
  transactionId?: string | null;
  boardedOutbound?: boolean;
  disembarkedOutbound?: boolean;
  boardedReturn?: boolean;
  disembarkedReturn?: boolean;
}

export interface VehicleRoute {
  id: string;
  code: string; // ROT-1
  vehicleId: string;
  driverEmployeeId?: string | null;
  driverName: string;
  monitorName?: string;
  isRecurringTemplate?: boolean;
  templateRouteId?: string | null;
  checklistId?: string | null;
  origin: string;
  destination: string;
  purpose: RoutePurpose;
  passengers?: RoutePassenger[];
  workOrderId?: string | null;
  fieldVisitId?: string | null;
  partnerId?: string | null;
  status: RouteStatus;
  startOdometerKm: number;
  endOdometerKm?: number;
  distanceKm?: number;
  startedAt: string;
  endedAt?: string;
  adminOverrideReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FuelLog {
  id: string;
  vehicleId: string;
  driverEmployeeId?: string | null;
  driverName?: string;
  date: string; // YYYY-MM-DD
  odometerKm: number;
  liters: number;
  totalCostCents: number;
  fuelType: VehicleFuelType;
  stationName?: string;
  fullTank: boolean;
  transactionId?: string | null;
  createdAt: string;
}

export type TrafficFineStatus = 'pending' | 'paid' | 'appealing';

export interface TrafficFine {
  id: string;
  vehicleId: string;
  driverEmployeeId?: string | null;
  driverName?: string;
  routeId?: string | null;
  infractionDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  description: string;
  points: number;
  amountCents: number;
  status: TrafficFineStatus;
  transactionId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type DocumentAreaId =
  | 'comercial'
  | 'financeiro'
  | 'pessoas'
  | 'logistica'
  | 'operacoes'
  | 'compras'
  | 'fiscal'
  | 'geral';

export interface BusinessDocumentTemplate {
  id: string;
  code: string; // DOC-01
  area: DocumentAreaId;
  title: string;
  description: string;
  body: string;
  isSystemDefault?: boolean;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IssuedBusinessDocument {
  id: string;
  templateId: string;
  templateCode: string;
  templateTitle: string;
  area: DocumentAreaId;
  recipientName: string;
  recipientDocument?: string;
  renderedBody: string;
  issuedBy: string;
  issuedAt: string;
}
