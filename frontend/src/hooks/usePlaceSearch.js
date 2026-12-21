import { useCallback, useEffect, useRef, useState } from 'react';
import { TRIP_LIMITS } from '../config/constants.js';
import { searchPlaces as defaultSearchPlaces } from '../api/geocodeApi.js';
import { ApiError } from '../api/errors.js';

const COPY = Object.freeze({
  short: 'Enter at least 3 characters, or paste coordinates.',
  empty: 'No matches. Try a city and state, or paste coordinates.',
  unavailable: 'Search unavailable. Paste coordinates instead.',
});

/**
 * Explicit Nominatim search state. It never searches while the user types.
 * @param {{searchPlaces?: typeof defaultSearchPlaces}} [options]
 */
export function usePlaceSearch({ searchPlaces = defaultSearchPlaces } = {}) {
  const [status, setStatus] = useState('idle');
  const [results, setResults] = useState([]);
  const [message, setMessage] = useState('');
  const sequenceRef = useRef(0);
  const controllerRef = useRef(null);

  const clear = useCallback(() => {
    sequenceRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStatus('idle');
    setResults([]);
    setMessage('');
  }, []);

  const search = useCallback(async (query) => {
    const trimmed = typeof query === 'string' ? query.trim() : '';
    if (trimmed.length < TRIP_LIMITS.minimumSearchLength) {
      setStatus('idle');
      setResults([]);
      setMessage(COPY.short);
      return [];
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const sequence = ++sequenceRef.current;
    setStatus('searching');
    setResults([]);
    setMessage('');

    try {
      const places = await searchPlaces(trimmed, { signal: controller.signal });
      if (sequence !== sequenceRef.current || controller.signal.aborted) return [];
      setResults(places);
      setStatus(places.length ? 'results' : 'empty');
      setMessage(places.length ? '' : COPY.empty);
      return places;
    } catch (error) {
      if (sequence !== sequenceRef.current || error instanceof ApiError && error.kind === 'aborted') return [];
      setResults([]);
      setStatus('error');
      setMessage(COPY.unavailable);
      return [];
    }
  }, [searchPlaces]);

  useEffect(() => () => {
    sequenceRef.current += 1;
    controllerRef.current?.abort();
  }, []);

  return { status, results, message, search, clear };
}
