import { useEffect, useMemo } from 'react';
import { Boxes, MapPin, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PartnersPage } from './PartnersPage';
import { CatalogPage } from './CatalogPage';
import { CustomerMapPage } from './CustomerMapPage';

export type RegistrySubTab = 'partners' | 'catalog' | 'map';

export function RegistryHubPage({
  activeSubTab,
  onChangeSubTab
}: {
  activeSubTab: RegistrySubTab;
  onChangeSubTab: (sub: RegistrySubTab) => void;
}) {
  const { user } = useAuth();
  const role = user?.role || 'admin';

  const allowedTabs = useMemo<RegistrySubTab[]>(() => {
    if (role === 'financeiro') return ['partners'];
    if (role === 'compras') return ['partners', 'catalog'];
    if (role === 'operacoes') return ['partners', 'map'];
    return ['partners', 'catalog', 'map'];
  }, [role]);

  useEffect(() => {
    if (!allowedTabs.includes(activeSubTab)) {
      onChangeSubTab(allowedTabs[0]);
    }
  }, [allowedTabs, activeSubTab, onChangeSubTab]);

  const tabMeta: Record<RegistrySubTab, { label: string; icon: typeof Users }> = {
    partners: { label: 'Parceiros (Clientes & Fornecedores)', icon: Users },
    catalog: { label: 'Catálogo & Estoque', icon: Boxes },
    map: { label: 'Mapa de Clientes', icon: MapPin }
  };

  return (
    <div className="space-y-6">
      {allowedTabs.length > 1 && (
        <div className="surface-card rounded-2xl p-2 flex flex-wrap gap-2 no-print">
          {allowedTabs.map((id) => {
            const Icon = tabMeta[id].icon;
            const active = activeSubTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeSubTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-secondary-theme hover:text-primary-theme hover:bg-slate-800/30'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tabMeta[id].label}
              </button>
            );
          })}
        </div>
      )}

      {activeSubTab === 'partners' && <PartnersPage />}
      {activeSubTab === 'catalog' && allowedTabs.includes('catalog') && <CatalogPage />}
      {activeSubTab === 'map' && allowedTabs.includes('map') && <CustomerMapPage />}
    </div>
  );
}
