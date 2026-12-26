import React, { useMemo, useState } from 'react';
import { Building2, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { db } from '../db/database';
import { useFinanceData } from '../db/hooks';
import { computePartnerConcentration } from '../lib/mpmeAnalytics';
import { geocodeAddress, lookupCep } from '../lib/geo';
import { currentMonthISO, formatBRL, formatPercent } from '../lib/format';
import { Modal } from '../components/Modal';
import type { PartnerRole } from '../types/finance';

export function PartnersPage() {
  const { partners, transactions } = useFinanceData();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | PartnerRole>('all');
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPartnerId, setEditingPartnerId] = useState<string | null>(null);

  // Form
  const [name, setName] = useState('');
  const [role, setRole] = useState<PartnerRole>('customer');
  const [contactPerson, setContactPerson] = useState('');
  const [document, setDocument] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [street, setStreet] = useState('');
  const [streetNumber, setStreetNumber] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('');
  const [country, setCountry] = useState('Brasil');

  const filtered = useMemo(() => {
    return partners.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter && p.role !== 'both') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !p.name.toLowerCase().includes(q) &&
          !(p.document || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [partners, roleFilter, search]);

  const topCustomers = useMemo(
    () => computePartnerConcentration(transactions, partners, [selectedMonth], 'income').slice(0, 5),
    [transactions, partners, selectedMonth]
  );

  const topSuppliers = useMemo(
    () => computePartnerConcentration(transactions, partners, [selectedMonth], 'expense').slice(0, 5),
    [transactions, partners, selectedMonth]
  );

  const handleCepBlur = async () => {
    const found = await lookupCep(zipCode);
    if (!found) return;
    if (found.street && !street) setStreet(found.street);
    if (found.city) setCity(found.city);
    if (found.state) setStateUf(found.state);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const cleanCity = city.trim() || undefined;
    const cleanState = stateUf.trim().toUpperCase() || undefined;
    const cleanStreet = street.trim() || undefined;
    const coords =
      cleanCity || cleanState
        ? await geocodeAddress({ street: cleanStreet, city: cleanCity, state: cleanState })
        : null;

    const basePayload = {
      name: name.trim(),
      role,
      contactPerson: contactPerson.trim() || undefined,
      document: document.trim() || undefined,
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
      zipCode: zipCode.trim() || undefined,
      street: cleanStreet,
      streetNumber: streetNumber.trim() || undefined,
      city: cleanCity,
      state: cleanState,
      country: country.trim() || 'Brasil',
      lat: coords?.lat,
      lng: coords?.lng,
      updatedAt: now
    };

    if (editingPartnerId) {
      await db.partners.update(editingPartnerId, basePayload);
    } else {
      await db.partners.put({
        id: crypto.randomUUID(),
        ...basePayload,
        active: true,
        createdAt: now
      });
    }
    setEditingPartnerId(null);
    setName('');
    setContactPerson('');
    setDocument('');
    setEmail('');
    setPhone('');
    setZipCode('');
    setStreet('');
    setStreetNumber('');
    setCity('');
    setStateUf('');
    setCountry('Brasil');
    setModalOpen(false);
  };

  const handleDelete = async (id: string) => {
    await db.partners.delete(id);
  };

  const roleLabel = (r: PartnerRole) =>
    r === 'customer' ? 'Cliente' : r === 'supplier' ? 'Fornecedor' : 'Cliente & Fornecedor';

  return (
    <div className="space-y-6">
      {/* Concentration Rankings */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-primary-theme">
              Concentração de Receita &amp; Despesas (Curva ABC)
            </h3>
            <p className="text-base text-muted-theme">
              Avalie dependência de grandes clientes ou concentração em fornecedores
            </p>
          </div>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="surface-elevated rounded-xl p-4 space-y-2.5">
            <h4 className="text-base font-semibold text-emerald-400">Top Clientes (Entradas)</h4>
            {topCustomers.length === 0 ? (
              <p className="text-base text-muted-theme">Sem entradas no mês selecionado.</p>
            ) : (
              topCustomers.map((item) => (
                <div key={item.partnerId} className="flex items-center justify-between gap-3 text-base">
                  <span className="text-primary-theme truncate">{item.partnerName}</span>
                  <span className="text-emerald-400 font-semibold whitespace-nowrap">
                    {formatBRL(item.totalCents)} ({formatPercent(item.share, 1)})
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="surface-elevated rounded-xl p-4 space-y-2.5">
            <h4 className="text-base font-semibold text-rose-400">Top Fornecedores (Saídas)</h4>
            {topSuppliers.length === 0 ? (
              <p className="text-base text-muted-theme">Sem saídas no mês selecionado.</p>
            ) : (
              topSuppliers.map((item) => (
                <div key={item.partnerId} className="flex items-center justify-between gap-3 text-base">
                  <span className="text-primary-theme truncate">{item.partnerName}</span>
                  <span className="text-rose-400 font-semibold whitespace-nowrap">
                    {formatBRL(item.totalCents)} ({formatPercent(item.share, 1)})
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Partners List */}
      <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-muted-theme absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar nome ou CPF/CNPJ..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="surface-elevated rounded-xl pl-9 pr-3 py-2 text-base text-primary-theme w-64"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | PartnerRole)}
            className="surface-elevated rounded-xl px-3 py-2 text-base text-primary-theme"
          >
            <option value="all">Todos os papéis</option>
            <option value="customer">Clientes</option>
            <option value="supplier">Fornecedores</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingPartnerId(null);
            setName('');
            setRole('customer');
            setContactPerson('');
            setDocument('');
            setEmail('');
            setPhone('');
            setZipCode('');
            setStreet('');
            setStreetNumber('');
            setCity('');
            setStateUf('');
            setCountry('Brasil');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold text-base px-4 py-2.5"
        >
          <Plus className="w-4 h-4" />
          Novo Parceiro
        </button>
      </div>

      <div className="surface-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-base">
            <thead>
              <tr className="border-b border-theme uppercase text-muted-theme">
                <th className="py-3 px-4">Nome / Razão Social</th>
                <th className="py-3 px-4">Pessoa de Contato</th>
                <th className="py-3 px-4">Papel</th>
                <th className="py-3 px-4">CPF / CNPJ</th>
                <th className="py-3 px-4">Contato</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/40">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-secondary-theme">
                    <Users className="w-8 h-8 mx-auto mb-2 text-muted-theme" />
                    Nenhum parceiro cadastrado ainda.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/20">
                    <td className="py-3 px-4 font-medium text-primary-theme flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-cyan-400 shrink-0" />
                      {p.name}
                    </td>
                    <td className="py-3 px-4 text-secondary-theme">
                      {p.contactPerson || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full surface-elevated text-secondary-theme">
                        {roleLabel(p.role)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-secondary-theme font-mono">
                      {p.document || '—'}
                    </td>
                    <td className="py-3 px-4 text-secondary-theme">
                      {[p.email, p.phone].filter(Boolean).join(' • ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPartnerId(p.id);
                          setName(p.name);
                          setRole(p.role);
                          setContactPerson(p.contactPerson || '');
                          setDocument(p.document || '');
                          setEmail(p.email || '');
                          setPhone(p.phone || '');
                          setZipCode(p.zipCode || '');
                          setStreet(p.street || '');
                          setStreetNumber(p.streetNumber || '');
                          setCity(p.city || '');
                          setStateUf(p.state || '');
                          setCountry(p.country || 'Brasil');
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-secondary-theme hover:text-cyan-400 hover:bg-cyan-500/10 mr-1"
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(p.id)}
                        className="p-1.5 rounded-lg text-secondary-theme hover:text-rose-400 hover:bg-rose-500/10"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPartnerId ? 'Editar Parceiro' : 'Novo Parceiro (Cliente / Fornecedor)'}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4 text-base">
          <div>
            <label className="block text-secondary-theme mb-1">Nome / Razão Social</label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Empresa Alpha Ltda"
              className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">
                Pessoa de Contato (Pessoa Física)
              </label>
              <input
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Ex: João Silva (Gerente)"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Papel</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as PartnerRole)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              >
                <option value="customer">Cliente</option>
                <option value="supplier">Fornecedor</option>
                <option value="both">Cliente &amp; Fornecedor</option>
              </select>
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">CPF / CNPJ</label>
              <input
                type="text"
                value={document}
                onChange={(e) => setDocument(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Telefone / WhatsApp</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">CEP (busca automática)</label>
              <input
                type="text"
                value={zipCode}
                onChange={(e) => setZipCode(e.target.value)}
                onBlur={() => void handleCepBlur()}
                placeholder="01310-100"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">UF (Estado)</label>
              <input
                type="text"
                maxLength={2}
                value={stateUf}
                onChange={(e) => setStateUf(e.target.value.toUpperCase())}
                placeholder="SP"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme uppercase"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">Cidade</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="São Paulo"
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div>
              <label className="block text-secondary-theme mb-1">País</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full surface-elevated rounded-xl px-3 py-2 text-primary-theme"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-secondary-theme mb-1">Logradouro &amp; Número</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder="Av. Paulista"
                  className="flex-1 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
                <input
                  type="text"
                  value={streetNumber}
                  onChange={(e) => setStreetNumber(e.target.value)}
                  placeholder="Nº"
                  className="w-20 surface-elevated rounded-xl px-3 py-2 text-primary-theme"
                />
              </div>
            </div>
          </div>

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
              Salvar Parceiro
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
