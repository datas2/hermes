import { describe, expect, it } from 'vitest';
import { filterBootstrapDataForUser } from './dataRoutes.js';
import type { SessionUser } from './auth.js';

describe('dataRoutes server-side RBAC/ReBAC', () => {
  const sampleTables: Record<string, unknown[]> = {
    employees: [
      { id: 'e1', name: 'Carlos', email: 'carlos@hermes.com', monthlyCompensationCents: 400000, pixKey: '123', active: true },
      { id: 'e2', name: 'Ana', email: 'ana@hermes.com', monthlyCompensationCents: 500000, pixKey: '456', active: true }
    ],
    oneOnOnes: [
      { id: 'm1', employeeId: 'e1', agendaAndNotes: 'Bom trabalho', privateHrNotes: 'Segredo RH' },
      { id: 'm2', employeeId: 'e2', agendaAndNotes: 'Outra pessoa', privateHrNotes: 'Privado' }
    ],
    payrollRuns: [{ id: 'run1', month: '2026-12' }],
    auditLogs: [{ id: 'log1', action: 'LOGIN' }],
    accessPolicies: [
      { subjectType: 'user', subjectKey: 'carlos@hermes.com', role: 'comercial', allowedModules: ['commercial'], active: true }
    ]
  };

  it('strips sensitive HR, payroll, and audit data for non-admin/non-hr active employee', () => {
    const carlos: SessionUser = {
      email: 'carlos@hermes.com',
      name: 'Carlos',
      role: 'comercial',
      exp: Date.now() + 60000
    };

    const res = filterBootstrapDataForUser(sampleTables, carlos);
    expect(res.revoked).toBe(false);
    expect(res.tables.payrollRuns).toEqual([]);
    expect(res.tables.auditLogs).toEqual([]);
    expect(res.tables.oneOnOnes).toHaveLength(1);
    expect((res.tables.oneOnOnes[0] as Record<string, unknown>).privateHrNotes).toBeUndefined();
    const ana = (res.tables.employees as Record<string, unknown>[]).find((e) => e.id === 'e2')!;
    expect(ana.pixKey).toBeUndefined();
    expect(ana.monthlyCompensationCents).toBeUndefined();
  });

  it('blocks revoked users on bootstrap', () => {
    const revokedUser: SessionUser = {
      email: 'revoked@hermes.com',
      name: 'Revoked',
      role: 'comercial',
      exp: Date.now() + 60000
    };
    const tables = {
      ...sampleTables,
      accessPolicies: [
        { subjectType: 'user', subjectKey: 'revoked@hermes.com', role: 'comercial', allowedModules: [], active: false }
      ]
    };
    expect(filterBootstrapDataForUser(tables, revokedUser).revoked).toBe(true);
  });
});
