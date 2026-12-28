import React, { useMemo, useState } from 'react';
import {
  Bell,
  Copy,
  Download,
  FileText,
  Flame,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { useAuth } from '../contexts/AuthContext';
import {
  buildFormattedDocumentHtml,
  openFormattedPdfWindow
} from '../lib/pdfDocument';
import {
  buildCustomerAndContractForDeal,
  buildWhatsAppProposalUrl,
  computeProposalMargin,
  computeProposalTotals,
  computeStockDeductions,
  generateFinanceTransactionsFromDeal
} from '../lib/commercial';
import {
  parseLeadsCsv,
  renderMessageTemplate,
  suggestNextCadenceStep,
  type ParsedLeadRow
} from '../lib/commercialPlus';
import { downloadCsvBR, formatCentsForCsv } from '../lib/csvExport';
import { loadDemoData } from '../lib/demoSeed';
import { addDaysISO, addMonthsISO, formatBRL, formatDateBR, formatPercent, parseBRLInput, todayISO } from '../lib/format';
import { Modal } from '../components/Modal';
import { DealStageWorkflowModal } from '../components/DealStageWorkflowModal';
import type {
  CatalogItemType,
  Deal,
  DealActivity,
  DealStage,
  LeadSource,
  LeadTemperature,
  LossReason,
  ProposalLineItem
} from '../types/finance';

const ACTIVE_STAGES: Array<{ id: DealStage; label: string; color: string }> = [
  { id: 'lead', label: 'Lead / Prospecção', color: 'border-slate-600' },
  { id: 'contact', label: 'Contato Feito', color: 'border-cyan-500/40' },
  { id: 'meeting', label: 'Diagnóstico / Reunião', color: 'border-indigo-500/40' },
  { id: 'proposal', label: 'Proposta Enviada', color: 'border-amber-500/40' },
  { id: 'negotiation', label: 'Negociação', color: 'border-emerald-500/40' }
];

export function CrmPage() {
  const { user } = useAuth();
  const {
    deals,
    contracts,
    employees,
    partners,
    catalogItems,
    accounts,
    categories,
    dealActivities,
    messageTemplates,
    financeSettings
  } = useFinanceData();
  const today = todayISO();

  const nextProposalCode = useMemo(() => {
    let maxNum = 0;
    for (const d of deals) {
      const m = (d.code || '').match(/^PRO-(\d+)$/i);
      if (m) maxNum = Math.max(maxNum, Number(m[1]) || 0);
    }
    return `PRO-${maxNum + 1}`;
  }, [deals]);

  const loggedUserCommission = useMemo(() => {
    const emailLower = user?.email?.trim().toLowerCase();
    const emp = employees.find(
      (e) => e.active && emailLower && e.email?.trim().toLowerCase() === emailLower
    );
    return emp?.commissionPercent ?? 0;
  }, [employees, user?.email]);
  const [viewMode, setViewMode] = useState<'kanban' | 'won' | 'lost'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [tempFilter, setTempFilter] = useState<'all' | LeadTemperature>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | LeadSource>('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Deal form modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDealId, setEditingDealId] = useState<string | null>(null);
  const [workflowDealId, setWorkflowDealId] = useState<string | null>(null);
  const activeWorkflowDeal = useMemo(
    () => (workflowDealId ? deals.find((d) => d.id === workflowDealId) || null : null),
    [workflowDealId, deals]
  );
  const [dealCode, setDealCode] = useState('');
  const [title, setTitle] = useState('');
  const [partnerId, setPartnerId] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [temperature, setTemperature] = useState<LeadTemperature>('warm');
  const [stage, setStage] = useState<DealStage>('lead');
  const [source, setSource] = useState<LeadSource>('prospeccao_ativa');
  const [items, setItems] = useState<ProposalLineItem[]>([]);
  const [discountInput, setDiscountInput] = useState('0,00');
  const [paymentType, setPaymentType] = useState<'cash' | 'installments' | 'recurring'>('cash');
  const [installmentsCount, setInstallmentsCount] = useState(1);
  const [recurringMonths, setRecurringMonths] = useState(12);
  const [commissionPercent, setCommissionPercent] = useState(0);
  const [nextFollowUpDate, setNextFollowUpDate] = useState(today);
  const [nextFollowUpChannel, setNextFollowUpChannel] = useState<'whatsapp' | 'ligacao' | 'email' | 'reuniao'>('whatsapp');
  const [notes, setNotes] = useState('');

  // Quick line item builder
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [customItemQty, setCustomItemQty] = useState(1);
  const [customItemType, setCustomItemType] = useState<CatalogItemType>('service');

  // Proposal PDF Modal, Lost Modal, Timeline Modal & CSV Leads Modal
  const [proposalDeal, setProposalDeal] = useState<Deal | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [lostModalDeal, setLostModalDeal] = useState<Deal | null>(null);
  const [lossReason, setLossReason] = useState<LossReason>('preco');
  const [lossNotes, setLossNotes] = useState('');
  const [timelineDeal, setTimelineDeal] = useState<Deal | null>(null);
  const [activityChannel, setActivityChannel] = useState<DealActivity['channel']>('whatsapp');
  const [activitySummary, setActivitySummary] = useState('');
  const [scheduleCadence, setScheduleCadence] = useState(true);
  const [leadsModalOpen, setLeadsModalOpen] = useState(false);
  const [csvLeadRows, setCsvLeadRows] = useState<ParsedLeadRow[]>([]);
  const [csvLeadErrors, setCsvLeadErrors] = useState<string[]>([]);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplChannel, setTplChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [tplBody, setTplBody] = useState('');

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const ownerOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of deals) {
      if (d.ownerName?.trim()) set.add(d.ownerName.trim());
    }
    return Array.from(set).sort();
  }, [deals]);

  const filteredDeals = useMemo(() => {
    return deals.filter((d) => {
      if (tempFilter !== 'all' && (d.temperature || 'warm') !== tempFilter) return false;
      if (sourceFilter !== 'all' && d.source !== sourceFilter) return false;
      if (ownerFilter !== 'all' && (d.ownerName || '') !== ownerFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const pName = d.partnerId ? partnerMap.get(d.partnerId)?.name.toLowerCase() || '' : '';
        const cName = (d.contactName || '').toLowerCase();
        if (
          !d.title.toLowerCase().includes(q) &&
          !pName.includes(q) &&
          !cName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [deals, tempFilter, sourceFilter, ownerFilter, searchQuery, partnerMap]);

  const liveMargin = useMemo(
    () => computeProposalMargin(items, parseBRLInput(discountInput), catalogItems),
    [items, discountInput, catalogItems]
  );

  const dueFollowUps = useMemo(
    () =>
      deals
        .filter(
          (d) =>
            !['won', 'lost'].includes(d.stage) &&
            d.nextFollowUpDate &&
            d.nextFollowUpDate <= today
        )
        .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || '')),
    [deals, today]
  );

  const openNewDeal = () => {
    setEditingDealId(null);
    setDealCode(nextProposalCode);
    setTitle('');
    setPartnerId('');
    setContactName('');
    setContactPhone('');
    setContactEmail('');
    setOwnerName(user?.name || user?.email || '');
    setTemperature('warm');
    setStage('lead');
    setSource('prospeccao_ativa');
    setItems([]);
    setDiscountInput('0,00');
    setPaymentType('cash');
    setInstallmentsCount(1);
    setRecurringMonths(12);
    setCommissionPercent(loggedUserCommission);
    setNextFollowUpDate(today);
    setNextFollowUpChannel('whatsapp');
    setNotes('');
    setModalOpen(true);
  };

  const openEditDeal = (d: Deal) => {
    setEditingDealId(d.id);
    setDealCode(d.code || 'PRO-—');
    setTitle(d.title);
    setPartnerId(d.partnerId || '');
    setContactName(d.contactName || '');
    setContactPhone(d.contactPhone || '');
    setContactEmail(d.contactEmail || '');
    setOwnerName(d.ownerName || user?.name || user?.email || '');
    setTemperature(d.temperature || 'warm');
    setStage(d.stage);
    setSource(d.source);
    setItems(d.items);
    setDiscountInput((d.discountCents / 100).toFixed(2).replace('.', ','));
    setPaymentType(d.paymentType);
    setInstallmentsCount(d.installmentsCount);
    setRecurringMonths(d.recurringMonths);
    setCommissionPercent(d.commissionPercent);
    setNextFollowUpDate(d.nextFollowUpDate || '');
    setNextFollowUpChannel(d.nextFollowUpChannel || 'whatsapp');
    setNotes(d.notes || '');
    setModalOpen(true);
  };

  const handleAddLineItem = () => {
    if (selectedCatalogId) {
      const cat = catalogItems.find((c) => c.id === selectedCatalogId);
      if (!cat) return;
      setItems((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          catalogItemId: cat.id,
          name: cat.name,
          type: cat.type,
          quantity: Math.max(1, customItemQty),
          unitPriceCents: cat.priceCents
        }
      ]);
      setSelectedCatalogId('');
      setCustomItemQty(1);
      return;
    }

    const priceCents = parseBRLInput(customItemPrice);
    if (!customItemName.trim() || priceCents <= 0) return;
    setItems((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: customItemName.trim(),
        type: customItemType,
        quantity: Math.max(1, customItemQty),
        unitPriceCents: priceCents
      }
    ]);
    setCustomItemName('');
    setCustomItemPrice('');
    setCustomItemQty(1);
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!partnerId && !contactName.trim()) return;
    const now = new Date().toISOString();
    const existingDeal = editingDealId ? deals.find((d) => d.id === editingDealId) : undefined;
    const dealId = editingDealId || crypto.randomUUID();
    const immutableOwnerName =
      existingDeal?.ownerName || user?.name || user?.email || ownerName.trim() || undefined;
    const immutableOwnerEmail = existingDeal?.ownerEmail || user?.email;
    const immutableCommission = existingDeal ? existingDeal.commissionPercent : loggedUserCommission;

    const existingContract =
      (existingDeal?.contractId && contracts.find((c) => c.id === existingDeal.contractId)) ||
      contracts.find((c) => c.dealId === dealId);

    let finalPartnerId: string | null = partnerId || null;
    let finalContractId: string | undefined = existingDeal?.contractId || existingContract?.id;

    const payload: Omit<Deal, 'id' | 'createdAt'> = {
      code: existingDeal?.code || nextProposalCode,
      title: title.trim(),
      partnerId: finalPartnerId,
      contactName: contactName.trim() || undefined,
      contactPhone: contactPhone.trim() || undefined,
      contactEmail: contactEmail.trim() || undefined,
      ownerName: immutableOwnerName,
      ownerEmail: immutableOwnerEmail,
      temperature,
      stage,
      source,
      items,
      discountCents: parseBRLInput(discountInput),
      paymentType,
      installmentsCount,
      recurringMonths,
      commissionPercent: immutableCommission,
      nextFollowUpDate: nextFollowUpDate || undefined,
      nextFollowUpChannel,
      notes: notes.trim() || undefined,
      contractId: finalContractId,
      updatedAt: now
    };

    if (stage === 'proposal' && !existingContract) {
      const built = buildCustomerAndContractForDeal({
        deal: { id: dealId, ...payload },
        contracts,
        defaultAdjustmentIndex: financeSettings?.defaultContractAdjustmentIndex,
        now,
        today: todayISO()
      });
      if (built.partnerToCreate) {
        await db.partners.put(built.partnerToCreate);
      }
      await db.contracts.put(built.contract);
      finalPartnerId = built.partnerId;
      finalContractId = built.contract.id;
      payload.partnerId = finalPartnerId;
      payload.contractId = finalContractId;
    }

    if (editingDealId) {
      await db.deals.update(editingDealId, payload);
    } else {
      await db.deals.put({
        id: dealId,
        ...payload,
        createdAt: now
      });
    }
    setModalOpen(false);
  };

  const handleMarkWon = async (deal: Deal) => {
    const now = new Date().toISOString();
    let finalPartnerId = deal.partnerId || '';

    if (!finalPartnerId) {
      finalPartnerId = crypto.randomUUID();
      await db.partners.put({
        id: finalPartnerId,
        name: deal.contactName || deal.title,
        role: 'customer',
        contactPerson: deal.contactName,
        phone: deal.contactPhone,
        email: deal.contactEmail,
        active: true,
        createdAt: now,
        updatedAt: now
      });
    }

    const accountId = accounts[0]?.id || 'acc-principal';
    const generatedTxs = generateFinanceTransactionsFromDeal({
      deal,
      partnerId: finalPartnerId,
      accountId,
      categories,
      wonDate: today
    });

    const stockUpdates = computeStockDeductions(deal, catalogItems);
    const totals = computeProposalTotals(deal.items, deal.discountCents);

    await db.transaction(
      'rw',
      [db.deals, db.transactions, db.catalogItems, db.contracts, db.workOrders],
      async () => {
        if (generatedTxs.length > 0 && !deal.convertedToFinanceAt) {
          await db.transactions.bulkPut(generatedTxs);
        }
        for (const st of stockUpdates) {
          await db.catalogItems.update(st.id, { stockQty: st.newStockQty, updatedAt: now });
        }
        if (!deal.convertedToFinanceAt) {
          let maxCtr = 0;
          for (const c of contracts) {
            const m = (c.code || '').match(/^CTR-(\d+)$/i);
            if (m) maxCtr = Math.max(maxCtr, Number(m[1]) || 0);
          }
          const contractValue =
            totals.recurringMonthlyCents > 0
              ? totals.recurringMonthlyCents
              : totals.grandTotalCents;
          await db.contracts.put({
            id: crypto.randomUUID(),
            code: `CTR-${maxCtr + 1}`,
            dealId: deal.id,
            partnerId: finalPartnerId,
            title: deal.title,
            monthlyValueCents: contractValue,
            recurrence: deal.paymentType === 'recurring' ? 'mensal' : 'unica',
            startDate: today,
            endDate: addMonthsISO(today, Math.max(1, deal.recurringMonths || 12)),
            adjustmentIndex: 'IPCA',
            status: 'negotiating',
            createdAt: now,
            updatedAt: now
          });
        }
        const hasDeliveryItems = deal.items.some((i) => i.type === 'service' || i.type === 'contract');
        if (hasDeliveryItems && !deal.convertedToFinanceAt) {
          await db.workOrders.put({
            id: crypto.randomUUID(),
            code: `OS-${String(Date.now()).slice(-4)}`,
            title: `Entrega: ${deal.title}`,
            dealId: deal.id,
            partnerId: finalPartnerId,
            stage: 'todo',
            assignee: deal.ownerName,
            dueDate: addDaysISO(today, 15),
            budgetedCostCents: 0,
            actualCostCents: 0,
            tasks: deal.items.map((it) => ({
              id: crypto.randomUUID(),
              label: `${it.quantity}x ${it.name}`,
              done: false
            })),
            createdAt: now,
            updatedAt: now
          });
        }
        await db.deals.update(deal.id, {
          stage: 'won',
          partnerId: finalPartnerId,
          wonAt: today,
          convertedToFinanceAt: deal.convertedToFinanceAt || now,
          updatedAt: now
        });
      }
    );

    setFeedback(
      `Contrato ganho! "${deal.title}" movido para Contratos Ganhos e ${generatedTxs.length} lançamento(s) gerado(s) no Financeiro.`
    );
  };

  const handleLoseDealToFuture = async (deal: Deal, futureReopenDate: string) => {
    await db.deals.update(deal.id, {
      stage: 'lost',
      lostAt: today,
      futureReopenDate,
      lossReason: 'outro',
      lossNotes: 'Negociação cancelada — movida para Oportunidades Futuras',
      updatedAt: new Date().toISOString()
    });
    setWorkflowDealId(null);
    setFeedback(
      `Oportunidade "${deal.title}" movida para Oportunidades Futuras (retorno em ${formatDateBR(futureReopenDate)}).`
    );
  };

  const handleConfirmLost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lostModalDeal) return;
    await db.deals.update(lostModalDeal.id, {
      stage: 'lost',
      lossReason,
      lossNotes: lossNotes.trim() || undefined,
      lostAt: today,
      updatedAt: new Date().toISOString()
    });
    setLostModalDeal(null);
  };

  const handleCopyEmailSummary = async (deal: Deal) => {
    const totals = computeProposalTotals(deal.items, deal.discountCents);
    const lines = [
      `Proposta Comercial: ${deal.title}`,
      ...deal.items.map(
        (i) => `- ${i.quantity}x ${i.name}: ${formatBRL(i.unitPriceCents * i.quantity)}`
      ),
      totals.discountCents > 0 ? `Desconto: -${formatBRL(totals.discountCents)}` : '',
      totals.oneTimeNetCents > 0 ? `Total Pontual: ${formatBRL(totals.oneTimeNetCents)}` : '',
      totals.recurringMonthlyCents > 0
        ? `Mensalidade: ${formatBRL(totals.recurringMonthlyCents)}/mês (${deal.recurringMonths} meses)`
        : ''
    ]
      .filter(Boolean)
      .join('\n');
    await navigator.clipboard.writeText(lines);
    setFeedback('Resumo da proposta copiado para colar no email!');
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timelineDeal || !activitySummary.trim()) return;
    const now = new Date().toISOString();
    await db.dealActivities.put({
      id: crypto.randomUUID(),
      dealId: timelineDeal.id,
      channel: activityChannel,
      summary: activitySummary.trim(),
      createdBy: user?.name || user?.email,
      createdAt: now
    });
    if (scheduleCadence) {
      const nextStep = suggestNextCadenceStep(activityChannel, today);
      await db.deals.update(timelineDeal.id, {
        nextFollowUpDate: nextStep.nextDate,
        nextFollowUpChannel: nextStep.nextChannel,
        updatedAt: now
      });
    }
    setActivitySummary('');
  };

  const handleReactivateDeal = async (deal: Deal) => {
    await db.deals.update(deal.id, {
      stage: 'contact',
      lostAt: undefined,
      lossReason: undefined,
      lossNotes: undefined,
      nextFollowUpDate: today,
      updatedAt: new Date().toISOString()
    });
    setFeedback(`Oportunidade "${deal.title}" reativada para a etapa Contato Feito.`);
  };

  const handleLeadsCsvSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = parseLeadsCsv(text);
    setCsvLeadRows(res.rows);
    setCsvLeadErrors(res.errors);
    setLeadsModalOpen(true);
    e.target.value = '';
  };

  const handleConfirmLeadsImport = async () => {
    if (csvLeadRows.length === 0) return;
    const now = new Date().toISOString();
    await db.deals.bulkPut(
      csvLeadRows.map((r) => ({
        id: crypto.randomUUID(),
        title: r.title,
        contactName: r.contactName,
        contactPhone: r.contactPhone,
        contactEmail: r.contactEmail,
        ownerName: user?.name || undefined,
        ownerEmail: user?.email,
        temperature: r.temperature,
        stage: 'lead',
        source: r.source,
        items: [],
        discountCents: 0,
        paymentType: 'cash',
        installmentsCount: 1,
        recurringMonths: 12,
        commissionPercent: 0,
        nextFollowUpDate: today,
        nextFollowUpChannel: 'whatsapp',
        createdAt: now,
        updatedAt: now
      }))
    );
    setFeedback(`${csvLeadRows.length} lead(s) importado(s) para a coluna Lead / Prospecção!`);
    setLeadsModalOpen(false);
    setCsvLeadRows([]);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplBody.trim()) return;
    const now = new Date().toISOString();
    if (editingTplId) {
      await db.messageTemplates.update(editingTplId, {
        name: tplName.trim(),
        channel: tplChannel,
        body: tplBody.trim(),
        updatedAt: now
      });
    } else {
      await db.messageTemplates.put({
        id: crypto.randomUUID(),
        name: tplName.trim(),
        channel: tplChannel,
        body: tplBody.trim(),
        createdAt: now,
        updatedAt: now
      });
    }
    setEditingTplId(null);
    setTplName('');
    setTplBody('');
  };

  return (
    <div className="space-y-6">
      {deals.length === 0 && (
        <div className="surface-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 border-emerald-500/30 no-print">
          <div>
            <p className="text-base font-semibold text-primary-theme">
              Seu Funil Comercial está vazio — quer carregar dados de demonstração?
            </p>
            <p className="text-base text-secondary-theme">
              Popula oportunidades no Kanban, catálogo, contratos ativos e histórico em 1 clique.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDemoData()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
          >
            <Sparkles className="w-4 h-4" />
            Carregar Dados Demo
          </button>
        </div>
      )}

      {/* Follow-ups de Hoje / Atrasados */}
      {dueFollowUps.length > 0 && (
        <div className="surface-card rounded-2xl p-4 space-y-2.5 border-amber-500/30 no-print">
          <div className="flex items-center gap-2 text-base font-semibold text-amber-400">
            <Bell className="w-4 h-4" />
            Follow-ups de Hoje / Atrasados ({dueFollowUps.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {dueFollowUps.map((d) => {
              const p = d.partnerId ? partnerMap.get(d.partnerId) : undefined;
              return (
                <div
                  key={d.id}
                  className="surface-elevated rounded-xl px-3.5 py-2 flex items-center gap-3 text-base"
                >
                  <div>
                    <span className="font-semibold text-primary-theme">{d.title}</span>
                    <span className="text-muted-theme ml-2">
                      ({formatDateBR(d.nextFollowUpDate)} • {d.nextFollowUpChannel})
                    </span>
                  </div>
                  <a
                    href={buildWhatsAppProposalUrl(d, p)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-emerald-400 hover:underline font-medium inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp
                  </a>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {feedback && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center justify-between text-base text-emerald-300 no-print">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Fechar
          </button>
        </div>
      )}

      {/* Toolbar */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`px-4 py-2 rounded-xl text-base font-semibold ${
              viewMode === 'kanban'
                ? 'bg-emerald-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            Funil Kanban ({deals.filter((d) => !['won', 'lost'].includes(d.stage)).length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('won')}
            className={`px-4 py-2 rounded-xl text-base font-semibold ${
              viewMode === 'won'
                ? 'bg-emerald-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            Contratos Ganhos ({deals.filter((d) => d.stage === 'won').length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('lost')}
            className={`px-4 py-2 rounded-xl text-base font-semibold ${
              viewMode === 'lost'
                ? 'bg-amber-500 text-slate-950'
                : 'surface-elevated text-secondary-theme'
            }`}
          >
            Oportunidades Futuras ({deals.filter((d) => d.stage === 'lost').length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingTplId(null);
              setTplName('');
              setTplChannel('whatsapp');
              setTplBody('');
              setTemplatesModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-amber-400 font-semibold text-base px-3.5 py-2.5"
          >
            <MessageSquareText className="w-4 h-4" />
            Templates
          </button>
          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl surface-elevated text-cyan-400 font-semibold text-base px-3.5 py-2.5">
            <Upload className="w-4 h-4" />
            Importar Leads (CSV)
            <input
              type="file"
              accept=".csv,.txt"
              onChange={(e) => void handleLeadsCsvSelect(e)}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() =>
              downloadCsvBR(
                `hermes-comercial-negocios-${today}.csv`,
                ['Título', 'Cliente/Contato', 'Etapa', 'Temperatura', 'Responsável', 'Valor Total'],
                deals.map((d) => {
                  const p = d.partnerId ? partnerMap.get(d.partnerId) : undefined;
                  const totals = computeProposalTotals(d.items, d.discountCents);
                  return [
                    d.title,
                    p?.name || d.contactName || '',
                    d.stage,
                    d.temperature || 'warm',
                    d.ownerName || '',
                    formatCentsForCsv(totals.grandTotalCents)
                  ];
                })
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-emerald-400 font-semibold text-base px-3.5 py-2.5"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={openNewDeal}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
          >
            <Plus className="w-4 h-4" />
            Nova Oportunidade / Proposta
          </button>
        </div>
      </div>

      {/* Filtros Rápidos do Funil */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center gap-2.5 no-print">
        <div className="relative flex-1 min-w-52">
          <Search className="w-4 h-4 text-muted-theme absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar negócio ou cliente..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full surface-elevated rounded-xl pl-9 pr-3 py-2 text-base text-primary-theme"
          />
        </div>
        <select
          value={tempFilter}
          onChange={(e) => setTempFilter(e.target.value as 'all' | LeadTemperature)}
          className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
        >
          <option value="all">Todas temperaturas</option>
          <option value="hot">Quente</option>
          <option value="warm">Morno</option>
          <option value="cold">Frio</option>
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'all' | LeadSource)}
          className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
        >
          <option value="all">Todas origens</option>
          <option value="prospeccao_ativa">Prospecção Ativa</option>
          <option value="indicacao">Indicação</option>
          <option value="trafego_pago">Tráfego Pago</option>
          <option value="site">Site / Orgânico</option>
          <option value="outro">Outro</option>
        </select>
        {ownerOptions.length > 0 && (
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          >
            <option value="all">Todos vendedores</option>
            {ownerOptions.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Kanban Board */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
          {ACTIVE_STAGES.map((col) => {
            const colDeals = filteredDeals.filter((d) => d.stage === col.id);
            const colSum = colDeals.reduce(
              (s, d) => s + computeProposalTotals(d.items, d.discountCents).grandTotalCents,
              0
            );

            return (
              <div
                key={col.id}
                className={`surface-card rounded-2xl p-3.5 border-t-4 ${col.color} space-y-3`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold text-primary-theme">{col.label}</h4>
                    <span className="px-2 py-0.5 rounded-full surface-elevated text-secondary-theme text-base">
                      {colDeals.length}
                    </span>
                  </div>
                  <p className="text-base text-muted-theme">{formatBRL(colSum)}</p>
                </div>

                <div className="space-y-3">
                  {colDeals.map((d) => {
                    const p = d.partnerId ? partnerMap.get(d.partnerId) : undefined;
                    const totals = computeProposalTotals(d.items, d.discountCents);

                    return (
                      <div
                        key={d.id}
                        onClick={() => setWorkflowDealId(d.id)}
                        className="surface-elevated rounded-xl p-3.5 space-y-2 border border-theme hover:border-emerald-500/40 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          {d.code && (
                            <span className="text-sm font-mono font-bold text-cyan-400">
                              {d.code}
                            </span>
                          )}
                          <p className="font-semibold text-primary-theme truncate">{d.title}</p>
                          <p className="text-muted-theme truncate">
                            {p?.name || d.contactName || 'Lead sem nome'}
                            {p?.contactPerson ? ` • ${p.contactPerson}` : ''}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-base ${
                              d.temperature === 'hot'
                                ? 'bg-rose-500/15 text-rose-400'
                                : d.temperature === 'cold'
                                  ? 'bg-cyan-500/15 text-cyan-400'
                                  : 'bg-amber-500/15 text-amber-400'
                            }`}
                          >
                            <Flame className="w-3.5 h-3.5" />
                            {d.temperature === 'hot'
                              ? 'Quente'
                              : d.temperature === 'cold'
                                ? 'Frio'
                                : 'Morno'}
                          </span>
                          {d.ownerName && (
                            <span className="inline-flex items-center gap-1 text-muted-theme truncate">
                              <UserCheck className="w-3.5 h-3.5" />
                              {d.ownerName}
                            </span>
                          )}
                        </div>

                        <div className="text-base font-semibold text-emerald-400">
                          {totals.oneTimeNetCents > 0 && formatBRL(totals.oneTimeNetCents)}
                          {totals.oneTimeNetCents > 0 && totals.recurringMonthlyCents > 0 && ' + '}
                          {totals.recurringMonthlyCents > 0 &&
                            `${formatBRL(totals.recurringMonthlyCents)}/mês`}
                          {totals.grandTotalCents === 0 && (
                            <span className="text-muted-theme font-normal">Sem itens</span>
                          )}
                        </div>

                        {d.nextFollowUpDate && (
                          <p
                            className={`text-base ${
                              d.nextFollowUpDate <= today ? 'text-amber-400' : 'text-muted-theme'
                            }`}
                          >
                            Follow-up: {formatDateBR(d.nextFollowUpDate)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme uppercase text-muted-theme">
                <th className="py-3 px-4">Oportunidade</th>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4 text-right">Valor</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {filteredDeals
                .filter((d) => d.stage === viewMode)
                .map((d) => {
                  const p = d.partnerId ? partnerMap.get(d.partnerId) : undefined;
                  const totals = computeProposalTotals(d.items, d.discountCents);
                  return (
                    <tr key={d.id}>
                      <td className="py-3 px-4 font-medium text-primary-theme">
                        {d.code ? `${d.code} — ` : ''}
                        {d.title}
                        {d.stage === 'lost' && d.lossReason && (
                          <span className="block text-rose-400">Motivo: {d.lossReason}</span>
                        )}
                        {d.stage === 'lost' && d.futureReopenDate && (
                          <span
                            className={`block font-semibold ${
                              d.futureReopenDate <= today ? 'text-amber-400' : 'text-cyan-400'
                            }`}
                          >
                            Retorno previsto: {formatDateBR(d.futureReopenDate)}
                            {d.futureReopenDate <= today ? ' (Prazo atingido!)' : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">
                        {p?.name || d.contactName || '—'}
                      </td>
                      <td className="py-3 px-4 text-secondary-theme">
                        {formatDateBR(d.wonAt || d.lostAt || d.updatedAt)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-400">
                        {formatBRL(totals.grandTotalCents)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {d.stage === 'lost' && (
                          <button
                            type="button"
                            onClick={() => void handleReactivateDeal(d)}
                            className="p-1.5 text-emerald-400 mr-1"
                            title="Reativar negócio para o funil"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setProposalDeal(d)}
                          className="p-1.5 text-cyan-400 mr-1"
                          title="Ver Proposta"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void db.deals.delete(d.id)}
                          className="p-1.5 text-rose-400"
                          title="Excluir"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Deal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingDealId ? 'Editar Oportunidade / Proposta' : 'Nova Oportunidade / Proposta'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={(e) => void handleSaveDeal(e)} className="space-y-4 text-base">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Código da Proposta</label>
              <div className="w-full surface-elevated rounded-xl px-3 py-2 font-mono font-bold text-cyan-400">
                {editingDealId ? dealCode : nextProposalCode}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">Título da Oportunidade *</label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Implantação Sistema + Suporte Mensal"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Parceiro / Cliente</label>
              <select
                value={partnerId}
                onChange={(e) => setPartnerId(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Novo lead (informar contato abaixo)</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.contactPerson ? `(${p.contactPerson})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Origem do Lead</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as LeadSource)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="prospeccao_ativa">Prospecção Ativa</option>
                <option value="indicacao">Indicação</option>
                <option value="trafego_pago">Tráfego Pago</option>
                <option value="site">Site / Orgânico</option>
                <option value="outro">Outro</option>
              </select>
            </div>

            {!partnerId && (
              <>
                <div>
                  <label className="block text-secondary-theme mb-1">Nome do Contato / Lead *</label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
                <div>
                  <label className="block text-secondary-theme mb-1">WhatsApp / Telefone</label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="11999999999"
                    className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-secondary-theme mb-1">
                Vendedor Responsável (imutável)
              </label>
              <input
                type="text"
                readOnly
                value={ownerName}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-secondary-theme opacity-80 cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Temperatura do Lead</label>
              <select
                value={temperature}
                onChange={(e) => setTemperature(e.target.value as LeadTemperature)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="cold">Frio</option>
                <option value="warm">Morno</option>
                <option value="hot">Quente</option>
              </select>
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Próximo Follow-up</label>
              <input
                type="date"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>

            <div>
              <label className="block text-secondary-theme mb-1">Canal do Follow-up</label>
              <select
                value={nextFollowUpChannel}
                onChange={(e) =>
                  setNextFollowUpChannel(
                    e.target.value as 'whatsapp' | 'ligacao' | 'email' | 'reuniao'
                  )
                }
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="ligacao">Ligação</option>
                <option value="email">Email</option>
                <option value="reuniao">Reunião</option>
              </select>
            </div>
          </div>

          {/* Proposal Line Items */}
          <div className="surface-elevated rounded-xl p-4 space-y-3">
            <h4 className="font-semibold text-primary-theme">Itens da Proposta</h4>

            <div className="flex flex-wrap gap-2">
              <select
                value={selectedCatalogId}
                onChange={(e) => setSelectedCatalogId(e.target.value)}
                className="flex-1 min-w-44 surface-card rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="">Item avulso (digitar)...</option>
                {catalogItems.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {formatBRL(c.priceCents)}
                    {c.type === 'contract' ? '/mês' : ''}
                  </option>
                ))}
              </select>

              {!selectedCatalogId && (
                <>
                  <input
                    type="text"
                    placeholder="Nome do item"
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    className="flex-1 min-w-36 surface-card rounded-xl px-3 py-2 text-primary-theme"
                  />
                  <select
                    value={customItemType}
                    onChange={(e) => setCustomItemType(e.target.value as CatalogItemType)}
                    className="surface-card rounded-xl px-3 py-2 text-primary-theme"
                  >
                    <option value="service">Serviço</option>
                    <option value="contract">Contrato/Mês</option>
                    <option value="product">Produto</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Preço R$"
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value)}
                    className="w-28 surface-card rounded-xl px-3 py-2 text-primary-theme"
                  />
                </>
              )}

              <input
                type="number"
                min={1}
                value={customItemQty}
                onChange={(e) => setCustomItemQty(Number(e.target.value) || 1)}
                className="w-20 surface-card rounded-xl px-3 py-2 text-primary-theme"
              />

              <button
                type="button"
                onClick={handleAddLineItem}
                className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                + Item
              </button>
            </div>

            {items.length > 0 && (
              <div className="space-y-1.5">
                {items.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2 surface-card rounded-lg px-3 py-2"
                  >
                    <span className="text-primary-theme">
                      {it.quantity}x {it.name} ({it.type === 'contract' ? 'Mensal' : 'Pontual'})
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-emerald-400">
                        {formatBRL(it.quantity * it.unitPriceCents)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                        className="text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Payment & Commission */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Desconto (R$)</label>
              <input
                type="text"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Cobrança Pontual</label>
              <select
                value={paymentType}
                onChange={(e) =>
                  setPaymentType(e.target.value as 'cash' | 'installments' | 'recurring')
                }
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="cash">À vista</option>
                <option value="installments">Parcelado</option>
              </select>
            </div>
            {paymentType === 'installments' && (
              <div>
                <label className="block text-secondary-theme mb-1">Parcelas</label>
                <input
                  type="number"
                  min={1}
                  max={48}
                  value={installmentsCount}
                  onChange={(e) => setInstallmentsCount(Number(e.target.value) || 1)}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            )}
            <div>
              <label className="block text-secondary-theme mb-1">Meses Contrato</label>
              <input
                type="number"
                min={1}
                max={60}
                value={recurringMonths}
                onChange={(e) => setRecurringMonths(Number(e.target.value) || 12)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">
                Comissão (%) — ficha do colaborador
              </label>
              <input
                type="number"
                readOnly
                value={commissionPercent}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-secondary-theme opacity-80 cursor-not-allowed"
              />
            </div>
          </div>

          {/* Calculadora de Margem da Proposta */}
          {items.length > 0 && (
            <div
              className={`rounded-xl p-3.5 border flex flex-wrap items-center justify-between gap-3 ${
                liveMargin.grossMargin !== null && liveMargin.grossMargin < 0.2
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              <div>
                <span className="font-semibold">
                  Margem Bruta da Proposta: {formatPercent(liveMargin.grossMargin, 1)}
                </span>
                <span className="ml-3 text-secondary-theme">
                  (Receita: {formatBRL(liveMargin.revenueCents)} • Custo Catálogo:{' '}
                  {formatBRL(liveMargin.costCents)})
                </span>
              </div>
              {liveMargin.grossMargin !== null && liveMargin.grossMargin < 0.2 && (
                <span className="font-semibold text-rose-400">
                  Atenção: margem abaixo de 20%
                </span>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold"
            >
              Salvar Oportunidade
            </button>
          </div>
        </form>
      </Modal>

      {/* Proposal PDF / WhatsApp Modal */}
      <Modal
        open={Boolean(proposalDeal)}
        onClose={() => setProposalDeal(null)}
        title="Proposta Comercial"
        maxWidthClass="max-w-2xl"
      >
        {proposalDeal && (() => {
          const p = proposalDeal.partnerId ? partnerMap.get(proposalDeal.partnerId) : undefined;
          const totals = computeProposalTotals(proposalDeal.items, proposalDeal.discountCents);
          return (
            <div className="space-y-5 text-base">
              <div className="surface-elevated rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between border-b border-theme pb-3">
                  <div>
                    <h4 className="text-lg font-bold text-primary-theme">{proposalDeal.title}</h4>
                    <p className="text-secondary-theme">
                      Cliente: {p?.name || proposalDeal.contactName || '—'}
                      {p?.contactPerson ? ` (A/C: ${p.contactPerson})` : ''}
                    </p>
                  </div>
                  <span className="text-muted-theme">Emissão: {formatDateBR(today)}</span>
                </div>

                <div className="space-y-2">
                  {proposalDeal.items.map((it) => (
                    <div key={it.id} className="flex justify-between border-b border-theme/50 pb-1.5">
                      <span>
                        {it.quantity}x {it.name}{' '}
                        <span className="text-muted-theme">
                          ({it.type === 'contract' ? 'Mensal' : 'Pontual'})
                        </span>
                      </span>
                      <span className="font-semibold">
                        {formatBRL(it.quantity * it.unitPriceCents)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 text-right pt-2">
                  {totals.discountCents > 0 && (
                    <p className="text-rose-400">Desconto: -{formatBRL(totals.discountCents)}</p>
                  )}
                  {totals.oneTimeNetCents > 0 && (
                    <p className="text-lg font-bold text-emerald-400">
                      Total Pontual: {formatBRL(totals.oneTimeNetCents)}{' '}
                      {proposalDeal.paymentType === 'installments'
                        ? `(${proposalDeal.installmentsCount}x)`
                        : '(À vista)'}
                    </p>
                  )}
                  {totals.recurringMonthlyCents > 0 && (
                    <p className="text-lg font-bold text-cyan-400">
                      Mensalidade: {formatBRL(totals.recurringMonthlyCents)}/mês (
                      {proposalDeal.recurringMonths} meses)
                    </p>
                  )}
                </div>
              </div>

              <div className="surface-elevated rounded-xl p-4 space-y-2 no-print">
                <label className="block text-secondary-theme font-medium">
                  Template de Mensagem Rápida (WhatsApp / Email)
                </label>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="flex-1 surface-card rounded-xl px-3 py-2 text-primary-theme"
                  >
                    <option value="">Mensagem padrão da proposta</option>
                    {messageTemplates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {selectedTemplateId && (
                    <button
                      type="button"
                      onClick={async () => {
                        const tpl = messageTemplates.find((t) => t.id === selectedTemplateId);
                        if (!tpl) return;
                        const rendered = renderMessageTemplate(tpl.body, {
                          nome: p?.contactPerson || proposalDeal.contactName || 'tudo bem',
                          empresa: p?.name || proposalDeal.contactName || proposalDeal.title,
                          proposta: proposalDeal.title,
                          valor: formatBRL(totals.grandTotalCents)
                        });
                        await navigator.clipboard.writeText(rendered);
                        setFeedback('Mensagem do template copiada!');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-cyan-500/15 text-cyan-400 font-semibold"
                    >
                      Copiar Mensagem
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 no-print">
                <button
                  type="button"
                  onClick={() => void handleCopyEmailSummary(proposalDeal)}
                  className="inline-flex items-center gap-1.5 rounded-xl surface-elevated text-primary-theme px-4 py-2 font-semibold"
                >
                  <Copy className="w-4 h-4" />
                  Copiar p/ Email
                </button>
                <a
                  href={buildWhatsAppProposalUrl(proposalDeal, p)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-slate-950 px-4 py-2 font-semibold"
                >
                  <MessageCircle className="w-4 h-4" />
                  Enviar WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const totals = computeProposalTotals(
                      proposalDeal.items,
                      proposalDeal.discountCents
                    );
                    const html = buildFormattedDocumentHtml({
                      settings: financeSettings,
                      kind: 'proposal',
                      documentSubtitle: proposalDeal.title,
                      metaPairs: [
                        { label: 'Cliente', value: p?.name || proposalDeal.contactName || 'Cliente' },
                        {
                          label: 'Validade',
                          value: proposalDeal.validUntil
                            ? formatDateBR(proposalDeal.validUntil)
                            : '15 dias'
                        },
                        {
                          label: 'Condição',
                          value:
                            proposalDeal.paymentType === 'recurring'
                              ? `Recorrente (${proposalDeal.recurringMonths}m)`
                              : proposalDeal.paymentType === 'installments'
                                ? `${proposalDeal.installmentsCount}x`
                                : 'À vista'
                        },
                        { label: 'Responsável', value: proposalDeal.ownerName || 'Comercial' }
                      ],
                      columns: ['Item / Serviço', 'Qtd', 'Unitário', 'Subtotal'],
                      rows: proposalDeal.items.map((it) => [
                        it.name,
                        String(it.quantity),
                        formatBRL(it.unitPriceCents),
                        formatBRL(it.quantity * it.unitPriceCents)
                      ]),
                      totals: [
                        ...(proposalDeal.discountCents > 0
                          ? [{ label: 'Desconto', value: `-${formatBRL(proposalDeal.discountCents)}` }]
                          : []),
                        ...(totals.recurringMonthlyCents > 0
                          ? [
                              {
                                label: 'Mensalidade Recorrente',
                                value: formatBRL(totals.recurringMonthlyCents)
                              }
                            ]
                          : []),
                        {
                          label: 'Total da Proposta',
                          value: formatBRL(totals.grandTotalCents),
                          highlight: true
                        }
                      ],
                      extraNotes: proposalDeal.notes,
                      vars: {
                        cliente: p?.name || proposalDeal.contactName || 'Cliente'
                      }
                    });
                    openFormattedPdfWindow(html);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 text-slate-950 px-4 py-2 font-semibold"
                >
                  <Printer className="w-4 h-4" />
                  Gerar PDF
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Lost Reason Modal */}
      <Modal
        open={Boolean(lostModalDeal)}
        onClose={() => setLostModalDeal(null)}
        title="Registrar Motivo da Perda"
        subtitle={lostModalDeal?.title}
      >
        <form onSubmit={(e) => void handleConfirmLost(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Motivo Principal</label>
            <select
              value={lossReason}
              onChange={(e) => setLossReason(e.target.value as LossReason)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              <option value="preco">Preço Alto</option>
              <option value="concorrente">Fechou com Concorrente</option>
              <option value="timing">Sem Orçamento / Timing</option>
              <option value="sem_resposta">Sumiu / Sem Resposta</option>
              <option value="outro">Outro</option>
            </select>
          </div>
          <div>
            <label className="block text-secondary-theme mb-1">Observações (opcional)</label>
            <input
              type="text"
              value={lossNotes}
              onChange={(e) => setLossNotes(e.target.value)}
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLostModalDeal(null)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-rose-500 text-slate-950 font-semibold"
            >
              Confirmar Perda
            </button>
          </div>
        </form>
      </Modal>

      {/* Timeline / Deal Activities Modal */}
      <Modal
        open={Boolean(timelineDeal)}
        onClose={() => setTimelineDeal(null)}
        title="Timeline de Interações"
        subtitle={timelineDeal?.title}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 text-base">
          <form onSubmit={(e) => void handleAddActivity(e)} className="flex flex-wrap gap-2">
            <select
              value={activityChannel}
              onChange={(e) => setActivityChannel(e.target.value as DealActivity['channel'])}
              className="surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="ligacao">Ligação</option>
              <option value="reuniao">Reunião</option>
              <option value="email">Email</option>
              <option value="nota">Nota Interna</option>
            </select>
            <input
              required
              type="text"
              placeholder="Resumo do contato (ex: pediu retorno dia 05/01)..."
              value={activitySummary}
              onChange={(e) => setActivitySummary(e.target.value)}
              className="flex-1 min-w-48 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
            >
              Registrar
            </button>
          </form>

          <label className="flex items-center gap-2 text-cyan-400">
            <input
              type="checkbox"
              checked={scheduleCadence}
              onChange={(e) => setScheduleCadence(e.target.checked)}
            />
            Cadência automática: agendar próximo passo ({suggestNextCadenceStep(activityChannel, today).label})
          </label>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {dealActivities.filter((a) => a.dealId === timelineDeal?.id).length === 0 ? (
              <p className="text-muted-theme py-4 text-center">
                Nenhuma interação registrada ainda para este negócio.
              </p>
            ) : (
              dealActivities
                .filter((a) => a.dealId === timelineDeal?.id)
                .map((act) => (
                  <div key={act.id} className="surface-elevated rounded-xl p-3 space-y-1">
                    <div className="flex items-center justify-between text-muted-theme">
                      <span className="uppercase font-semibold text-cyan-400">{act.channel}</span>
                      <span>
                        {formatDateBR(act.createdAt)} {act.createdBy ? `• ${act.createdBy}` : ''}
                      </span>
                    </div>
                    <p className="text-primary-theme">{act.summary}</p>
                  </div>
                ))
            )}
          </div>
        </div>
      </Modal>

      {/* CSV Leads Import Modal */}
      <Modal
        open={leadsModalOpen}
        onClose={() => setLeadsModalOpen(false)}
        title="Importar Leads (CSV)"
        subtitle={`${csvLeadRows.length} lead(s) pronto(s) para entrar no funil.`}
      >
        <div className="space-y-4 text-base">
          {csvLeadErrors.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-300">
              {csvLeadErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}
          <div className="max-h-60 overflow-y-auto surface-elevated rounded-xl p-3 space-y-1.5">
            {csvLeadRows.slice(0, 20).map((r) => (
              <div key={r.lineNumber} className="flex items-center justify-between gap-2">
                <span className="text-primary-theme truncate">{r.title}</span>
                <span className="text-muted-theme">{r.contactPhone || r.contactEmail || '—'}</span>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLeadsModalOpen(false)}
              className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={csvLeadRows.length === 0}
              onClick={() => void handleConfirmLeadsImport()}
              className="px-5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold disabled:opacity-50"
            >
              Importar {csvLeadRows.length} Lead(s)
            </button>
          </div>
        </div>
      </Modal>

      {/* Message Templates CRUD Modal */}
      <Modal
        open={templatesModalOpen}
        onClose={() => setTemplatesModalOpen(false)}
        title="Templates de Mensagem"
        subtitle="Variáveis disponíveis: {{nome}}, {{empresa}}, {{proposta}}, {{valor}}"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-5 text-base">
          <form onSubmit={(e) => void handleSaveTemplate(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-secondary-theme mb-1">Nome do Template</label>
                <input
                  required
                  type="text"
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="Ex: Reativação de Lead Frio"
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Canal</label>
                <select
                  value={tplChannel}
                  onChange={(e) => setTplChannel(e.target.value as 'whatsapp' | 'email')}
                  className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Texto da Mensagem</label>
              <textarea
                required
                rows={3}
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                placeholder="Olá {{nome}}, tudo bem? Sobre a {{proposta}} para {{empresa}}..."
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div className="flex justify-end gap-2">
              {editingTplId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTplId(null);
                    setTplName('');
                    setTplBody('');
                  }}
                  className="px-4 py-2 rounded-xl surface-elevated text-secondary-theme"
                >
                  Cancelar Edição
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                {editingTplId ? 'Atualizar Template' : 'Salvar Template'}
              </button>
            </div>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto border-t border-theme pt-4">
            {messageTemplates.map((tpl) => (
              <div key={tpl.id} className="surface-elevated rounded-xl p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-primary-theme">
                    {tpl.name}{' '}
                    <span className="text-muted-theme font-normal">({tpl.channel})</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTplId(tpl.id);
                        setTplName(tpl.name);
                        setTplChannel(tpl.channel);
                        setTplBody(tpl.body);
                      }}
                      className="p-1 text-cyan-400"
                      title="Editar"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void db.messageTemplates.delete(tpl.id)}
                      className="p-1 text-rose-400"
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-secondary-theme">{tpl.body}</p>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Modal Guiado da Oportunidade (Etapas 1 a 5) */}
      <Modal
        open={Boolean(activeWorkflowDeal)}
        onClose={() => setWorkflowDealId(null)}
        title={
          activeWorkflowDeal
            ? `${activeWorkflowDeal.code || 'PRO'} — ${activeWorkflowDeal.title}`
            : 'Oportunidade'
        }
        maxWidthClass="max-w-4xl"
      >
        {activeWorkflowDeal && (
          <DealStageWorkflowModal
            deal={activeWorkflowDeal}
            partners={partners}
            contracts={contracts}
            userEmail={user?.email || user?.name || 'vendedor'}
            onEditDeal={(d) => {
              setWorkflowDealId(null);
              openEditDeal(d);
            }}
            onOpenProposalPdf={(d) => {
              setWorkflowDealId(null);
              setProposalDeal(d);
            }}
            onWinDeal={async (d) => {
              await handleMarkWon(d);
              setWorkflowDealId(null);
            }}
            onLoseDeal={handleLoseDealToFuture}
            onFeedback={(msg) => setFeedback(msg)}
          />
        )}
      </Modal>
    </div>
  );
}
