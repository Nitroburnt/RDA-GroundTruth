'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PORTAL_PAGE_SIZE } from '@/lib/portal-pagination';

export function ListFilters({
  section,
  query,
  status,
  options,
}: {
  section: string;
  query: string;
  status: string;
  options: string[];
}) {
  const router = useRouter();
  const [prevSection, setPrevSection] = useState(section);
  const [text, setText] = useState(query);
  const [selectedStatus, setSelectedStatus] = useState(status);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (prevSection !== section) {
    setPrevSection(section);
    setText(query);
    setSelectedStatus(status);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const navigate = (nextQuery: string, nextStatus: string) => {
    const params = new URLSearchParams({ section });
    const trimmed = nextQuery.trim();
    if (trimmed) params.set('q', trimmed);
    if (nextStatus) params.set('status', nextStatus);
    router.replace('?' + params.toString(), { scroll: false });
  };

  const onQueryChange = (value: string) => {
    setText(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      navigate(value, selectedStatus);
    }, 250);
  };

  const onStatusChange = (value: string) => {
    setSelectedStatus(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    navigate(text, value);
  };

  const onClear = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setText('');
    setSelectedStatus('');
    router.replace('?' + new URLSearchParams({ section }).toString(), { scroll: false });
  };

  return (
    <form
      method="get"
      className="formgrid filterToolbar listFilters"
      onSubmit={event => {
        event.preventDefault();
        if (timerRef.current) clearTimeout(timerRef.current);
        navigate(text, selectedStatus);
      }}
    >
      <input type="hidden" name="section" value={section} />
      <label className="filterSearch">
        Search
        <input
          name="q"
          value={text}
          onChange={event => onQueryChange(event.target.value)}
          placeholder="Type to search..."
          maxLength={150}
        />
      </label>
      {options.length > 1 && (
        <label className="statusFilter">
          Status
          <select name="status" value={selectedStatus} onChange={event => onStatusChange(event.target.value)}>
            <option value="">All statuses</option>
            {options.map(option => (
              <option key={option} value={option}>
                {option.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
      )}
      {(text || selectedStatus) && (
        <div className="inline">
          <button type="button" className="secondary" onClick={onClear}>
            Clear filters
          </button>
        </div>
      )}
    </form>
  );
}

export function ListPager({
  section,
  query,
  status,
  page,
  count,
  extra,
}: {
  section: string;
  query: string;
  status: string;
  page: number;
  count: number;
  extra?: Record<string,string>;
}) {
  const last = Math.max(1, Math.ceil(count / PORTAL_PAGE_SIZE));
  const href = (target: number) => {
    const p = new URLSearchParams({ section, q: query, status, page: String(target) });
    if (extra) for (const [k,v] of Object.entries(extra)) if (v) p.set(k,v);
    return '?' + p.toString();
  };
  if (last <= 1 && page === 1) return null;
  return (
    <nav className="paging" aria-label="List pages">
      {page > 1 && <a href={href(Math.min(page - 1, last))}>Previous</a>}
      <span>
        Page {page} of {last} Â· {count} records
      </span>
      {page < last && <a href={href(page + 1)}>Next</a>}
    </nav>
  );
}

