import { Autocomplete } from "@react-google-maps/api";
import { useRef } from "react";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onSelect: (data: {
    address: string;
    lat: number;
    lon: number;
  }) => void;
};

export default function AddressSearchInput({
  value,
  onChange,
  onSelect,
}: Props) {
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);

  function onLoad(ac: google.maps.places.Autocomplete) {
    autocompleteRef.current = ac;
  }

  function onPlaceChanged() {
    const ac = autocompleteRef.current;
    if (!ac) return;

    const place = ac.getPlace();
    if (!place.geometry?.location) return;

    onSelect({
      address: place.formatted_address || value,
      lat: place.geometry.location.lat(),
      lon: place.geometry.location.lng(),
    });
  }

  return (
    <Autocomplete onLoad={onLoad} onPlaceChanged={onPlaceChanged}>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Start typing an address…"
        style={{
          width: "100%",
          padding: 10,
          borderRadius: 8,
          border: "1px solid #ccc",
        }}
      />
    </Autocomplete>
  );
}
