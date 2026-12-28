import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  MessageCircle,
  Pencil,
  PhoneCall,
  Printer,
  Save,
  XCircle
} from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { buildCustomerAndContractForDeal, computeProposalTotals } from '../lib/commercial';
import { addMonthsISO, formatBRL, formatDateBR, parseBRLInput, todayISO } from '../lib/format';
import type {
  ContractRecurrence,
  CustomerContract,
  Deal,
  DealContactAttempt,
  DealContactOutcome,
  DealDiagnosis,
  DealSentiment,
  DealStage,
  Partner
} from '../types/finance';

const PIPELINE_STEPS: Array<{ id: DealStage; label: string }> = [
  { id: 'lead', label: '1. Lead / Prospecção' },
  { id: 'contact', label: '2. Contato Feito' },
  { id: 'meeting', label: '3. Diagnóstico / Reunião' },
  { id: 'proposal', label: '4. Proposta Enviada' },
  { id: 'negotiation', label: '5. Negociação' }
];

const SENTIMENTS: Array<{ id: DealSentiment; emoji: string; label: string }> = [
  { id: 'ruim', emoji: '😞', label: 'Ruim' },
  { id: 'ok', emoji: '😐', label: 'Ok' },
  { id: 'bom', emoji: '😊', label: 'Bom' },
  { id: 'otimo', emoji: '🤩', label: 'Ótimo' }
];

const OUTCOME_LABELS: Record<DealContactOutcome, { label: string; cls: string }> = {
  sucesso: { label: 'Sucesso', cls: 'bg-emerald-500/20 text-emerald-400' },
  falha: { label: 'Falha', cls: 'bg-rose-500/20 text-rose-400' },
  reagendar: { label: 'Reagendar', cls: 'bg-amber-500/20 text-amber-400' }
};

export function DealStageWorkflowModal({
  deal,
  partners,
  contracts,
  userEmail,
  onEditDeal,
  onOpenProposalPdf,
  onWinDeal,
  onLoseDeal,
  onFeedback
}: {
  deal: Deal;
  partners: Partner[];
  contracts: CustomerContract[];
  userEmail: string;
  onEditDeal: (deal: Deal) => void;
  onOpenProposalPdf: (deal: Deal) => void;
  onWinDeal: (deal: Deal) => Promise<void>;
  onLoseDeal: (deal: Deal, futureReopenDate: string) => Promise<void>;
  onFeedback: (msg: string) => void;
}) {
  const { financeSettings } = useFinanceData();
  const today = todayISO();
  const currentIdx = PIPELINE_STEPS.findIndex((s) => s.id === deal.stage);
  const totals = useMemo(
    () => computeProposalTotals(deal.items, deal.discountCents),
    [deal.items, deal.discountCents]
  );
  const linkedPartner = deal.partnerId
    ? partners.find((p) => p.id === deal.partnerId)
    : undefined;
  const linkedContract = useMemo(
    () =>
      contracts.find(
        (c) => (deal.contractId && c.id === deal.contractId) || c.dealId === deal.id
      ) || null,
    [contracts, deal.contractId, deal.id]
  );

  // Etapa 2: Contato feito
  const [contactDateTime, setContactDateTime] = useState(
    `${today}T${new Date().toTimeString().slice(0, 5)}`
  );
  const [contactOutcome, setContactOutcome] = useState<DealContactOutcome>('sucesso');
  const [contactNotes, setContactNotes] = useState('');

  // Etapa 3: Diagnóstico / Reunião
  const [firstImpressions, setFirstImpressions] = useState(deal.diagnosis?.firstImpressions || '');
  const [attentionPoints, setAttentionPoints] = useState(deal.diagnosis?.attentionPoints || '');
  const [sentiment, setSentiment] = useState<DealSentiment>(deal.diagnosis?.sentiment || 'bom');
  const [mainPain, setMainPain] = useState(deal.diagnosis?.mainPain || '');
  const [decisionMakerIdentified, setDecisionMakerIdentified] = useState(
    Boolean(deal.diagnosis?.decisionMakerIdentified)
  );
  const [urgency, setUrgency] = useState<'baixa' | 'media' | 'alta'>(
    deal.diagnosis?.urgency || 'media'
  );
  const [budgetInput, setBudgetInput] = useState(
    deal.diagnosis?.estimatedBudgetCents
      ? (deal.diagnosis.estimatedBudgetCents / 100).toFixed(2).replace('.', ',')
      : ''
  );
  const [competitor, setCompetitor] = useState(deal.diagnosis?.currentCompetitor || '');

  // Etapa 4: Gerar Contrato na Proposta Enviada
  const [ctrTitle, setCtrTitle] = useState(deal.title);
  const [ctrPartnerId, setCtrPartnerId] = useState(deal.partnerId || partners[0]?.id || '');
  const [ctrValueInput, setCtrValueInput] = useState(
    (
      (totals.recurringMonthlyCents > 0
        ? totals.recurringMonthlyCents
        : totals.grandTotalCents) / 100
    )
      .toFixed(2)
      .replace('.', ',')
  );
  const [ctrRecurrence, setCtrRecurrence] = useState<ContractRecurrence>(
    deal.paymentType === 'recurring' ? 'mensal' : 'unica'
  );
  const [ctrIndex, setCtrIndex] = useState<string>(
    financeSettings?.defaultContractAdjustmentIndex || 'IPCA'
  );
  const [ctrStart, setCtrStart] = useState(today);
  const [ctrEnd, setCtrEnd] = useState(
    addMonthsISO(today, Math.max(1, deal.recurringMonths || 12))
  );

  // Etapa 5 -> 7: Oportunidades Futuras (retorno em 3-6 meses)
  const [reopenMonths, setReopenMonths] = useState<3 | 6>(3);
  const [futureReopenDate, setFutureReopenDate] = useState(addMonthsISO(today, 3));

  useEffect(() => {
    setFirstImpressions(deal.diagnosis?.firstImpressions || '');
    setAttentionPoints(deal.diagnosis?.attentionPoints || '');
    setSentiment(deal.diagnosis?.sentiment || 'bom');
    setMainPain(deal.diagnosis?.mainPain || '');
    setDecisionMakerIdentified(Boolean(deal.diagnosis?.decisionMakerIdentified));
    setUrgency(deal.diagnosis?.urgency || 'media');
    setBudgetInput(
      deal.diagnosis?.estimatedBudgetCents
        ? (deal.diagnosis.estimatedBudgetCents / 100).toFixed(2).replace('.', ',')
        : ''
    );
    setCompetitor(deal.diagnosis?.currentCompetitor || '');
    setCtrTitle(deal.title);
    if (deal.partnerId) setCtrPartnerId(deal.partnerId);
  }, [deal]);

  async function moveStage(nextStage: DealStage) {
    await db.deals.update(deal.id, {
      stage: nextStage,
      updatedAt: new Date().toISOString()
    });
    onFeedback(`Oportunidade ${deal.code || ''} avançada no funil.`);
  }

  async function handleAddContactAttempt(e: React.FormEvent) {
    e.preventDefault();
    const attempt: DealContactAttempt = {
      id: crypto.randomUUID(),
      dateTime: contactDateTime,
      outcome: contactOutcome,
      notes: contactNotes.trim() || undefined,
      actor: userEmail
    };
    const nextAttempts = [...(deal.contactAttempts || []), attempt];
    await db.deals.update(deal.id, {
      contactAttempts: nextAttempts,
      updatedAt: new Date().toISOString()
    });
    setContactNotes('');
    onFeedback('Tentativa de contato registrada.');
  }

  async function handleSaveDiagnosis(advanceToProposal: boolean) {
    const now = new Date().toISOString();
    const diagnosis: DealDiagnosis = {
      firstImpressions: firstImpressions.trim().slice(0, 500) || undefined,
      attentionPoints: attentionPoints.trim().slice(0, 1000) || undefined,
      sentiment,
      mainPain: mainPain.trim() || undefined,
      decisionMakerIdentified,
      urgency,
      estimatedBudgetCents: budgetInput.trim() ? parseBRLInput(budgetInput) : undefined,
      currentCompetitor: competitor.trim() || undefined
    };

    if (advanceToProposal && !linkedContract) {
      const built = buildCustomerAndContractForDeal({
        deal,
        contracts,
        defaultAdjustmentIndex: financeSettings?.defaultContractAdjustmentIndex,
        now,
        today
      });
      await db.transaction('rw', [db.partners, db.contracts, db.deals], async () => {
        if (built.partnerToCreate) {
          await db.partners.put(built.partnerToCreate);
        }
        await db.contracts.put(built.contract);
        await db.deals.update(deal.id, {
          diagnosis,
          stage: 'proposal',
          partnerId: built.partnerId,
          contractId: built.contract.id,
          updatedAt: now
        });
      });
      onFeedback(
        `Diagnóstico salvo, contrato ${built.contract.code} gerado e oportunidade avançada para Proposta Enviada.`
      );
      return;
    }

    await db.deals.update(deal.id, {
      diagnosis,
      stage: advanceToProposal ? 'proposal' : deal.stage,
      updatedAt: now
    });
    onFeedback(
      advanceToProposal
        ? 'Diagnóstico salvo e oportunidade avançada para Proposta Enviada.'
        : 'Diagnóstico salvo.'
    );
  }

  async function handleGenerateContractAndAdvance(e: React.FormEvent) {
    e.preventDefault();
    const valueCents = parseBRLInput(ctrValueInput);
    if (!ctrTitle.trim() || valueCents <= 0) return;

    const now = new Date().toISOString();
    let finalPartnerId = ctrPartnerId || deal.partnerId || '';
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

    let maxCtr = 0;
    for (const c of contracts) {
      const m = (c.code || '').match(/^CTR-(\d+)$/i);
      if (m) maxCtr = Math.max(maxCtr, Number(m[1]) || 0);
    }
    const contractId = linkedContract?.id || crypto.randomUUID();
    const contractCode = linkedContract?.code || `CTR-${maxCtr + 1}`;

    await db.transaction('rw', [db.contracts, db.deals], async () => {
      await db.contracts.put({
        id: contractId,
        code: contractCode,
        dealId: deal.id,
        partnerId: finalPartnerId,
        title: ctrTitle.trim(),
        monthlyValueCents: valueCents,
        recurrence: ctrRecurrence,
        startDate: ctrStart,
        endDate: ctrEnd,
        adjustmentIndex: ctrIndex,
        status: linkedContract?.status || 'review',
        createdAt: linkedContract?.createdAt || now,
        updatedAt: now
      });
      await db.deals.update(deal.id, {
        partnerId: finalPartnerId,
        contractId,
        stage: 'negotiation',
        updatedAt: now
      });
    });

    onFeedback(
      `Contrato ${contractCode} gerado em "Em Revisão" e card movido para Negociação!`
    );
  }

  return (
    <div className="space-y-5 text-base">
      {/* Stepper Visual */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {PIPELINE_STEPS.map((st, idx) => {
          const isCurrent = idx === currentIdx;
          const isDone = currentIdx > idx;
          return (
            <div
              key={st.id}
              className={`rounded-xl px-2.5 py-2 border font-semibold text-center ${
                isCurrent
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                  : isDone
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                    : 'border-theme surface-elevated text-secondary-theme'
              }`}
            >
              {st.label}
            </div>
          );
        })}
      </div>

      {/* Cabeçalho da Oportunidade */}
      <div className="surface-elevated rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border border-theme">
        <div>
          <div className="text-secondary-theme">Proposta</div>
          <div className="font-mono font-bold text-cyan-400">{deal.code || 'PRO-—'}</div>
        </div>
        <div>
          <div className="text-secondary-theme">Cliente / Lead</div>
          <div className="font-bold text-primary-theme">
            {linkedPartner?.name || deal.contactName || 'Novo Lead'}
          </div>
        </div>
        <div>
          <div className="text-secondary-theme">Vendedor (Comissão)</div>
          <div className="font-semibold text-primary-theme">
            {deal.ownerName || '—'} ({deal.commissionPercent}%)
          </div>
        </div>
        <div>
          <div className="text-secondary-theme">Valor da Proposta</div>
          <div className="font-bold text-emerald-400">{formatBRL(totals.grandTotalCents)}</div>
        </div>
      </div>

      {/* Etapa 1: Lead / Prospecção */}
      {deal.stage === 'lead' && (
        <div className="surface-elevated rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-bold text-primary-theme">1. Lead / Prospecção</h4>
            <button
              type="button"
              onClick={() => onEditDeal(deal)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl surface-card text-cyan-400 font-semibold"
            >
              <Pencil className="w-4 h-4" />
              Editar Dados da Proposta
            </button>
          </div>
          <p className="text-secondary-theme">
            Itens na proposta: <strong>{deal.items.length}</strong> · Canal:{' '}
            <strong>{deal.source}</strong> · Próximo follow-up:{' '}
            <strong>{deal.nextFollowUpDate ? formatDateBR(deal.nextFollowUpDate) : '—'}</strong>
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void moveStage('contact')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
            >
              Avançar para Contato Feito
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Etapa 2: Contato Feito */}
      {deal.stage === 'contact' && (
        <div className="surface-elevated rounded-2xl p-4 space-y-4">
          <h4 className="font-bold text-primary-theme flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-cyan-400" />
            2. Histórico de Contatos até Falar com o Cliente
          </h4>

          <form onSubmit={(e) => void handleAddContactAttempt(e)} className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="datetime-local"
                required
                value={contactDateTime}
                onChange={(e) => setContactDateTime(e.target.value)}
                className="surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
              <select
                value={contactOutcome}
                onChange={(e) => setContactOutcome(e.target.value as DealContactOutcome)}
                className="surface-card rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="sucesso">Sucesso (conseguiu falar)</option>
                <option value="falha">Falha (não atendeu)</option>
                <option value="reagendar">Reagendar</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                + Registrar Tentativa
              </button>
            </div>
            <input
              type="text"
              placeholder="Observação do contato (opcional)"
              value={contactNotes}
              onChange={(e) => setContactNotes(e.target.value)}
              className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
            />
          </form>

          {(deal.contactAttempts || []).length > 0 && (
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {[...(deal.contactAttempts || [])].reverse().map((att) => {
                const meta = OUTCOME_LABELS[att.outcome];
                return (
                  <div
                    key={att.id}
                    className="surface-card rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className={`px-2 py-0.5 rounded-full font-semibold mr-2 ${meta.cls}`}>
                        {meta.label}
                      </span>
                      <span className="text-primary-theme">
                        {att.dateTime.replace('T', ' ')}
                      </span>
                      {att.notes && <span className="text-secondary-theme ml-2">— {att.notes}</span>}
                    </div>
                    <span className="text-secondary-theme">{att.actor}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void moveStage('meeting')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
            >
              Avançar para Diagnóstico / Reunião
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Etapa 3: Diagnóstico / Reunião */}
      {deal.stage === 'meeting' && (
        <div className="surface-elevated rounded-2xl p-4 space-y-4">
          <h4 className="font-bold text-primary-theme flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-indigo-400" />
            3. Diagnóstico / Reunião
          </h4>

          <div>
            <label className="block text-secondary-theme mb-1">
              Sentimento / Clima da Reunião
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SENTIMENTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSentiment(s.id)}
                  className={`px-3 py-2 rounded-xl border font-semibold flex items-center justify-center gap-2 ${
                    sentiment === s.id
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                      : 'border-theme surface-card text-secondary-theme'
                  }`}
                >
                  <span className="text-xl">{s.emoji}</span>
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">
              Primeiras Impressões ({firstImpressions.length}/500 caracteres)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={firstImpressions}
              onChange={(e) => setFirstImpressions(e.target.value)}
              placeholder="Primeiras impressões sobre o cliente e cenário..."
              className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div>
            <label className="block text-secondary-theme mb-1">
              Aspectos que Chamaram Atenção do Vendedor/Cliente ({attentionPoints.length}/1000
              caracteres)
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              value={attentionPoints}
              onChange={(e) => setAttentionPoints(e.target.value)}
              placeholder="Objeções, pontos críticos, requisitos técnicos..."
              className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-secondary-theme mb-1">Dor Principal do Cliente</label>
              <input
                type="text"
                value={mainPain}
                onChange={(e) => setMainPain(e.target.value)}
                placeholder="Ex.: Falta de controle de estoque/boletos"
                className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Concorrente Atual</label>
              <input
                type="text"
                value={competitor}
                onChange={(e) => setCompetitor(e.target.value)}
                placeholder="Ex.: Planilhas / ERP X"
                className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Orçamento Estimado (R$)</label>
              <input
                type="text"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                placeholder="0,00"
                className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-secondary-theme mb-1">Urgência</label>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as 'baixa' | 'media' | 'alta')}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="baixa">Baixa</option>
                  <option value="media">Média</option>
                  <option value="alta">Alta</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-primary-theme cursor-pointer">
                  <input
                    type="checkbox"
                    checked={decisionMakerIdentified}
                    onChange={(e) => setDecisionMakerIdentified(e.target.checked)}
                  />
                  Decisor na reunião
                </label>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => void handleSaveDiagnosis(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl surface-card text-cyan-400 font-semibold"
            >
              <Save className="w-4 h-4" />
              Salvar Diagnóstico
            </button>
            <button
              type="button"
              onClick={() => void handleSaveDiagnosis(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
            >
              Avançar para Proposta Enviada
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Etapa 4: Proposta Enviada -> Gerar Contrato */}
      {deal.stage === 'proposal' && (
        <div className="space-y-4">
          <div className="surface-elevated rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-primary-theme">
              4. Proposta Enviada — Enviar PDF ou Gerar Contrato
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onOpenProposalPdf(deal)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold"
              >
                <Printer className="w-4 h-4" />
                Proposta PDF
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Olá ${deal.contactName || ''}, segue a proposta ${deal.code || ''} (${deal.title}) no valor de ${formatBRL(totals.grandTotalCents)}.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-semibold"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleGenerateContractAndAdvance(e)}
            className="surface-elevated rounded-2xl p-4 space-y-3"
          >
            <h4 className="font-bold text-amber-400 flex items-center gap-2">
              <FileCheck2 className="w-5 h-5" />
              Gerar Contrato &amp; Enviar para Negociação
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-secondary-theme mb-1">Título do Contrato *</label>
                <input
                  required
                  type="text"
                  value={ctrTitle}
                  onChange={(e) => setCtrTitle(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Cliente</label>
                <select
                  value={ctrPartnerId}
                  onChange={(e) => setCtrPartnerId(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="">
                    {deal.contactName ? `Criar cliente (${deal.contactName})` : 'Selecione...'}
                  </option>
                  {partners.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Valor (R$) *</label>
                <input
                  required
                  type="text"
                  value={ctrValueInput}
                  onChange={(e) => setCtrValueInput(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Recorrência de Pagamentos</label>
                <select
                  value={ctrRecurrence}
                  onChange={(e) => setCtrRecurrence(e.target.value as ContractRecurrence)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                >
                  <option value="unica">Única</option>
                  <option value="semanal">Semanal</option>
                  <option value="mensal">Mensal</option>
                  <option value="trimestral">Trimestral</option>
                  <option value="semestral">Semestral</option>
                </select>
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Índice de Reajuste</label>
                <input
                  type="text"
                  value={ctrIndex}
                  onChange={(e) => setCtrIndex(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Início do Contrato</label>
                <input
                  type="date"
                  value={ctrStart}
                  onChange={(e) => setCtrStart(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
              <div>
                <label className="block text-secondary-theme mb-1">Fim do Contrato</label>
                <input
                  type="date"
                  value={ctrEnd}
                  onChange={(e) => setCtrEnd(e.target.value)}
                  className="w-full surface-card rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
              >
                Gerar Contrato &amp; Ir para Negociação
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Etapa 5: Negociação (vinculado ao Contrato) */}
      {deal.stage === 'negotiation' && (
        <div className="surface-elevated rounded-2xl p-4 space-y-4">
          <h4 className="font-bold text-primary-theme flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-emerald-400" />
            5. Negociação — Status do Contrato
          </h4>

          {!linkedContract ? (
            <div className="surface-card rounded-xl p-4 text-amber-300">
              Nenhum contrato vinculado ainda. Volte para Proposta Enviada ou crie um contrato na
              aba Contratos.
            </div>
          ) : (
            <div className="surface-card rounded-xl p-4 space-y-3 border border-theme">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-primary-theme">
                    {linkedContract.code ? `${linkedContract.code} — ` : ''}
                    {linkedContract.title}
                  </div>
                  <div className="text-secondary-theme">
                    {formatBRL(linkedContract.monthlyValueCents)} ·{' '}
                    {formatDateBR(linkedContract.startDate)} →{' '}
                    {formatDateBR(linkedContract.endDate)}
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full font-semibold ${
                    linkedContract.status === 'active'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : linkedContract.status === 'cancelled'
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-cyan-500/20 text-cyan-400'
                  }`}
                >
                  {linkedContract.status === 'active'
                    ? 'Ativo (Aceito e Revisado)'
                    : linkedContract.status === 'cancelled'
                      ? 'Cancelado'
                      : linkedContract.status === 'review'
                        ? 'Em Revisão'
                        : 'Aguardando Negociação'}
                </span>
              </div>

              {linkedContract.status !== 'active' && linkedContract.status !== 'cancelled' && (
                <p className="text-amber-300">
                  Para habilitar <strong>Ganho</strong>, revise e ative o contrato na aba{' '}
                  <strong>Contratos</strong>. Se o contrato for cancelado, o botão{' '}
                  <strong>Perdido</strong> será liberado.
                </p>
              )}

              {linkedContract.status === 'active' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void onWinDeal(deal)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    Ganho (Mover para Contratos Ganhos)
                  </button>
                </div>
              )}

              {linkedContract.status === 'cancelled' && (
                <div className="space-y-3 pt-2 border-t border-theme">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-secondary-theme">Retornar ao funil em:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setReopenMonths(3);
                        setFutureReopenDate(addMonthsISO(today, 3));
                      }}
                      className={`px-3 py-1 rounded-lg font-semibold ${
                        reopenMonths === 3
                          ? 'bg-cyan-500 text-slate-950'
                          : 'surface-elevated text-secondary-theme'
                      }`}
                    >
                      3 meses
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReopenMonths(6);
                        setFutureReopenDate(addMonthsISO(today, 6));
                      }}
                      className={`px-3 py-1 rounded-lg font-semibold ${
                        reopenMonths === 6
                          ? 'bg-cyan-500 text-slate-950'
                          : 'surface-elevated text-secondary-theme'
                      }`}
                    >
                      6 meses
                    </button>
                    <input
                      type="date"
                      value={futureReopenDate}
                      onChange={(e) => setFutureReopenDate(e.target.value)}
                      className="surface-elevated rounded-lg px-3 py-1 text-primary-theme"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void onLoseDeal(deal, futureReopenDate)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-500 text-slate-950 font-bold"
                    >
                      <XCircle className="w-5 h-5" />
                      Perdido (Mover para Oportunidades Futuras)
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
