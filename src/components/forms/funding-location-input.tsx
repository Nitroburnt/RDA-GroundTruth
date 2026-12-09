'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { LocationSuggestion } from '@/lib/location-search';

export default function FundingLocationInput() {
  const id = useId();
  const listId = id + '-suggestions';
  const input = useRef<HTMLInputElement>(null);
  const activeOption = useRef<HTMLLIElement>(null);
  const [value, setValue] = useState('');
  const [selected, setSelected] = useState<LocationSuggestion | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [results, setResults] = useState<{query:string; suggestions:LocationSuggestion[]; failed?:boolean}>({query:'',suggestions:[]});
  const query=value.trim();
  const suggestions = results.query===query ? results.suggestions : [];
  const searching = results.query!==query;
  const failed = results.query===query && results.failed;
  const showSuggestions = open && !!value.trim();
  const showList = showSuggestions && suggestions.length > 0;

  useEffect(() => {
    if(!open||!query)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const response=await fetch('/api/locations?'+new URLSearchParams({q:query}),{signal:controller.signal});
        if(!response.ok)throw new Error();
        const data=await response.json() as {locations:LocationSuggestion[]};
        if(!controller.signal.aborted)setResults({query,suggestions:data.locations});
      } catch {
        if(!controller.signal.aborted)setResults({query,suggestions:[],failed:true});
      }
    },150);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[query,open]);

  useEffect(() => {
    input.current?.setCustomValidity(value && value !== selected?.name ? 'Choose a location from the suggestions.' : '');
  }, [value, selected]);

  useEffect(() => {
    activeOption.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function choose(location: LocationSuggestion) {
    input.current?.setCustomValidity('');
    input.current?.removeAttribute('aria-invalid');
    setValue(location.name);
    setSelected(location);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && showSuggestions) {
      event.preventDefault();
      close();
    } else if (suggestions.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      setOpen(true);
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex(index => index < 0 && direction < 0
        ? suggestions.length - 1
        : (index + direction + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter' && showSuggestions) {
      event.preventDefault();
      const location = suggestions[activeIndex] ?? (suggestions.length === 1 ? suggestions[0] : undefined);
      if (location) choose(location);
    }
  }

  return <div className="locationAutocomplete">
    <label htmlFor={id}>Preferred location</label>
    <div className="locationAutocompleteField">
      <input
        ref={input}
        id={id}
        name="location"
        role="combobox"
        required
        autoComplete="off"
        placeholder="Search for a place"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && activeIndex >= 0 ? listId + '-' + activeIndex : undefined}
        aria-describedby="funding-location-help"
        value={value}
        onChange={event => {
          setValue(event.target.value);
          setSelected(null);
          setActiveIndex(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(value !== selected?.name)}
        onBlur={close}
        onKeyDown={onKeyDown}
      />
      <input type="hidden" name="locationId" value={selected?.id ?? ''}/>
      <ul className="locationSuggestions" id={listId} role="listbox" aria-label="Location suggestions" hidden={!showList}>
        {showList && suggestions.map((location, index) =>
          <li
            key={location.id}
            id={listId + '-' + index}
            ref={index === activeIndex ? activeOption : undefined}
            role="option"
            aria-selected={index === activeIndex}
            onMouseDown={event => event.preventDefault()}
            onClick={() => choose(location)}
          ><span>{location.name}</span><small>{location.context}</small></li>
        )}
      </ul>
      {showSuggestions && !suggestions.length && <div className="locationSuggestions locationNoResults" role="status">
        {searching?'Searching places…':failed?'Location search is unavailable. Try again.':'No matching places.'}
      </div>}
    </div>
    {selected&&<small className="locationSelection">{selected.context}</small>}
  </div>;
}
