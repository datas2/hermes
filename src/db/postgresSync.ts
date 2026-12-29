import { db } from './database';
import { runWithAuditSuppressed } from '../lib/auditLogger';

const SYNCED_TABLES = [
  'accounts',
  'creditCards',
  'categories',
  'costCenters',
  'transactions',
  'ofxImports',
  'snapshots',
  'partners',
  'budgets',
  'closedMonths',
  'financeSettings',
  'ofxRules',
  'catalogItems',
  'deals',
  'dealActivities',
  'messageTemplates',
  'contracts',
  'purchaseOrders',
  'workOrders',
  'employees',
  'taxObligations',
  'complianceDocs',
  'tickets',
  'npsSurveys',
  'onboardings',
  'fieldVisits',
  'knowledgeArticles',
  'purchaseRequisitions',
  'payrollRuns',
  'leaveRecords',
  'careerTracks',
  'oneOnOnes',
  'certifications',
  'salaryAdjustments',
  'fiscalInvoices',
  'accessPolicies',
  'auditLogs',
  'boletos',
  'vehicles',
  'maintenancePlans',
  'vehicleMaintenances',
  'vehicleChecklists',
  'vehicleRoutes',
  'fuelLogs',
  'trafficFines',
  'businessDocumentTemplates',
  'issuedBusinessDocuments'
] as const;

let syncHooksInstalled = false;
let postgresModeActive = false;
let hydrating = false;

async function sendSyncUpsert(table: string, record: Record<string, unknown>): Promise<void> {
  try {
    await fetch(`/api/db/${table}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(record)
    });
  } catch {
    // Em caso de falha momentânea de rede, o próximo boot ressincroniza
  }
}

async function sendSyncDelete(table: string, key: unknown): Promise<void> {
  try {
    await fetch(`/api/db/${table}/${encodeURIComponent(String(key))}`, {
      method: 'DELETE',
      credentials: 'include'
    });
  } catch {
    // Ignorar falha momentânea
  }
}

export function installPostgresSyncHooks(): void {
  if (syncHooksInstalled) return;
  syncHooksInstalled = true;

  for (const tableName of SYNCED_TABLES) {
    const tbl = (db as unknown as Record<string, {
      hook: (event: 'creating' | 'updating' | 'deleting', fn: (...args: unknown[]) => void) => void;
    }>)[tableName];
    if (!tbl) continue;

    tbl.hook('creating', (_primKey: unknown, obj: unknown) => {
      if (!postgresModeActive || hydrating || !obj) return;
      const copy = { ...(obj as Record<string, unknown>) };
      setTimeout(() => void sendSyncUpsert(tableName, copy), 0);
    });

    tbl.hook('updating', (modifications: unknown, _primKey: unknown, obj: unknown) => {
      if (!postgresModeActive || hydrating || !obj) return;
      const merged = {
        ...(obj as Record<string, unknown>),
        ...((modifications as Record<string, unknown>) || {})
      };
      setTimeout(() => void sendSyncUpsert(tableName, merged), 0);
    });

    tbl.hook('deleting', (primKey: unknown) => {
      if (!postgresModeActive || hydrating) return;
      setTimeout(() => void sendSyncDelete(tableName, primKey), 0);
    });
  }
}

export async function hydrateFromPostgres(): Promise<void> {
  installPostgresSyncHooks();
  postgresModeActive = true;
  hydrating = true;
  try {
    const res = await fetch('/api/db/bootstrap', { credentials: 'include' });
    if (!res.ok) return;
    const payload = (await res.json()) as { tables?: Record<string, unknown[]> };
    const tables = payload.tables || {};

    await runWithAuditSuppressed(async () => {
      for (const tableName of SYNCED_TABLES) {
        const tbl = (db as unknown as Record<string, {
          clear: () => Promise<void>;
          bulkPut: (items: unknown[]) => Promise<unknown>;
        }>)[tableName];
        if (!tbl) continue;
        const rows = tables[tableName] || [];
        await tbl.clear();
        if (rows.length > 0) {
          await tbl.bulkPut(rows);
        }
      }
    });
  } finally {
    hydrating = false;
  }
}

export function setDemoStorageMode(): void {
  postgresModeActive = false;
}
