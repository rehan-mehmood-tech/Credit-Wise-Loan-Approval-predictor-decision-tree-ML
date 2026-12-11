import { useEffect, useRef, useState } from "react";

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "CreditWise could not complete the request. Try again.";

export function useResource<T>(load: () => Promise<T>, delay = 0) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    source: typeof load;
    attempt: number;
    data?: T;
    error?: string;
  }>();

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const data = await load();
        if (!cancelled) setState({ source: load, attempt, data });
      } catch (error) {
        if (!cancelled) {
          setState((previous) => ({
            source: load, attempt, data: previous?.source === load ? previous.data : undefined,
            error: errorMessage(error),
          }));
        }
      }
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [load, attempt, delay]);

  const current = state?.source === load ? state : undefined;
  return {
    data: current?.data,
    error: current?.attempt === attempt ? current.error : undefined,
    loading: current?.attempt !== attempt,
    retry: () => setAttempt((value) => value + 1),
  };
}

export function useSubmission<T>() {
  const [result, setResult] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  const clear = () => {
    setResult(undefined);
    setError("");
  };

  const run = async (submit: () => Promise<T>, handleError: (error: unknown) => void) => {
    if (submitting.current) return;
    submitting.current = true;
    clear();
    setLoading(true);
    try {
      setResult(await submit());
    } catch (error) {
      setError(errorMessage(error));
      handleError(error);
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return { result, error, loading, run, clear };
}
