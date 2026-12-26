import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  color: string;
  title: string;
  subtitle?: string;
  badge?: string;
}

export function GeoMap({
  markers,
  heightClass = 'h-96'
}: {
  markers: MapMarkerItem[];
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-14.235, -51.9253], // Centro do Brasil
      zoom: 4
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (markers.length === 0) {
      map.setView([-14.235, -51.9253], 4);
      return;
    }

    const bounds = L.latLngBounds([]);
    for (const m of markers) {
      const marker = L.circleMarker([m.lat, m.lng], {
        radius: 9,
        color: '#0f172a',
        weight: 2,
        fillColor: m.color,
        fillOpacity: 0.9
      });
      const html = `
        <div style="font-size:14px;line-height:1.4;color:#0f172a;">
          <strong>${m.title}</strong>
          ${m.badge ? `<div><span style="font-weight:600">${m.badge}</span></div>` : ''}
          ${m.subtitle ? `<div>${m.subtitle}</div>` : ''}
        </div>
      `;
      marker.bindPopup(html);
      marker.addTo(layer);
      bounds.extend([m.lat, m.lng]);
    }

    if (markers.length === 1) {
      map.setView([markers[0].lat, markers[0].lng], 11);
    } else {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
    }
  }, [markers]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-theme z-0`}
    />
  );
}
