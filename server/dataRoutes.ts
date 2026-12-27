import type { FastifyInstance } from 'fastify';
import { getSessionUser, type SessionUser } from './auth.js';
import type { ServerConfig, UserRole } from './config.js';
import type { PgEntityStore } from './pgStore.js';

export const ALLOWED_TABLES = new Set([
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
  'boletos'
]);

interface StoredAccessPolicy {
  subjectType: 'role' | 'user';
  subjectKey: string;
  role: UserRole;
  allowedModules: string[];
  active: boolean;
}

interface StoredEmployee {
  id: string;
  email?: string;
  active?: boolean;
  [key: string]: unknown;
}

function getRecordId(table: string, record: Record<string, unknown>): string {
  if (table === 'closedMonths' && typeof record.month === 'string') return record.month;
  if (typeof record.id === 'string' && record.id) return record.id;
  throw new Error('Registro sem identificador (id ou month).');
}

export function filterBootstrapDataForUser(
  rawTables: Record<string, unknown[]>,
  user: SessionUser
): { revoked: boolean; tables: Record<string, unknown[]> } {
  const emailLower = user.email.trim().toLowerCase();
  const policies = (rawTables.accessPolicies || []) as StoredAccessPolicy[];
  const userPolicy = policies.find(
    (p) => p.subjectType === 'user' && p.subjectKey?.trim().toLowerCase() === emailLower
  );

  if (userPolicy && !userPolicy.active && user.role !== 'admin') {
    return { revoked: true, tables: {} };
  }

  const effectiveRole: UserRole = userPolicy?.role || user.role;
  const allowedModules = new Set<string>(userPolicy?.allowedModules || []);
  const isAdmin = effectiveRole === 'admin';
  const isHr = effectiveRole === 'rh';
  const isFin = effectiveRole === 'financeiro';

  const employees = (rawTables.employees || []) as StoredEmployee[];
  const selfEmployee = employees.find(
    (e) => e.active && e.email && e.email.trim().toLowerCase() === emailLower
  );

  const out: Record<string, unknown[]> = {};
  for (const table of ALLOWED_TABLES) {
    const rows = rawTables[table] || [];

    if (table === 'auditLogs') {
      out[table] = isAdmin || allowedModules.has('audit') ? rows : [];
      continue;
    }

    if (table === 'accessPolicies') {
      out[table] = isAdmin ? rows : userPolicy ? [userPolicy] : [];
      continue;
    }

    if (table === 'payrollRuns' || table === 'leaveRecords') {
      out[table] = isAdmin || isHr || isFin ? rows : [];
      continue;
    }

    if (table === 'salaryAdjustments' || table === 'certifications') {
      if (isAdmin || isHr) {
        out[table] = rows;
      } else if (selfEmployee) {
        out[table] = rows.filter(
          (r) => (r as Record<string, unknown>).employeeId === selfEmployee.id
        );
      } else {
        out[table] = [];
      }
      continue;
    }

    if (table === 'oneOnOnes') {
      if (isAdmin || isHr) {
        out[table] = rows;
      } else if (selfEmployee) {
        out[table] = rows
          .filter((r) => (r as Record<string, unknown>).employeeId === selfEmployee.id)
          .map((r) => {
            const copy = { ...(r as Record<string, unknown>) };
            delete copy.privateHrNotes;
            return copy;
          });
      } else {
        out[table] = [];
      }
      continue;
    }

    if (table === 'employees') {
      if (isAdmin || isHr || isFin) {
        out[table] = rows;
      } else {
        out[table] = rows.map((r) => {
          const emp = r as StoredEmployee;
          if (selfEmployee && emp.id === selfEmployee.id) return emp;
          return {
            id: emp.id,
            name: emp.name,
            email: emp.email,
            roleTitle: emp.roleTitle,
            department: emp.department,
            managerName: emp.managerName,
            active: emp.active
          };
        });
      }
      continue;
    }

    out[table] = rows;
  }

  return { revoked: false, tables: out };
}

export function registerDataRoutes(
  app: FastifyInstance,
  config: ServerConfig,
  store: PgEntityStore
): void {
  app.get('/api/db/bootstrap', async (req, reply) => {
    const user = getSessionUser(req, config.sessionSecret);
    if (!user) return reply.code(401).send({ error: 'Não autenticado' });

    const allTables = await store.getAllTables();
    const filtered = filterBootstrapDataForUser(allTables, user);
    if (filtered.revoked) {
      return reply.code(403).send({ error: 'Acesso revogado pelo administrador.' });
    }
    return { tables: filtered.tables };
  });

  app.put('/api/db/:table', async (req, reply) => {
    const user = getSessionUser(req, config.sessionSecret);
    if (!user) return reply.code(401).send({ error: 'Não autenticado' });

    const { table } = req.params as { table: string };
    if (!ALLOWED_TABLES.has(table)) {
      return reply.code(400).send({ error: 'Tabela inválida.' });
    }
    if (table === 'accessPolicies' && user.role !== 'admin') {
      return reply.code(403).send({ error: 'Apenas Admin pode alterar políticas de acesso.' });
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const id = getRecordId(table, body);
    await store.upsertRecord(table, id, body);
    return { ok: true, id };
  });

  app.post('/api/db/:table/bulk', async (req, reply) => {
    const user = getSessionUser(req, config.sessionSecret);
    if (!user) return reply.code(401).send({ error: 'Não autenticado' });

    const { table } = req.params as { table: string };
    if (!ALLOWED_TABLES.has(table)) {
      return reply.code(400).send({ error: 'Tabela inválida.' });
    }
    if (table === 'accessPolicies' && user.role !== 'admin') {
      return reply.code(403).send({ error: 'Apenas Admin pode alterar políticas de acesso.' });
    }

    const body = (req.body || {}) as { items?: Record<string, unknown>[] };
    const items = (body.items || []).map((rec) => ({
      id: getRecordId(table, rec),
      data: rec
    }));
    await store.bulkUpsertRecords(table, items);
    return { ok: true, count: items.length };
  });

  app.delete('/api/db/:table/:id', async (req, reply) => {
    const user = getSessionUser(req, config.sessionSecret);
    if (!user) return reply.code(401).send({ error: 'Não autenticado' });

    const { table, id } = req.params as { table: string; id: string };
    if (!ALLOWED_TABLES.has(table)) {
      return reply.code(400).send({ error: 'Tabela inválida.' });
    }
    if (table === 'auditLogs') {
      return reply.code(403).send({ error: 'Registros de auditoria são imutáveis.' });
    }
    if ((table === 'accessPolicies' || table === 'closedMonths') && user.role !== 'admin') {
      return reply.code(403).send({ error: 'Ação restrita ao Admin.' });
    }

    await store.deleteRecord(table, id);
    return { ok: true };
  });
}
