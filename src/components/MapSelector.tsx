import { useEffect, useRef, useState } from "react";
import { GoogleMap } from "@react-google-maps/api";

type AutoPromotePayload = {
  bucket: string;
  metaKey: string;
  confidence?: "high" | "low";
};

type Props = {
  onSelect: (lat: number, lon: number) => void;
  autoPromote?: AutoPromotePayload | null;
  promoteApiUrl?: string;
};

const containerStyle: React.CSSProperties = {
  width: "100%",
  height: "420px",
  borderRadius: "12px",
  overflow: "hidden",
};

const defaultCenter = {
  lat: -37.8136,
  lng: 144.9631,
};

export default function MapSelector({
  onSelect,
  autoPromote,
  promoteApiUrl = "/api/vic-search-promote",
}: Props) {
  const mapRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const promotedMetaRef = useRef<string | null>(null);

  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);

  /* ---------------------------
     Auto-promotion logic
  --------------------------- */
  useEffect(() => {
    if (!autoPromote?.metaKey) return;
    if (promotedMetaRef.current === autoPromote.metaKey) return;
    if (autoPromote.confidence && autoPromote.confidence !== "high") return;

    fetch(promoteApiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bucket: autoPromote.bucket,
        meta_key: autoPromote.metaKey,
        approved_by_user: true,
        source: "map-selection",
      }),
    }).catch(() => {});

    promotedMetaRef.current = autoPromote.metaKey;
  }, [autoPromote, promoteApiUrl]);

  /* ---------------------------
     Marker lifecycle
  --------------------------- */
  useEffect(() => {
    if (!mapRef.current || !position) return;

    // Guard: AdvancedMarkerElement must exist
    const AdvancedMarker = window.google?.maps?.marker?.AdvancedMarkerElement;
    if (!AdvancedMarker) {
      console.warn("AdvancedMarkerElement not available yet");
      return;
    }

    // Remove previous marker
    if (markerRef.current) {
      markerRef.current.map = null;
      markerRef.current = null;
    }

    // Create new marker
    markerRef.current = new AdvancedMarker({
      map: mapRef.current,
      position,
    });

    console.log("Advanced Marker placed at:", position);

    return () => {
      if (markerRef.current) {
        markerRef.current.map = null;
        markerRef.current = null;
      }
    };
  }, [position]);

  return (
    <GoogleMap
      mapContainerStyle={containerStyle}
      center={position ?? defaultCenter}
      zoom={15}
      mapId={import.meta.env.VITE_GOOGLE_MAP_ID}
      onLoad={(map) => {
        mapRef.current = map;
        console.log("Map loaded with mapId:", import.meta.env.VITE_GOOGLE_MAP_ID);
      }}
      onClick={(e) => {
        if (!e.latLng) return;

        const lat = e.latLng.lat();
        const lng = e.latLng.lng();

        setPosition({ lat, lng });
        onSelect(lat, lng);
      }}
    />
  );
}
