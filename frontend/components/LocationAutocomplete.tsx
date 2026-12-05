'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MapPin, Loader2, X, Compass, ExternalLink, Check } from 'lucide-react';

export interface LocationSuggestion {
  venue_address: string;
  city: string;
  latitude: number;
  longitude: number;
  google_maps_url: string;
  name?: string;
  formatted_subtitle?: string;
  source: 'geoapify' | 'photon';
}

export interface LocationAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelectLocation: (location: LocationSuggestion) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
}

export default function LocationAutocomplete({
  value,
  onChange,
  onSelectLocation,
  placeholder = 'Type an area, landmark, or street address...',
  className = '',
  disabled = false,
  required = false,
  id = 'location-autocomplete'
}: LocationAutocompleteProps) {
  const [query, setQuery] = useState(value || '');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [activeProvider, setActiveProvider] = useState<'geoapify' | 'photon'>('photon');

  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync internal query with prop value
  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  // Click outside listener to dismiss suggestions
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 350ms debounce effect for address autocomplete lookup
  useEffect(() => {
    if (!query || query.trim().length < 2) {
      setSuggestions([]);
      setIsOpen(false);
      setLoading(false);
      return;
    }

    // Do not search if the query already matches the selected value exactly
    const timer = setTimeout(() => {
      fetchLocationSuggestions(query.trim());
    }, 350);

    return () => clearTimeout(timer);
  }, [query]);

  const fetchLocationSuggestions = async (searchQuery: string) => {
    try {
      setLoading(true);
      const geoapifyKey = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;

      if (geoapifyKey && geoapifyKey.trim().length > 0) {
        // Provider 1: Geoapify
        setActiveProvider('geoapify');
        const url = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
          searchQuery
        )}&filter=countrycode:in&limit=5&apiKey=${encodeURIComponent(geoapifyKey)}`;

        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const results: LocationSuggestion[] = (data.features || []).map((f: any) => {
            const props = f.properties || {};
            const lon = f.geometry?.coordinates?.[0] ?? props.lon;
            const lat = f.geometry?.coordinates?.[1] ?? props.lat;
            const city = props.city || props.county || props.state_district || props.state || '';
            const venue_address =
              props.formatted ||
              [props.address_line1, props.address_line2].filter(Boolean).join(', ');
            const google_maps_url = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;

            return {
              venue_address,
              city,
              latitude: Number(lat),
              longitude: Number(lon),
              google_maps_url,
              name: props.name || props.address_line1 || city,
              formatted_subtitle: [props.city, props.state, props.postcode, props.country]
                .filter(Boolean)
                .join(', '),
              source: 'geoapify' as const
            };
          });

          setSuggestions(results);
          setIsOpen(results.length > 0);
          setSelectedIndex(-1);
          setLoading(false);
          return;
        }
      }

      // Provider 2: Free OpenStreetMap Photon API (zero-key, biased to NCR/India)
      setActiveProvider('photon');
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
        searchQuery
      )}&limit=5&lat=28.4595&lon=77.0266`;

      const photonRes = await fetch(photonUrl);
      if (photonRes.ok) {
        const pData = await photonRes.json();
        const results: LocationSuggestion[] = (pData.features || []).map((f: any) => {
          const props = f.properties || {};
          const lon = f.geometry?.coordinates?.[0];
          const lat = f.geometry?.coordinates?.[1];

          const city =
            props.city ||
            props.town ||
            props.village ||
            props.district ||
            props.county ||
            props.state ||
            '';

          const addressParts = [
            props.name,
            props.street ? `${props.housenumber ? props.housenumber + ' ' : ''}${props.street}` : '',
            props.district || props.suburb,
            props.city,
            props.state,
            props.postcode,
            props.country
          ].filter(Boolean);

          const uniqueParts = addressParts.filter((item, pos, self) => self.indexOf(item) === pos);
          const venue_address = uniqueParts.join(', ');
          const google_maps_url = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;

          const subParts = [props.district || props.suburb, city, props.state, props.postcode].filter(
            Boolean
          );
          const formatted_subtitle = subParts
            .filter((item, pos, self) => self.indexOf(item) === pos)
            .join(', ');

          return {
            venue_address,
            city,
            latitude: Number(lat),
            longitude: Number(lon),
            google_maps_url,
            name: props.name || city || venue_address,
            formatted_subtitle,
            source: 'photon' as const
          };
        });

        setSuggestions(results);
        setIsOpen(results.length > 0);
        setSelectedIndex(-1);
      } else {
        setSuggestions([]);
        setIsOpen(false);
      }
    } catch (err) {
      console.warn('Location autocomplete fetch failed (fallback enabled):', err);
      setSuggestions([]);
      setIsOpen(false);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (item: LocationSuggestion) => {
    setQuery(item.venue_address);
    onChange(item.venue_address);
    onSelectLocation(item);
    setIsOpen(false);
    setSuggestions([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
        e.preventDefault();
        handleSelect(suggestions[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const handleClear = () => {
    setQuery('');
    onChange('');
    setSuggestions([]);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={wrapperRef} className={`relative w-full ${className}`}>
      {/* Input container */}
      <div className="relative flex items-center">
        <div className="absolute left-3.5 text-slate-400 pointer-events-none flex items-center">
          {loading ? (
            <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
          ) : (
            <MapPin className="w-4 h-4 text-emerald-400" />
          )}
        </div>

        <input
          ref={inputRef}
          id={id}
          type="text"
          value={query}
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
            onChange(e.target.value);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full bg-slate-950 text-white pl-10 pr-9 py-2.5 rounded-xl border border-slate-800 hover:border-slate-700 focus:border-emerald-500 text-sm focus:outline-none transition-colors placeholder:text-slate-400 shadow-inner"
        />

        {query && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-2.5 p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
            title="Clear address"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Autocomplete Dropdown List */}
      {isOpen && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="px-3 py-1.5 bg-slate-950/80 border-b border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1 font-medium">
              <Compass className="w-3 h-3 text-emerald-400" />
              Venue &amp; Area Suggestions
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-emerald-400 font-mono">
              {activeProvider === 'geoapify' ? 'Geoapify' : 'OpenStreetMap (Free)'}
            </span>
          </div>

          <ul className="max-h-64 overflow-y-auto divide-y divide-slate-800/60 py-1">
            {suggestions.map((item, index) => {
              const isSelected = index === selectedIndex;
              return (
                <li
                  key={`${item.latitude}-${item.longitude}-${index}`}
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`px-3.5 py-2.5 cursor-pointer flex items-start gap-2.5 transition-colors ${
                    isSelected
                      ? 'bg-emerald-500/15 text-white'
                      : 'hover:bg-slate-800/60 text-slate-200'
                  }`}
                >
                  <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-white truncate flex items-center gap-2">
                      <span>{item.name || item.venue_address}</span>
                      {item.city && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          {item.city}
                        </span>
                      )}
                    </div>
                    {item.formatted_subtitle && (
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {item.formatted_subtitle}
                      </p>
                    )}
                  </div>
                  {isSelected && (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
