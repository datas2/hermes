import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './database';

export function useFinanceData() {
  const accounts = useLiveQuery(() => db.accounts.toArray(), [], []);
  const creditCards = useLiveQuery(() => db.creditCards.toArray(), [], []);
  const categories = useLiveQuery(() => db.categories.toArray(), [], []);
  const costCenters = useLiveQuery(() => db.costCenters.toArray(), [], []);
  const transactions = useLiveQuery(
    () => db.transactions.orderBy('dueDate').reverse().toArray(),
    [],
    []
  );
  const snapshots = useLiveQuery(() => db.snapshots.orderBy('month').toArray(), [], []);
  const ofxImports = useLiveQuery(() => db.ofxImports.orderBy('createdAt').reverse().toArray(), [], []);
  const partners = useLiveQuery(() => db.partners.orderBy('name').toArray(), [], []);
  const budgets = useLiveQuery(() => db.budgets.toArray(), [], []);
  const closedMonths = useLiveQuery(() => db.closedMonths.toArray(), [], []);
  const financeSettings = useLiveQuery(() => db.financeSettings.get('default'), [], undefined);
  const ofxRules = useLiveQuery(() => db.ofxRules.toArray(), [], []);
  const catalogItems = useLiveQuery(() => db.catalogItems.orderBy('name').toArray(), [], []);
  const deals = useLiveQuery(() => db.deals.orderBy('updatedAt').reverse().toArray(), [], []);
  const dealActivities = useLiveQuery(
    () => db.dealActivities.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const messageTemplates = useLiveQuery(() => db.messageTemplates.toArray(), [], []);
  const contracts = useLiveQuery(() => db.contracts.orderBy('endDate').toArray(), [], []);
  const purchaseOrders = useLiveQuery(
    () => db.purchaseOrders.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const workOrders = useLiveQuery(() => db.workOrders.orderBy('dueDate').toArray(), [], []);
  const employees = useLiveQuery(() => db.employees.orderBy('name').toArray(), [], []);
  const taxObligations = useLiveQuery(() => db.taxObligations.orderBy('dueDate').toArray(), [], []);
  const complianceDocs = useLiveQuery(() => db.complianceDocs.orderBy('updatedAt').reverse().toArray(), [], []);
  const tickets = useLiveQuery(() => db.tickets.orderBy('createdAt').reverse().toArray(), [], []);
  const npsSurveys = useLiveQuery(() => db.npsSurveys.orderBy('respondedAt').reverse().toArray(), [], []);
  const onboardings = useLiveQuery(() => db.onboardings.orderBy('targetDate').toArray(), [], []);
  const fieldVisits = useLiveQuery(() => db.fieldVisits.orderBy('visitDate').toArray(), [], []);
  const knowledgeArticles = useLiveQuery(() => db.knowledgeArticles.orderBy('updatedAt').reverse().toArray(), [], []);
  const purchaseRequisitions = useLiveQuery(
    () => db.purchaseRequisitions.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const payrollRuns = useLiveQuery(
    () => db.payrollRuns.orderBy('month').reverse().toArray(),
    [],
    []
  );
  const leaveRecords = useLiveQuery(
    () => db.leaveRecords.orderBy('startDate').reverse().toArray(),
    [],
    []
  );
  const careerTracks = useLiveQuery(() => db.careerTracks.orderBy('name').toArray(), [], []);
  const oneOnOnes = useLiveQuery(
    () => db.oneOnOnes.orderBy('meetingDate').reverse().toArray(),
    [],
    []
  );
  const certifications = useLiveQuery(
    () => db.certifications.orderBy('updatedAt').reverse().toArray(),
    [],
    []
  );
  const salaryAdjustments = useLiveQuery(
    () => db.salaryAdjustments.orderBy('effectiveDate').reverse().toArray(),
    [],
    []
  );
  const fiscalInvoices = useLiveQuery(
    () => db.fiscalInvoices.orderBy('issueDate').reverse().toArray(),
    [],
    []
  );
  const accessPolicies = useLiveQuery(() => db.accessPolicies.toArray(), [], []);
  const auditLogs = useLiveQuery(
    () => db.auditLogs.orderBy('timestamp').reverse().toArray(),
    [],
    []
  );
  const boletos = useLiveQuery(() => db.boletos.orderBy('dueDate').toArray(), [], []);
  const vehicles = useLiveQuery(() => db.vehicles.orderBy('code').toArray(), [], []);
  const maintenancePlans = useLiveQuery(() => db.maintenancePlans.toArray(), [], []);
  const vehicleMaintenances = useLiveQuery(
    () => db.vehicleMaintenances.orderBy('updatedAt').reverse().toArray(),
    [],
    []
  );
  const vehicleChecklists = useLiveQuery(
    () => db.vehicleChecklists.orderBy('createdAt').reverse().toArray(),
    [],
    []
  );
  const vehicleRoutes = useLiveQuery(
    () => db.vehicleRoutes.orderBy('startedAt').reverse().toArray(),
    [],
    []
  );
  const fuelLogs = useLiveQuery(() => db.fuelLogs.orderBy('date').reverse().toArray(), [], []);
  const trafficFines = useLiveQuery(
    () => db.trafficFines.orderBy('dueDate').toArray(),
    [],
    []
  );
  const businessDocumentTemplates = useLiveQuery(
    () => db.businessDocumentTemplates.orderBy('code').toArray(),
    [],
    []
  );
  const issuedBusinessDocuments = useLiveQuery(
    () => db.issuedBusinessDocuments.orderBy('issuedAt').reverse().toArray(),
    [],
    []
  );

  return {
    accounts,
    creditCards,
    categories,
    costCenters,
    transactions,
    snapshots,
    ofxImports,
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
}
