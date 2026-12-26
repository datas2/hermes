import { useMemo } from 'react';
import { MapPin } from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { resolvePartnerCoords } from '../lib/geo';
import { GeoMap, type MapMarkerItem } from '../components/GeoMap';

export function OperationsMapPage() {
  const { workOrders, tickets, partners } = useFinanceData();
  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  const markers = useMemo<MapMarkerItem[]>(() => {
    const list: MapMarkerItem[] = [];

    for (const w of workOrders) {
      if (w.stage === 'done' || !w.partnerId) continue;
      const p = partnerMap.get(w.partnerId);
      if (!p) continue;
      const coords = resolvePartnerCoords(p);
      if (!coords) continue;
      list.push({
        id: `wo-${w.id}`,
        lat: coords.lat,
        lng: coords.lng,
        color: '#06b6d4',
        title: `${w.code} — ${w.title}`,
        badge: 'OS / Projeto Ativo',
        subtitle: `${p.name} • ${[p.city, p.state].filter(Boolean).join('/')}`
      });
    }

    for (const t of tickets) {
      if (t.status === 'resolved') continue;
      const p = partnerMap.get(t.partnerId);
      if (!p) continue;
      const coords = resolvePartnerCoords(p);
      if (!coords) continue;
      list.push({
        id: `tk-${t.id}`,
        lat: coords.lat + 0.01,
        lng: coords.lng + 0.01,
        color: t.priority === 'critical' || t.priority === 'high' ? '#f43f5e' : '#f59e0b',
        title: `${t.code} — ${t.title}`,
        badge: `Chamado (${t.priority})`,
        subtitle: `${p.name} • ${[p.city, p.state].filter(Boolean).join('/')}`
      });
    }

    return list;
  }, [workOrders, tickets, partnerMap]);

  return (
    <div className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
            <MapPin className="w-5 h-5 text-cyan-400" />
            Mapa Operacional — Onde está cada entrega e chamado
          </h3>
          <p className="text-base text-secondary-theme">
            Azul: OSs/Projetos ativos • Laranja/Vermelho: Chamados em aberto.
          </p>
        </div>
        <span className="text-base text-muted-theme">{markers.length} ponto(s) no mapa</span>
      </div>

      <GeoMap markers={markers} heightClass="h-[480px]" />
    </div>
  );
}
