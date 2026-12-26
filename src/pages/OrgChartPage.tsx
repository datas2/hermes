import { useMemo, useState } from 'react';
import { Network, Users } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { buildOrgTree, type OrgTreeNode } from '../lib/peopleCareer';
import type { Employee } from '../types/finance';

function isDescendant(node: OrgTreeNode, targetId: string): boolean {
  for (const child of node.children) {
    if (child.employee.id === targetId || isDescendant(child, targetId)) return true;
  }
  return false;
}

function collectNodeById(nodes: OrgTreeNode[], id: string): OrgTreeNode | null {
  for (const n of nodes) {
    if (n.employee.id === id) return n;
    const found = collectNodeById(n.children, id);
    if (found) return found;
  }
  return null;
}

export function OrgChartPage() {
  const { employees } = useFinanceData();
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.active).sort((a, b) => a.name.localeCompare(b.name)),
    [employees]
  );

  const tree = useMemo(() => buildOrgTree(employees), [employees]);

  const handleChangeManager = async (emp: Employee, newManagerName: string) => {
    const clean = newManagerName.trim() || undefined;
    await db.employees.update(emp.id, {
      managerName: clean,
      updatedAt: new Date().toISOString()
    });
    setFeedback(
      clean
        ? `${emp.name} agora reporta para ${clean}.`
        : `${emp.name} movido para o topo da estrutura (Diretoria / Sem gestor).`
    );
  };

  const handleChangeDepartment = async (emp: Employee, newDepartment: string) => {
    const clean = newDepartment.trim() || undefined;
    if (clean === emp.department) return;
    await db.employees.update(emp.id, {
      department: clean,
      updatedAt: new Date().toISOString()
    });
    setFeedback(`Departamento de ${emp.name} atualizado.`);
  };

  const renderNode = (node: OrgTreeNode, depth = 0) => {
    const emp = node.employee;
    const selfSubtree = collectNodeById(tree, emp.id);
    const validManagers = activeEmployees.filter((candidate) => {
      if (candidate.id === emp.id) return false;
      if (selfSubtree && isDescendant(selfSubtree, candidate.id)) return false;
      return true;
    });

    return (
      <div key={emp.id} className="space-y-2">
        <div
          className={`surface-elevated rounded-2xl p-4 border ${
            depth === 0 ? 'border-emerald-500/40' : 'border-slate-700/60'
          }`}
          style={{ marginLeft: `${Math.min(depth, 5) * 28}px` }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-base">
                <span className="font-bold text-primary-theme">{emp.name}</span>
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 font-medium">
                  {emp.roleTitle}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-700/60 text-slate-300 uppercase">
                  {emp.employmentType}
                </span>
                {node.children.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-medium">
                    <Users className="w-3.5 h-3.5" />
                    {node.children.length} liderado(s)
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-base">
              <input
                type="text"
                defaultValue={emp.department || ''}
                onBlur={(e) => void handleChangeDepartment(emp, e.target.value)}
                placeholder="Área / Depto"
                className="w-40 surface-card rounded-xl px-3 py-1.5 text-primary-theme"
              />
              <select
                value={emp.managerName || ''}
                onChange={(e) => void handleChangeManager(emp, e.target.value)}
                className="surface-card rounded-xl px-3 py-1.5 text-primary-theme"
              >
                <option value="">Topo / Sem gestor</option>
                {validManagers.map((m) => (
                  <option key={m.id} value={m.name}>
                    Reporta a: {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {node.children.length > 0 && (
          <div className="space-y-2 border-l-2 border-emerald-500/30 ml-4 pl-2">
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Network className="w-5 h-5 text-emerald-400" />
          <div>
            <h2 className="text-lg font-semibold text-primary-theme">
              Organograma Editável da Empresa
            </h2>
            <p className="text-base text-secondary-theme">
              Altere o gestor direto (&ldquo;Reporta a&rdquo;) ou a área em qualquer card para reorganizar a hierarquia em tempo real.
            </p>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-xl surface-elevated text-base text-primary-theme font-semibold">
          {activeEmployees.length} colaborador(es) ativo(s)
        </span>
      </div>

      {feedback && (
        <div className="surface-card rounded-2xl p-4 border-emerald-500/30 text-base text-emerald-300 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-secondary-theme">
            Fechar
          </button>
        </div>
      )}

      <div className="surface-card rounded-2xl p-5 space-y-4">
        {tree.length === 0 ? (
          <p className="text-base text-secondary-theme text-center py-8">
            Nenhum colaborador ativo cadastrado para montar o organograma.
          </p>
        ) : (
          <div className="space-y-4">{tree.map((root) => renderNode(root, 0))}</div>
        )}
      </div>
    </div>
  );
}
