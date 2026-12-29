import React, { useMemo, useState } from 'react';
import {
  Copy,
  FileCheck2,
  FileText,
  History,
  Pencil,
  Plus,
  Printer,
  Search
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import { resolveEffectiveAccess } from '../lib/accessControl';
import {
  DOCUMENT_AREA_LABELS,
  mergeDocumentTemplates,
  renderBusinessDocumentBody,
  resolveAllowedDocumentAreas
} from '../lib/businessDocuments';
import { logAuditEvent } from '../lib/auditLogger';
import { buildFormattedDocumentHtml, openFormattedPdfWindow } from '../lib/pdfDocument';
import { formatDateBR, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import type { BusinessDocumentTemplate, DocumentAreaId } from '../types/finance';

export function DocumentsPage() {
  const { user } = useAuth();
  const {
    accessPolicies,
    employees,
    partners,
    vehicles,
    financeSettings,
    businessDocumentTemplates,
    issuedBusinessDocuments
  } = useFinanceData();

  const today = todayISO();
  const isAdmin = user?.role === 'admin';

  const effectiveAccess = useMemo(
    () => resolveEffectiveAccess(user, accessPolicies, employees),
    [user, accessPolicies, employees]
  );

  const allowedAreas = useMemo(
    () =>
      isAdmin
        ? (Object.keys(DOCUMENT_AREA_LABELS) as DocumentAreaId[])
        : resolveAllowedDocumentAreas(effectiveAccess.allowedModules),
    [isAdmin, effectiveAccess.allowedModules]
  );

  const allTemplates = useMemo(
    () => mergeDocumentTemplates(businessDocumentTemplates),
    [businessDocumentTemplates]
  );

  const visibleTemplates = useMemo(
    () => allTemplates.filter((t) => allowedAreas.includes(t.area)),
    [allTemplates, allowedAreas]
  );

  const [subTab, setSubTab] = useState<'templates' | 'history'>('templates');
  const [selectedArea, setSelectedArea] = useState<DocumentAreaId | 'all'>('all');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal: Use / Pre-fill & Emit
  const [usingTemplate, setUsingTemplate] = useState<BusinessDocumentTemplate | null>(null);
  const [selectedPartnerId, setSelectedPartnerId] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [customRecipientName, setCustomRecipientName] = useState('');
  const [customRecipientDoc, setCustomRecipientDoc] = useState('');
  const [draftBody, setDraftBody] = useState('');

  // Modal: Admin Edit / Create Master Template
  const [editingTemplate, setEditingTemplate] = useState<BusinessDocumentTemplate | null>(null);
  const [createMasterOpen, setCreateMasterOpen] = useState(false);
  const [mCode, setMCode] = useState('');
  const [mArea, setMArea] = useState<DocumentAreaId>('comercial');
  const [mTitle, setMTitle] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mBody, setMBody] = useState('');

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleTemplates.filter((t) => {
      if (selectedArea !== 'all' && t.area !== selectedArea) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [visibleTemplates, selectedArea, search]);

  const visibleHistory = useMemo(
    () => issuedBusinessDocuments.filter((h) => allowedAreas.includes(h.area)),
    [issuedBusinessDocuments, allowedAreas]
  );

  const recomputeDraft = (params: {
    template: BusinessDocumentTemplate;
    partnerId: string;
    employeeId: string;
    vehicleId: string;
    recName: string;
    recDoc: string;
  }) => {
    const partner = partners.find((p) => p.id === params.partnerId);
    const employee = employees.find((e) => e.id === params.employeeId);
    const vehicle = vehicles.find((v) => v.id === params.vehicleId);
    setDraftBody(
      renderBusinessDocumentBody({
        body: params.template.body,
        settings: financeSettings,
        partner,
        employee,
        vehicle,
        customRecipientName: params.recName,
        customRecipientDocument: params.recDoc,
        today
      })
    );
  };

  const openUseTemplate = (tpl: BusinessDocumentTemplate) => {
    setUsingTemplate(tpl);
    setSelectedPartnerId('');
    setSelectedEmployeeId('');
    setSelectedVehicleId('');
    setCustomRecipientName('');
    setCustomRecipientDoc('');
    recomputeDraft({
      template: tpl,
      partnerId: '',
      employeeId: '',
      vehicleId: '',
      recName: '',
      recDoc: ''
    });
  };

  const openEditMaster = (tpl: BusinessDocumentTemplate) => {
    setEditingTemplate(tpl);
    setCreateMasterOpen(false);
    setMCode(tpl.code);
    setMArea(tpl.area);
    setMTitle(tpl.title);
    setMDesc(tpl.description);
    setMBody(tpl.body);
  };

  const openNewMaster = () => {
    setEditingTemplate(null);
    setCreateMasterOpen(true);
    setMCode(`DOC-${allTemplates.length + 1}`);
    setMArea('comercial');
    setMTitle('');
    setMDesc('');
    setMBody(
      `TÍTULO DO DOCUMENTO\n\nEmpresa: {{empresa}} (CNPJ {{cnpj_empresa}})\nDestinatário: {{destinatario}} ({{documento_destinatario}})\nData: {{data}}\n\n[Escreva o conteúdo padrão aqui...]`
    );
  };

  const handleSaveMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !mTitle.trim() || !mBody.trim()) return;
    const now = new Date().toISOString();
    const id = editingTemplate?.id || crypto.randomUUID();
    await db.businessDocumentTemplates.put({
      id,
      code: mCode.trim() || 'DOC-CUSTOM',
      area: mArea,
      title: mTitle.trim(),
      description: mDesc.trim(),
      body: mBody,
      isSystemDefault: editingTemplate?.isSystemDefault,
      updatedBy: user?.name || user?.email,
      createdAt: editingTemplate?.createdAt || now,
      updatedAt: now
    });
    logAuditEvent({
      action: editingTemplate ? 'EDITAR_MODELO_DOCUMENTO' : 'CRIAR_MODELO_DOCUMENTO',
      target: `${mCode} — ${mTitle.trim()}`,
      details: `Área: ${DOCUMENT_AREA_LABELS[mArea]}`,
      category: 'system',
      severity: 'info'
    });
    setEditingTemplate(null);
    setCreateMasterOpen(false);
    setFeedback(`Modelo-mestre "${mTitle.trim()}" salvo.`);
  };

  const printFormattedText = (title: string, code: string, areaLabel: string, recipient: string, textBody: string) => {
    const paragraphs = textBody
      .split('\n')
      .map((line) => [line || ' ']);
    const html = buildFormattedDocumentHtml({
      settings: financeSettings,
      kind: 'business_doc',
      documentSubtitle: `${code} — ${title} (${areaLabel})`,
      metaPairs: [
        { label: 'Documento', value: title },
        { label: 'Área', value: areaLabel },
        { label: 'Destinatário', value: recipient },
        { label: 'Data', value: formatDateBR(today) }
      ],
      columns: ['Conteúdo do Documento'],
      rows: paragraphs,
      totals: [],
      vars: { cliente: recipient }
    });
    openFormattedPdfWindow(html);
  };

  const handleEmitAndPrint = async () => {
    if (!usingTemplate) return;
    const partner = partners.find((p) => p.id === selectedPartnerId);
    const employee = employees.find((e) => e.id === selectedEmployeeId);
    const recipientName =
      customRecipientName.trim() || partner?.name || employee?.name || 'Destinatário';
    const recipientDoc =
      customRecipientDoc.trim() || partner?.document || employee?.documentMasked;

    const now = new Date().toISOString();
    await db.issuedBusinessDocuments.put({
      id: crypto.randomUUID(),
      templateId: usingTemplate.id,
      templateCode: usingTemplate.code,
      templateTitle: usingTemplate.title,
      area: usingTemplate.area,
      recipientName,
      recipientDocument: recipientDoc,
      renderedBody: draftBody,
      issuedBy: user?.name || user?.email || 'Usuário',
      issuedAt: now
    });

    logAuditEvent({
      action: 'EMITIR_DOCUMENTO',
      target: `${usingTemplate.code} — ${usingTemplate.title}`,
      details: `Destinatário: ${recipientName}`,
      category: 'system',
      severity: 'info'
    });

    printFormattedText(
      usingTemplate.title,
      usingTemplate.code,
      DOCUMENT_AREA_LABELS[usingTemplate.area],
      recipientName,
      draftBody
    );
    setUsingTemplate(null);
    setFeedback(`Documento "${usingTemplate.title}" emitido e salvo no histórico.`);
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(draftBody);
      setFeedback('Texto do documento copiado para a área de transferência.');
    } catch {
      setFeedback('Não foi possível copiar automaticamente; selecione o texto no editor.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-primary-theme flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyan-400" />
            Central de Documentos &amp; Modelos (por Área + RBAC)
          </h2>
          <p className="text-base text-secondary-theme">
            Modelos prontos e pré-preenchidos com os dados da empresa, clientes, colaboradores e veículos.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openNewMaster}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
          >
            <Plus className="w-4 h-4" />
            Novo Modelo-Mestre
          </button>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-base text-emerald-300 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold text-emerald-400">
            ×
          </button>
        </div>
      )}

      {/* Sub-abas */}
      <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('templates')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
            subTab === 'templates'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          Modelos Disponíveis ({visibleTemplates.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-base font-semibold transition-colors ${
            subTab === 'history'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
          }`}
        >
          <History className="w-4 h-4" />
          Histórico de Emissões ({visibleHistory.length})
        </button>
      </div>

      {subTab === 'templates' && (
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedArea('all')}
                className={`px-3 py-1.5 rounded-xl text-base font-semibold ${
                  selectedArea === 'all'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'surface-elevated text-secondary-theme'
                }`}
              >
                Todas ({visibleTemplates.length})
              </button>
              {allowedAreas.map((areaId) => {
                const count = visibleTemplates.filter((t) => t.area === areaId).length;
                if (count === 0) return null;
                return (
                  <button
                    key={areaId}
                    type="button"
                    onClick={() => setSelectedArea(areaId)}
                    className={`px-3 py-1.5 rounded-xl text-base font-semibold ${
                      selectedArea === areaId
                        ? 'bg-cyan-500 text-slate-950'
                        : 'surface-elevated text-secondary-theme'
                    }`}
                  >
                    {DOCUMENT_AREA_LABELS[areaId]} ({count})
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-muted-theme absolute left-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar modelo..."
                className="w-full surface-elevated rounded-xl pl-9 pr-3 py-2 text-base text-primary-theme"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTemplates.map((tpl) => (
              <div key={tpl.id} className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-cyan-400">{tpl.code}</span>
                    <span className="px-2.5 py-0.5 rounded-lg surface-elevated text-secondary-theme text-base font-semibold">
                      {DOCUMENT_AREA_LABELS[tpl.area]}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-primary-theme">{tpl.title}</h3>
                  <p className="text-base text-secondary-theme">{tpl.description}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
                  <button
                    type="button"
                    onClick={() => openUseTemplate(tpl)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-3 py-2"
                  >
                    <Printer className="w-4 h-4" />
                    Pré-preencher &amp; PDF
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openEditMaster(tpl)}
                      title="Editar modelo-mestre (Admin)"
                      className="p-2.5 rounded-xl surface-elevated text-cyan-400 hover:text-cyan-300"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-primary-theme">
            Documentos Emitidos &amp; Auditados
          </h3>
          {visibleHistory.length === 0 ? (
            <p className="text-base text-muted-theme">Nenhum documento emitido ainda.</p>
          ) : (
            <div className="space-y-2.5">
              {visibleHistory.map((h) => (
                <div
                  key={h.id}
                  className="surface-elevated rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-base"
                >
                  <div>
                    <span className="font-mono font-bold text-cyan-400 mr-2">{h.templateCode}</span>
                    <span className="font-semibold text-primary-theme">{h.templateTitle}</span>
                    <p className="text-secondary-theme">
                      Destinatário: <strong>{h.recipientName}</strong> • Área:{' '}
                      {DOCUMENT_AREA_LABELS[h.area]} • Emitido por {h.issuedBy} em{' '}
                      {formatDateBR(h.issuedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      printFormattedText(
                        h.templateTitle,
                        h.templateCode,
                        DOCUMENT_AREA_LABELS[h.area],
                        h.recipientName,
                        h.renderedBody
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-card text-cyan-400 font-semibold"
                  >
                    <Printer className="w-4 h-4" />
                    Reimprimir PDF
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Pré-preencher e Emitir Documento */}
      <Modal
        open={Boolean(usingTemplate)}
        onClose={() => setUsingTemplate(null)}
        title={`${usingTemplate?.code || ''} — ${usingTemplate?.title || ''}`}
        maxWidthClass="max-w-4xl"
      >
        {usingTemplate && (
          <div className="space-y-4 text-base">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">
                  Auto-preencher Cliente / Fornecedor
                </label>
                <select
                  value={selectedPartnerId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setSelectedPartnerId(pid);
                    recomputeDraft({
                      template: usingTemplate,
                      partnerId: pid,
                      employeeId: selectedEmployeeId,
                      vehicleId: selectedVehicleId,
                      recName: customRecipientName,
                      recDoc: customRecipientDoc
                    });
                  }}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="">— Opcional —</option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-secondary-theme mb-1">
                  Auto-preencher Colaborador
                </label>
                <select
                  value={selectedEmployeeId}
                  onChange={(e) => {
                    const eid = e.target.value;
                    setSelectedEmployeeId(eid);
                    recomputeDraft({
                      template: usingTemplate,
                      partnerId: selectedPartnerId,
                      employeeId: eid,
                      vehicleId: selectedVehicleId,
                      recName: customRecipientName,
                      recDoc: customRecipientDoc
                    });
                  }}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="">— Opcional —</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-secondary-theme mb-1">Auto-preencher Veículo</label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => {
                    const vid = e.target.value;
                    setSelectedVehicleId(vid);
                    recomputeDraft({
                      template: usingTemplate,
                      partnerId: selectedPartnerId,
                      employeeId: selectedEmployeeId,
                      vehicleId: vid,
                      recName: customRecipientName,
                      recDoc: customRecipientDoc
                    });
                  }}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="">— Opcional —</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.plate} — {v.model}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-secondary-theme mb-1">
                  Sobrescrever Nome do Destinatário (Opcional)
                </label>
                <input
                  type="text"
                  value={customRecipientName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomRecipientName(val);
                    recomputeDraft({
                      template: usingTemplate,
                      partnerId: selectedPartnerId,
                      employeeId: selectedEmployeeId,
                      vehicleId: selectedVehicleId,
                      recName: val,
                      recDoc: customRecipientDoc
                    });
                  }}
                  placeholder="Ex.: Maria Silva"
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">
                  Sobrescrever CPF / CNPJ (Opcional)
                </label>
                <input
                  type="text"
                  value={customRecipientDoc}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomRecipientDoc(val);
                    recomputeDraft({
                      template: usingTemplate,
                      partnerId: selectedPartnerId,
                      employeeId: selectedEmployeeId,
                      vehicleId: selectedVehicleId,
                      recName: customRecipientName,
                      recDoc: val
                    });
                  }}
                  placeholder="000.000.000-00"
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">
                Texto Pré-Editável (ajuste valores ou cláusulas antes de emitir)
              </label>
              <textarea
                rows={12}
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme font-mono text-base leading-relaxed"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleCopyText()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl surface-elevated text-cyan-400 font-semibold"
              >
                <Copy className="w-4 h-4" />
                Copiar Texto
              </button>
              <button
                type="button"
                onClick={() => setUsingTemplate(null)}
                className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={() => void handleEmitAndPrint()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                <Printer className="w-4 h-4" />
                Emitir &amp; Gerar PDF Timbrado
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: Admin Criar / Editar Modelo-Mestre */}
      <Modal
        open={Boolean(editingTemplate) || createMasterOpen}
        onClose={() => {
          setEditingTemplate(null);
          setCreateMasterOpen(false);
        }}
        title={editingTemplate ? `Editar Modelo-Mestre (${editingTemplate.code})` : 'Novo Modelo-Mestre'}
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={(e) => void handleSaveMaster(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Código *</label>
              <input
                required
                type="text"
                value={mCode}
                onChange={(e) => setMCode(e.target.value.toUpperCase())}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme font-mono"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Área (RBAC) *</label>
              <select
                value={mArea}
                onChange={(e) => setMArea(e.target.value as DocumentAreaId)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                {(Object.keys(DOCUMENT_AREA_LABELS) as DocumentAreaId[]).map((a) => (
                  <option key={a} value={a}>
                    {DOCUMENT_AREA_LABELS[a]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Título *</label>
              <input
                required
                type="text"
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">Descrição</label>
            <input
              type="text"
              value={mDesc}
              onChange={(e) => setMDesc(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">
              Texto Padrão (variáveis: {'{{empresa}}'}, {'{{cnpj_empresa}}'}, {'{{destinatario}}'},{' '}
              {'{{documento_destinatario}}'}, {'{{placa}}'}, {'{{data}}'})
            </label>
            <textarea
              required
              rows={12}
              value={mBody}
              onChange={(e) => setMBody(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3.5 py-2.5 text-primary-theme font-mono text-base"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingTemplate(null);
                setCreateMasterOpen(false);
              }}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Salvar Modelo-Mestre
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
