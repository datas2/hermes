import { useMemo } from 'react';
import { MapPin } from 'lucide-react';
import { useFinanceData } from '../db/hooks';
import { resolvePartnerCoords } from '../lib/geo';
import { GeoMap, type MapMarkerItem } from '../components/GeoMap';

export function CustomerMapPage() {
  const { partners } = useFinanceData();

  const customers = useMemo(
    () => partners.filter((p) => p.role !== 'supplier'),
    [partners]
  );

  const markers = useMemo<MapMarkerItem[]>(() => {
    const list: MapMarkerItem[] = [];
    for (const c of customers) {
      const coords = resolvePartnerCoords(c);
      if (!coords) continue;
      const addr = [c.street, c.streetNumber, c.city, c.state].filter(Boolean).join(', ');
      list.push({
        id: c.id,
        lat: coords.lat,
        lng: coords.lng,
        color: '#10b981',
        title: c.name,
        badge: coords.isApproximate ? 'Localização aproximada (UF)' : 'Endereço exato',
        subtitle: addr || c.contactPerson || ''
      });
    }
    return list;
  }, [customers]);

  const byState = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of customers) {
      const st = c.state?.trim().toUpperCase() || 'Sem UF';
      map.set(st, (map.get(st) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [customers]);

  return (
    <div className="space-y-6">
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-primary-theme flex items-center gap-2">
              <MapPin className="w-5 h-5 text-emerald-400" />
              Distribuição Geográfica de Clientes
            </h3>
            <p className="text-base text-secondary-theme">
              {markers.length} de {customers.length} cliente(s) plotados no mapa. Cadastre CEP/UF em
              Parceiros para posicionar cada cliente.
            </p>
          </div>
        </div>

        <GeoMap markers={markers} heightClass="h-[460px]" />
      </div>

      <div className="surface-card rounded-2xl p-5 space-y-3">
        <h4 className="font-semibold text-primary-theme">Clientes por Estado (UF)</h4>
        <div className="flex flex-wrap gap-2.5">
          {byState.map(([st, count]) => (
            <div key={st} className="surface-elevated rounded-xl px-4 py-2 text-base">
              <span className="font-bold text-cyan-400">{st}</span>
              <span className="text-secondary-theme ml-2">{count} cliente(s)</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
