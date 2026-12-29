import Dexie, { type Table } from 'dexie';
import type {
  AccessPolicy,
  Attachment,
  AuditLogEntry,
  BalanceSheetSnapshot,
  BankAccount,
  BoletoRecord,
  BudgetItem,
  BusinessDocumentTemplate,
  CareerTrack,
  CatalogItem,
  Category,
  ClosedMonth,
  ComplianceDocument,
  CostCenter,
  CreditCard,
  CustomerContract,
  Deal,
  DealActivity,
  Employee,
  EmployeeCertification,
  FieldVisit,
  FinanceSettings,
  FiscalInvoice,
  IssuedBusinessDocument,
  KnowledgeArticle,
  LeaveRecord,
  MaintenancePlan,
  MessageTemplate,
  NpsSurvey,
  OfxImport,
  OfxRule,
  OnboardingChecklist,
  OneOnOneMeeting,
  Partner,
  PayrollRun,
  PurchaseOrder,
  PurchaseRequisition,
  SalaryAdjustment,
  SupportTicket,
  TaxObligation,
  TrafficFine,
  Transaction,
  Vehicle,
  VehicleChecklist,
  VehicleMaintenance,
  VehicleRoute,
  WorkOrder,
  FuelLog
} from '../types/finance';

export class HermesDB extends Dexie {
  accounts!: Table<BankAccount, string>;
  creditCards!: Table<CreditCard, string>;
  categories!: Table<Category, string>;
  costCenters!: Table<CostCenter, string>;
  transactions!: Table<Transaction, string>;
  attachments!: Table<Attachment, string>;
  ofxImports!: Table<OfxImport, string>;
  snapshots!: Table<BalanceSheetSnapshot, string>;
  partners!: Table<Partner, string>;
  budgets!: Table<BudgetItem, string>;
  closedMonths!: Table<ClosedMonth, string>;
  financeSettings!: Table<FinanceSettings, string>;
  ofxRules!: Table<OfxRule, string>;
  catalogItems!: Table<CatalogItem, string>;
  deals!: Table<Deal, string>;
  dealActivities!: Table<DealActivity, string>;
  messageTemplates!: Table<MessageTemplate, string>;
  contracts!: Table<CustomerContract, string>;
  purchaseOrders!: Table<PurchaseOrder, string>;
  workOrders!: Table<WorkOrder, string>;
  employees!: Table<Employee, string>;
  taxObligations!: Table<TaxObligation, string>;
  complianceDocs!: Table<ComplianceDocument, string>;
  tickets!: Table<SupportTicket, string>;
  npsSurveys!: Table<NpsSurvey, string>;
  onboardings!: Table<OnboardingChecklist, string>;
  fieldVisits!: Table<FieldVisit, string>;
  knowledgeArticles!: Table<KnowledgeArticle, string>;
  purchaseRequisitions!: Table<PurchaseRequisition, string>;
  payrollRuns!: Table<PayrollRun, string>;
  leaveRecords!: Table<LeaveRecord, string>;
  careerTracks!: Table<CareerTrack, string>;
  oneOnOnes!: Table<OneOnOneMeeting, string>;
  certifications!: Table<EmployeeCertification, string>;
  salaryAdjustments!: Table<SalaryAdjustment, string>;
  fiscalInvoices!: Table<FiscalInvoice, string>;
  accessPolicies!: Table<AccessPolicy, string>;
  auditLogs!: Table<AuditLogEntry, string>;
  boletos!: Table<BoletoRecord, string>;
  vehicles!: Table<Vehicle, string>;
  maintenancePlans!: Table<MaintenancePlan, string>;
  vehicleMaintenances!: Table<VehicleMaintenance, string>;
  vehicleChecklists!: Table<VehicleChecklist, string>;
  vehicleRoutes!: Table<VehicleRoute, string>;
  fuelLogs!: Table<FuelLog, string>;
  trafficFines!: Table<TrafficFine, string>;
  businessDocumentTemplates!: Table<BusinessDocumentTemplate, string>;
  issuedBusinessDocuments!: Table<IssuedBusinessDocument, string>;

  constructor() {
    super('hermes_finance_db');
    this.version(1).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt'
    });
    this.version(2).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id'
    });
    this.version(3).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt'
    });
    this.version(4).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, updatedAt'
    });
    this.version(5).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt'
    });
    this.version(6).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, updatedAt'
    });
    this.version(7).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt'
    });
    this.version(8).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt'
    });
    this.version(9).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt'
    });
    this.version(10).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt'
    });
    this.version(11).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt'
    });
    this.version(12).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt'
    });
    this.version(13).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt',
      careerTracks: 'id, name, updatedAt',
      oneOnOnes: 'id, employeeId, meetingDate, updatedAt',
      certifications: 'id, employeeId, expiresAt, updatedAt',
      salaryAdjustments: 'id, employeeId, effectiveDate, createdAt'
    });
    this.version(14).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt',
      careerTracks: 'id, name, updatedAt',
      oneOnOnes: 'id, employeeId, meetingDate, updatedAt',
      certifications: 'id, employeeId, expiresAt, updatedAt',
      salaryAdjustments: 'id, employeeId, effectiveDate, createdAt',
      fiscalInvoices: 'id, type, direction, competenceMonth, issueDate, status, updatedAt'
    });
    this.version(15).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt',
      careerTracks: 'id, name, updatedAt',
      oneOnOnes: 'id, employeeId, meetingDate, updatedAt',
      certifications: 'id, employeeId, expiresAt, updatedAt',
      salaryAdjustments: 'id, employeeId, effectiveDate, createdAt',
      fiscalInvoices: 'id, type, direction, competenceMonth, issueDate, status, updatedAt',
      accessPolicies: 'id, subjectType, subjectKey, active, updatedAt',
      auditLogs: 'id, timestamp, actorEmail'
    });
    this.version(16).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt',
      careerTracks: 'id, name, updatedAt',
      oneOnOnes: 'id, employeeId, meetingDate, updatedAt',
      certifications: 'id, employeeId, expiresAt, updatedAt',
      salaryAdjustments: 'id, employeeId, effectiveDate, createdAt',
      fiscalInvoices: 'id, type, direction, competenceMonth, issueDate, status, updatedAt',
      accessPolicies: 'id, subjectType, subjectKey, active, updatedAt',
      auditLogs: 'id, timestamp, actorEmail',
      boletos: 'id, dueDate, status, updatedAt'
    });
    this.version(17).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt',
      careerTracks: 'id, name, updatedAt',
      oneOnOnes: 'id, employeeId, meetingDate, updatedAt',
      certifications: 'id, employeeId, expiresAt, updatedAt',
      salaryAdjustments: 'id, employeeId, effectiveDate, createdAt',
      fiscalInvoices: 'id, type, direction, competenceMonth, issueDate, status, updatedAt',
      accessPolicies: 'id, subjectType, subjectKey, active, updatedAt',
      auditLogs: 'id, timestamp, actorEmail',
      boletos: 'id, dueDate, status, updatedAt',
      vehicles: 'id, code, plate, status, active, updatedAt',
      maintenancePlans: 'id, vehicleId, active, updatedAt',
      vehicleMaintenances: 'id, code, vehicleId, status, kind, scheduledDate, createdAt, updatedAt',
      vehicleChecklists: 'id, vehicleId, plate, driverEmployeeId, overallStatus, createdAt',
      vehicleRoutes: 'id, code, vehicleId, driverEmployeeId, status, startedAt, updatedAt',
      fuelLogs: 'id, vehicleId, driverEmployeeId, date, createdAt',
      trafficFines: 'id, vehicleId, driverEmployeeId, status, dueDate, updatedAt'
    });
    this.version(18).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt',
      careerTracks: 'id, name, updatedAt',
      oneOnOnes: 'id, employeeId, meetingDate, updatedAt',
      certifications: 'id, employeeId, expiresAt, updatedAt',
      salaryAdjustments: 'id, employeeId, effectiveDate, createdAt',
      fiscalInvoices: 'id, type, direction, competenceMonth, issueDate, status, updatedAt',
      accessPolicies: 'id, subjectType, subjectKey, active, updatedAt',
      auditLogs: 'id, timestamp, actorEmail',
      boletos: 'id, dueDate, status, updatedAt',
      vehicles: 'id, code, plate, status, active, updatedAt',
      maintenancePlans: 'id, vehicleId, active, updatedAt',
      vehicleMaintenances: 'id, code, vehicleId, status, kind, scheduledDate, createdAt, updatedAt',
      vehicleChecklists: 'id, vehicleId, plate, driverEmployeeId, overallStatus, createdAt',
      vehicleRoutes: 'id, code, vehicleId, driverEmployeeId, status, startedAt, updatedAt',
      fuelLogs: 'id, vehicleId, driverEmployeeId, date, createdAt',
      trafficFines: 'id, vehicleId, driverEmployeeId, status, dueDate, updatedAt'
    });
    this.version(19).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt',
      careerTracks: 'id, name, updatedAt',
      oneOnOnes: 'id, employeeId, meetingDate, updatedAt',
      certifications: 'id, employeeId, expiresAt, updatedAt',
      salaryAdjustments: 'id, employeeId, effectiveDate, createdAt',
      fiscalInvoices: 'id, type, direction, competenceMonth, issueDate, status, updatedAt',
      accessPolicies: 'id, subjectType, subjectKey, active, updatedAt',
      auditLogs: 'id, timestamp, actorEmail',
      boletos: 'id, dueDate, status, updatedAt',
      vehicles: 'id, code, plate, status, active, updatedAt',
      maintenancePlans: 'id, vehicleId, active, updatedAt',
      vehicleMaintenances: 'id, code, vehicleId, status, kind, scheduledDate, createdAt, updatedAt',
      vehicleChecklists: 'id, vehicleId, plate, driverEmployeeId, overallStatus, createdAt',
      vehicleRoutes: 'id, code, vehicleId, driverEmployeeId, status, startedAt, updatedAt',
      fuelLogs: 'id, vehicleId, driverEmployeeId, date, createdAt',
      trafficFines: 'id, vehicleId, driverEmployeeId, status, dueDate, updatedAt',
      businessDocumentTemplates: 'id, code, area, updatedAt',
      issuedBusinessDocuments: 'id, templateId, area, issuedAt'
    });
    this.version(20).stores({
      accounts: 'id, name, type, active, updatedAt',
      creditCards: 'id, name, accountId, active, updatedAt',
      categories: 'id, name, dreGroup, type, active, updatedAt',
      costCenters: 'id, name, code, active, updatedAt',
      transactions:
        'id, type, status, competenceDate, dueDate, settledDate, accountId, destinationAccountId, creditCardId, invoiceMonth, categoryId, costCenterId, partnerId, installmentGroupId, recurrenceGroupId, ofxFitId, ofxImportId, updatedAt',
      attachments: 'id, transactionId, createdAt',
      ofxImports: 'id, accountId, createdAt',
      snapshots: 'id, &month, updatedAt',
      partners: 'id, name, role, document, active, updatedAt',
      budgets: 'id, month, categoryId, costCenterId, updatedAt',
      closedMonths: 'month, closedAt',
      financeSettings: 'id',
      ofxRules: 'id, keyword, active, updatedAt',
      catalogItems: 'id, name, type, active, updatedAt',
      deals: 'id, stage, partnerId, source, nextFollowUpDate, ownerName, temperature, updatedAt',
      dealActivities: 'id, dealId, createdAt',
      messageTemplates: 'id, name, channel',
      contracts: 'id, partnerId, status, endDate, updatedAt',
      purchaseOrders: 'id, code, supplierId, status, expectedDeliveryDate, createdAt, updatedAt',
      workOrders: 'id, code, stage, partnerId, dueDate, updatedAt',
      employees: 'id, name, employmentType, active, updatedAt',
      taxObligations: 'id, competenceMonth, dueDate, status, updatedAt',
      complianceDocs: 'id, category, expiresAt, updatedAt',
      tickets: 'id, code, partnerId, status, priority, slaDueAt, createdAt, updatedAt',
      npsSurveys: 'id, partnerId, respondedAt, createdAt',
      onboardings: 'id, partnerId, status, targetDate, updatedAt',
      fieldVisits: 'id, partnerId, visitDate, status, updatedAt',
      knowledgeArticles: 'id, category, title, updatedAt',
      purchaseRequisitions: 'id, status, neededByDate, createdAt, updatedAt',
      payrollRuns: 'id, &month, status, updatedAt',
      leaveRecords: 'id, employeeId, type, status, startDate, updatedAt',
      careerTracks: 'id, name, updatedAt',
      oneOnOnes: 'id, employeeId, meetingDate, updatedAt',
      certifications: 'id, employeeId, expiresAt, updatedAt',
      salaryAdjustments: 'id, employeeId, effectiveDate, createdAt',
      fiscalInvoices: 'id, type, direction, competenceMonth, issueDate, status, updatedAt',
      accessPolicies: 'id, subjectType, subjectKey, active, updatedAt',
      auditLogs: 'id, timestamp, actorEmail',
      boletos: 'id, dueDate, status, updatedAt',
      vehicles: 'id, code, plate, status, active, updatedAt',
      maintenancePlans: 'id, vehicleId, active, updatedAt',
      vehicleMaintenances: 'id, code, vehicleId, status, kind, scheduledDate, createdAt, updatedAt',
      vehicleChecklists: 'id, vehicleId, plate, driverEmployeeId, overallStatus, createdAt',
      vehicleRoutes: 'id, code, vehicleId, driverEmployeeId, status, startedAt, updatedAt',
      fuelLogs: 'id, vehicleId, driverEmployeeId, date, createdAt',
      trafficFines: 'id, vehicleId, driverEmployeeId, status, dueDate, updatedAt',
      businessDocumentTemplates: 'id, code, area, updatedAt',
      issuedBusinessDocuments: 'id, templateId, area, issuedAt'
    });
  }
}

export const db = new HermesDB();

let seedPromise: Promise<void> | null = null;

export async function ensureDefaultSeed(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const categoryCount = await db.categories.count();
    const now = new Date().toISOString();

    if (categoryCount === 0) {
      const defaultCategories: Category[] = [
        {
          id: 'cat-vendas-servicos',
          name: 'Venda de Produtos / Serviços',
          dreGroup: 'receita_bruta',
          type: 'income',
          color: '#10b981',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-recorrencia-mensal',
          name: 'Receita Recorrente / Contratos',
          dreGroup: 'receita_bruta',
          type: 'income',
          color: '#059669',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-impostos-vendas',
          name: 'Impostos sobre Faturamento (DAS/ISS/PIS/COFINS)',
          dreGroup: 'deducoes_impostos',
          type: 'expense',
          color: '#f59e0b',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-cmv-fornecedores',
          name: 'CMV / Fornecedores / Insumos',
          dreGroup: 'custos_variaveis',
          type: 'expense',
          color: '#f97316',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-comissoes-taxas',
          name: 'Comissões & Taxas de Gateway',
          dreGroup: 'custos_variaveis',
          type: 'expense',
          color: '#fb923c',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-folha-prolabore',
          name: 'Folha, Encargos & Pró-labore',
          dreGroup: 'despesas_operacionais',
          type: 'expense',
          color: '#ef4444',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-infra-software',
          name: 'Software, Cloud & Ferramentas',
          dreGroup: 'despesas_operacionais',
          type: 'expense',
          color: '#ec4899',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-marketing-vendas',
          name: 'Marketing & Aquisição',
          dreGroup: 'despesas_operacionais',
          type: 'expense',
          color: '#8b5cf6',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-aluguel-adm',
          name: 'Aluguel, Energia & Administrativo',
          dreGroup: 'despesas_operacionais',
          type: 'expense',
          color: '#6366f1',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-receitas-financeiras',
          name: 'Rendimentos & Juros Recebidos',
          dreGroup: 'resultado_financeiro',
          type: 'income',
          color: '#06b6d4',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-despesas-financeiras',
          name: 'Juros, Tarifas Bancárias & IOF',
          dreGroup: 'resultado_financeiro',
          type: 'expense',
          color: '#64748b',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-distribuicao-lucros',
          name: 'Distribuição de Lucros / Dividendos',
          dreGroup: 'investimentos_distribuicao',
          type: 'expense',
          color: '#14b8a6',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-capex-investimentos',
          name: 'Investimentos / Equipamentos (CAPEX)',
          dreGroup: 'investimentos_distribuicao',
          type: 'expense',
          color: '#0ea5e9',
          active: true,
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'cat-transferencia',
          name: 'Transferência entre Contas',
          dreGroup: 'transferencia',
          type: 'both',
          color: '#94a3b8',
          active: true,
          createdAt: now,
          updatedAt: now
        }
      ];
      await db.categories.bulkPut(defaultCategories);
    }

    const ccCount = await db.costCenters.count();
    if (ccCount === 0) {
      await db.costCenters.bulkPut([
        { id: 'cc-geral', name: 'Geral / Corporativo', code: '001', active: true, createdAt: now, updatedAt: now },
        { id: 'cc-comercial', name: 'Comercial & Vendas', code: '002', active: true, createdAt: now, updatedAt: now },
        { id: 'cc-operacoes', name: 'Operações & Entrega', code: '003', active: true, createdAt: now, updatedAt: now }
      ]);
    }

    const accCount = await db.accounts.count();
    if (accCount === 0) {
      await db.accounts.put({
        id: 'acc-principal',
        name: 'Conta Principal',
        bankName: 'Banco Principal',
        type: 'checking',
        initialBalanceCents: 0,
        active: true,
        createdAt: now,
        updatedAt: now
      });
    }

    const tplCount = await db.messageTemplates.count();
    if (tplCount === 0) {
      await db.messageTemplates.bulkPut([
        {
          id: 'tpl-1-contato',
          name: '1º Contato (Prospecção)',
          channel: 'whatsapp',
          body: 'Olá {{nome}}, tudo bem? Aqui é da nossa equipe. Vi a {{empresa}} e gostaria de conversar 5 minutinhos sobre como podemos ajudar vocês. Podemos falar esta semana?',
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'tpl-proposta',
          name: 'Envio de Proposta',
          channel: 'whatsapp',
          body: 'Olá {{nome}}! Conforme conversamos, segue a proposta *{{proposta}}* no valor de {{valor}}. Fico à disposição para ajustarmos qualquer detalhe!',
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'tpl-followup',
          name: 'Follow-up Pós-Proposta',
          channel: 'whatsapp',
          body: 'Oi {{nome}}, passando para saber se conseguiu analisar a proposta *{{proposta}}* para a {{empresa}}. Ficou alguma dúvida que eu possa esclarecer?',
          createdAt: now,
          updatedAt: now
        }
      ]);
    }
  })();
  return seedPromise;
}

interface SerializedAttachment {
  id: string;
  transactionId: string;
  fileName: string;
  mimeType: string;
  size: number;
  dataBase64: string;
  createdAt: string;
}

export interface HermesBackupPayload {
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19;
  exportedAt: string;
  accounts: BankAccount[];
  creditCards: CreditCard[];
  categories: Category[];
  costCenters: CostCenter[];
  transactions: Transaction[];
  attachments: SerializedAttachment[];
  ofxImports: OfxImport[];
  snapshots: BalanceSheetSnapshot[];
  partners?: Partner[];
  budgets?: BudgetItem[];
  closedMonths?: ClosedMonth[];
  financeSettings?: FinanceSettings;
  ofxRules?: OfxRule[];
  catalogItems?: CatalogItem[];
  deals?: Deal[];
  dealActivities?: DealActivity[];
  messageTemplates?: MessageTemplate[];
  contracts?: CustomerContract[];
  purchaseOrders?: PurchaseOrder[];
  workOrders?: WorkOrder[];
  employees?: Employee[];
  taxObligations?: TaxObligation[];
  complianceDocs?: ComplianceDocument[];
  tickets?: SupportTicket[];
  npsSurveys?: NpsSurvey[];
  onboardings?: OnboardingChecklist[];
  fieldVisits?: FieldVisit[];
  knowledgeArticles?: KnowledgeArticle[];
  purchaseRequisitions?: PurchaseRequisition[];
  payrollRuns?: PayrollRun[];
  vehicles?: Vehicle[];
  maintenancePlans?: MaintenancePlan[];
  vehicleMaintenances?: VehicleMaintenance[];
  vehicleChecklists?: VehicleChecklist[];
  vehicleRoutes?: VehicleRoute[];
  fuelLogs?: FuelLog[];
  trafficFines?: TrafficFine[];
  businessDocumentTemplates?: BusinessDocumentTemplate[];
  issuedBusinessDocuments?: IssuedBusinessDocument[];
  leaveRecords?: LeaveRecord[];
  careerTracks?: CareerTrack[];
  oneOnOnes?: OneOnOneMeeting[];
  certifications?: EmployeeCertification[];
  salaryAdjustments?: SalaryAdjustment[];
  fiscalInvoices?: FiscalInvoice[];
  accessPolicies?: AccessPolicy[];
  auditLogs?: AuditLogEntry[];
  boletos?: BoletoRecord[];
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string, mimeType: string): Blob {
  const parts = dataUrl.split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function exportBackupJson(): Promise<string> {
  const [
    accounts,
    creditCards,
    categories,
    costCenters,
    transactions,
    attachments,
    ofxImports,
    snapshots,
    partners,
    budgets,
    closedMonths,
    financeSettings,
    ofxRules,
    catalogItems,
    deals,
    dealActivities,
    messageTemplates,
    contracts,
    purchaseOrders,
    workOrders,
    employees,
    taxObligations,
    complianceDocs,
    tickets,
    npsSurveys,
    onboardings,
    fieldVisits,
    knowledgeArticles,
    purchaseRequisitions,
    payrollRuns,
    leaveRecords,
    careerTracks,
    oneOnOnes,
    certifications,
    salaryAdjustments,
    fiscalInvoices,
    accessPolicies,
    auditLogs,
    boletos,
    vehicles,
    maintenancePlans,
    vehicleMaintenances,
    vehicleChecklists,
    vehicleRoutes,
    fuelLogs,
    trafficFines,
    businessDocumentTemplates,
    issuedBusinessDocuments
  ] = await Promise.all([
    db.accounts.toArray(),
    db.creditCards.toArray(),
    db.categories.toArray(),
    db.costCenters.toArray(),
    db.transactions.toArray(),
    db.attachments.toArray(),
    db.ofxImports.toArray(),
    db.snapshots.toArray(),
    db.partners.toArray(),
    db.budgets.toArray(),
    db.closedMonths.toArray(),
    db.financeSettings.get('default'),
    db.ofxRules.toArray(),
    db.catalogItems.toArray(),
    db.deals.toArray(),
    db.dealActivities.toArray(),
    db.messageTemplates.toArray(),
    db.contracts.toArray(),
    db.purchaseOrders.toArray(),
    db.workOrders.toArray(),
    db.employees.toArray(),
    db.taxObligations.toArray(),
    db.complianceDocs.toArray(),
    db.tickets.toArray(),
    db.npsSurveys.toArray(),
    db.onboardings.toArray(),
    db.fieldVisits.toArray(),
    db.knowledgeArticles.toArray(),
    db.purchaseRequisitions.toArray(),
    db.payrollRuns.toArray(),
    db.leaveRecords.toArray(),
    db.careerTracks.toArray(),
    db.oneOnOnes.toArray(),
    db.certifications.toArray(),
    db.salaryAdjustments.toArray(),
    db.fiscalInvoices.toArray(),
    db.accessPolicies.toArray(),
    db.auditLogs.toArray(),
    db.boletos.toArray(),
    db.vehicles.toArray(),
    db.maintenancePlans.toArray(),
    db.vehicleMaintenances.toArray(),
    db.vehicleChecklists.toArray(),
    db.vehicleRoutes.toArray(),
    db.fuelLogs.toArray(),
    db.trafficFines.toArray(),
    db.businessDocumentTemplates.toArray(),
    db.issuedBusinessDocuments.toArray()
  ]);

  const serializedAttachments: SerializedAttachment[] = await Promise.all(
    attachments.map(async (att) => ({
      id: att.id,
      transactionId: att.transactionId,
      fileName: att.fileName,
      mimeType: att.mimeType,
      size: att.size,
      dataBase64: await blobToBase64(att.blob),
      createdAt: att.createdAt
    }))
  );

  const payload: HermesBackupPayload = {
    version: 19,
    exportedAt: new Date().toISOString(),
    accounts,
    creditCards,
    categories,
    costCenters,
    transactions,
    attachments: serializedAttachments,
    ofxImports,
    snapshots,
    partners,
    budgets,
    closedMonths,
    financeSettings,
    ofxRules,
    catalogItems,
    deals,
    dealActivities,
    messageTemplates,
    contracts,
    purchaseOrders,
    workOrders,
    employees,
    taxObligations,
    complianceDocs,
    tickets,
    npsSurveys,
    onboardings,
    fieldVisits,
    knowledgeArticles,
    purchaseRequisitions,
    payrollRuns,
    leaveRecords,
    careerTracks,
    oneOnOnes,
    certifications,
    salaryAdjustments,
    fiscalInvoices,
    accessPolicies,
    auditLogs,
    boletos,
    vehicles,
    maintenancePlans,
    vehicleMaintenances,
    vehicleChecklists,
    vehicleRoutes,
    fuelLogs,
    trafficFines,
    businessDocumentTemplates,
    issuedBusinessDocuments
  };

  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(jsonText: string): Promise<{ counts: Record<string, number> }> {
  const parsed = JSON.parse(jsonText) as HermesBackupPayload;
  if (
    !parsed ||
    ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].includes(parsed.version) ||
    !Array.isArray(parsed.transactions)
  ) {
    throw new Error('Arquivo de backup inválido ou incompatível.');
  }

  const restoredAttachments: Attachment[] = (parsed.attachments || []).map((att) => ({
    id: att.id,
    transactionId: att.transactionId,
    fileName: att.fileName,
    mimeType: att.mimeType,
    size: att.size,
    blob: dataUrlToBlob(att.dataBase64, att.mimeType),
    createdAt: att.createdAt
  }));

  await db.transaction(
    'rw',
    [
      db.accounts,
      db.creditCards,
      db.categories,
      db.costCenters,
      db.transactions,
      db.attachments,
      db.ofxImports,
      db.snapshots,
      db.partners,
      db.budgets,
      db.closedMonths,
      db.financeSettings,
      db.ofxRules,
      db.catalogItems,
      db.deals,
      db.dealActivities,
      db.messageTemplates,
      db.contracts,
      db.purchaseOrders,
      db.workOrders,
      db.employees,
      db.taxObligations,
      db.complianceDocs,
      db.tickets,
      db.npsSurveys,
      db.onboardings,
      db.fieldVisits,
      db.knowledgeArticles,
      db.purchaseRequisitions,
      db.payrollRuns,
      db.leaveRecords,
      db.careerTracks,
      db.oneOnOnes,
      db.certifications,
      db.salaryAdjustments,
      db.fiscalInvoices,
      db.accessPolicies,
      db.auditLogs,
      db.boletos,
      db.vehicles,
      db.maintenancePlans,
      db.vehicleMaintenances,
      db.vehicleChecklists,
      db.vehicleRoutes,
      db.fuelLogs,
      db.trafficFines,
      db.businessDocumentTemplates,
      db.issuedBusinessDocuments
    ],
    async () => {
      await Promise.all([
        db.accounts.clear(),
        db.creditCards.clear(),
        db.categories.clear(),
        db.costCenters.clear(),
        db.transactions.clear(),
        db.attachments.clear(),
        db.ofxImports.clear(),
        db.snapshots.clear(),
        db.partners.clear(),
        db.budgets.clear(),
        db.closedMonths.clear(),
        db.financeSettings.clear(),
        db.ofxRules.clear(),
        db.catalogItems.clear(),
        db.deals.clear(),
        db.dealActivities.clear(),
        db.messageTemplates.clear(),
        db.contracts.clear(),
        db.purchaseOrders.clear(),
        db.workOrders.clear(),
        db.employees.clear(),
        db.taxObligations.clear(),
        db.complianceDocs.clear(),
        db.tickets.clear(),
        db.npsSurveys.clear(),
        db.onboardings.clear(),
        db.fieldVisits.clear(),
        db.knowledgeArticles.clear(),
        db.purchaseRequisitions.clear(),
        db.payrollRuns.clear(),
        db.leaveRecords.clear(),
        db.careerTracks.clear(),
        db.oneOnOnes.clear(),
        db.certifications.clear(),
        db.salaryAdjustments.clear(),
        db.fiscalInvoices.clear(),
        db.accessPolicies.clear(),
        db.auditLogs.clear(),
        db.boletos.clear(),
        db.vehicles.clear(),
        db.maintenancePlans.clear(),
        db.vehicleMaintenances.clear(),
        db.vehicleChecklists.clear(),
        db.vehicleRoutes.clear(),
        db.fuelLogs.clear(),
        db.trafficFines.clear(),
        db.businessDocumentTemplates.clear(),
        db.issuedBusinessDocuments.clear()
      ]);

      if (parsed.accounts?.length) await db.accounts.bulkPut(parsed.accounts);
      if (parsed.creditCards?.length) await db.creditCards.bulkPut(parsed.creditCards);
      if (parsed.categories?.length) await db.categories.bulkPut(parsed.categories);
      if (parsed.costCenters?.length) await db.costCenters.bulkPut(parsed.costCenters);
      if (parsed.transactions?.length) await db.transactions.bulkPut(parsed.transactions);
      if (restoredAttachments.length) await db.attachments.bulkPut(restoredAttachments);
      if (parsed.ofxImports?.length) await db.ofxImports.bulkPut(parsed.ofxImports);
      if (parsed.snapshots?.length) await db.snapshots.bulkPut(parsed.snapshots);
      if (parsed.partners?.length) await db.partners.bulkPut(parsed.partners);
      if (parsed.budgets?.length) await db.budgets.bulkPut(parsed.budgets);
      if (parsed.closedMonths?.length) await db.closedMonths.bulkPut(parsed.closedMonths);
      if (parsed.financeSettings) await db.financeSettings.put(parsed.financeSettings);
      if (parsed.ofxRules?.length) await db.ofxRules.bulkPut(parsed.ofxRules);
      if (parsed.catalogItems?.length) await db.catalogItems.bulkPut(parsed.catalogItems);
      if (parsed.deals?.length) await db.deals.bulkPut(parsed.deals);
      if (parsed.dealActivities?.length) await db.dealActivities.bulkPut(parsed.dealActivities);
      if (parsed.messageTemplates?.length) await db.messageTemplates.bulkPut(parsed.messageTemplates);
      if (parsed.contracts?.length) await db.contracts.bulkPut(parsed.contracts);
      if (parsed.purchaseOrders?.length) await db.purchaseOrders.bulkPut(parsed.purchaseOrders);
      if (parsed.workOrders?.length) await db.workOrders.bulkPut(parsed.workOrders);
      if (parsed.employees?.length) await db.employees.bulkPut(parsed.employees);
      if (parsed.taxObligations?.length) await db.taxObligations.bulkPut(parsed.taxObligations);
      if (parsed.complianceDocs?.length) await db.complianceDocs.bulkPut(parsed.complianceDocs);
      if (parsed.tickets?.length) await db.tickets.bulkPut(parsed.tickets);
      if (parsed.npsSurveys?.length) await db.npsSurveys.bulkPut(parsed.npsSurveys);
      if (parsed.onboardings?.length) await db.onboardings.bulkPut(parsed.onboardings);
      if (parsed.fieldVisits?.length) await db.fieldVisits.bulkPut(parsed.fieldVisits);
      if (parsed.knowledgeArticles?.length) await db.knowledgeArticles.bulkPut(parsed.knowledgeArticles);
      if (parsed.purchaseRequisitions?.length) await db.purchaseRequisitions.bulkPut(parsed.purchaseRequisitions);
      if (parsed.payrollRuns?.length) await db.payrollRuns.bulkPut(parsed.payrollRuns);
      if (parsed.leaveRecords?.length) await db.leaveRecords.bulkPut(parsed.leaveRecords);
      if (parsed.careerTracks?.length) await db.careerTracks.bulkPut(parsed.careerTracks);
      if (parsed.oneOnOnes?.length) await db.oneOnOnes.bulkPut(parsed.oneOnOnes);
      if (parsed.certifications?.length) await db.certifications.bulkPut(parsed.certifications);
      if (parsed.salaryAdjustments?.length) await db.salaryAdjustments.bulkPut(parsed.salaryAdjustments);
      if (parsed.fiscalInvoices?.length) await db.fiscalInvoices.bulkPut(parsed.fiscalInvoices);
      if (parsed.vehicles?.length) await db.vehicles.bulkPut(parsed.vehicles);
      if (parsed.maintenancePlans?.length) await db.maintenancePlans.bulkPut(parsed.maintenancePlans);
      if (parsed.vehicleMaintenances?.length) await db.vehicleMaintenances.bulkPut(parsed.vehicleMaintenances);
      if (parsed.vehicleChecklists?.length) await db.vehicleChecklists.bulkPut(parsed.vehicleChecklists);
      if (parsed.vehicleRoutes?.length) await db.vehicleRoutes.bulkPut(parsed.vehicleRoutes);
      if (parsed.fuelLogs?.length) await db.fuelLogs.bulkPut(parsed.fuelLogs);
      if (parsed.trafficFines?.length) await db.trafficFines.bulkPut(parsed.trafficFines);
      if (parsed.businessDocumentTemplates?.length)
        await db.businessDocumentTemplates.bulkPut(parsed.businessDocumentTemplates);
      if (parsed.issuedBusinessDocuments?.length)
        await db.issuedBusinessDocuments.bulkPut(parsed.issuedBusinessDocuments);
      if (parsed.accessPolicies?.length) await db.accessPolicies.bulkPut(parsed.accessPolicies);
      if (parsed.auditLogs?.length) await db.auditLogs.bulkPut(parsed.auditLogs);
      if (parsed.boletos?.length) await db.boletos.bulkPut(parsed.boletos);
    }
  );

  return {
    counts: {
      accounts: parsed.accounts?.length || 0,
      transactions: parsed.transactions?.length || 0,
      snapshots: parsed.snapshots?.length || 0
    }
  };
}
