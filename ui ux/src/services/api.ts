import { Streamlit } from "streamlit-component-lib";
import type { z } from "zod";
import {
  CreditWiseServiceError,
  type AnalyticsFilters,
  type ApplicantComparisonRequest,
  type BackendStatus,
  type LoanPredictionRequest,
  type LoanScenarioRequest,
} from "../types";
import { envelope, responses } from "./responses";

type Action = keyof typeof responses;
type Pending = {
  id: string;
  action: Action;
  payload: object;
  resolve: (value: unknown) => void;
  reject: (error: CreditWiseServiceError) => void;
};

const pending: Pending[] = [];
let active: Pending | undefined;
let ready = false;
let timeout: number | undefined;
let readyTimeout: number | undefined;
let status: BackendStatus = { state: "checking", message: "Connecting to backend" };
const statusListeners = new Set<(value: BackendStatus) => void>();

function updateStatus(next: BackendStatus) {
  status = next;
  statusListeners.forEach((listener) => listener(next));
}

export function watchBackend(listener: (value: BackendStatus) => void) {
  statusListeners.add(listener);
  listener(status);
  return () => { statusListeners.delete(listener); };
}

function unavailable() {
  return new CreditWiseServiceError("BACKEND_UNAVAILABLE", "Open CreditWise through its Streamlit host.");
}

function pump() {
  if (!ready || active || !pending.length) return;
  active = pending.shift()!;
  const { id, action, payload } = active;
  timeout = window.setTimeout(() => {
    const expired = active;
    active = undefined;
    expired?.reject(new CreditWiseServiceError("TIMEOUT", "The backend is taking too long. Try again."));
    pump();
  }, 75_000);
  Streamlit.setComponentValue({ id, action, payload });
}

export function connectBridge() {
  if (window.parent === window) return;
  Streamlit.events.addEventListener(Streamlit.RENDER_EVENT, (event) => {
    ready = true;
    window.clearTimeout(readyTimeout);
    readyTimeout = undefined;
    const response: unknown = (event as CustomEvent).detail?.args?.response;
    if (response && typeof response === "object" && "id" in response && response.id === active?.id && active) {
      const request = active;
      active = undefined;
      window.clearTimeout(timeout);
      const parsed = envelope.safeParse(response);
      if (!parsed.success) {
        request.reject(new CreditWiseServiceError("REQUEST_FAILED", "The backend sent an invalid response."));
      } else if (!parsed.data.ok) {
        const { code, message, fields } = parsed.data.error;
        request.reject(new CreditWiseServiceError(code, message, fields));
      } else {
        request.resolve(parsed.data.data);
      }
      if (!pending.length) Streamlit.setComponentValue({ id: request.id, action: "ack" });
    }
    pump();
  });
  Streamlit.setComponentReady();
  Streamlit.setFrameHeight();
}

async function request<A extends Action>(action: A, payload: object = {}): Promise<z.output<(typeof responses)[A]>> {
  try {
    if (window.parent === window) throw unavailable();
    const result = await new Promise<unknown>((resolve, reject) => {
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
        byte.toString(16).padStart(2, "0")).join("");
      pending.push({ id, action, payload, resolve, reject });
      if (!ready && readyTimeout === undefined) {
        readyTimeout = window.setTimeout(() => {
          readyTimeout = undefined;
          pending.splice(0).forEach((entry) => entry.reject(unavailable()));
        }, 10_000);
      }
      pump();
    });
    const response = responses[action].safeParse(result);
    if (!response.success) {
      throw new CreditWiseServiceError("REQUEST_FAILED", "The backend sent an invalid response. Try again.");
    }
    updateStatus({ state: "connected", message: "Backend connected" });
    return response.data as z.output<(typeof responses)[A]>;
  } catch (error) {
    if (error instanceof CreditWiseServiceError &&
        (error.code === "BACKEND_UNAVAILABLE" || error.code === "TIMEOUT")) {
      updateStatus({ state: "disconnected", message: "Backend disconnected" });
    }
    throw error;
  }
}

export const creditWiseApi = {
  getStatus: () => {
    updateStatus({ state: "checking", message: "Connecting to backend" });
    return request("health");
  },
  getDatasetSummary: () => request("dataset_summary"),
  getAnalytics: (filters: AnalyticsFilters) => request("analytics", filters),
  getModelMetadata: () => request("model_info"),
  getImportance: () => request("importance"),
  getMatrix: () => request("matrix"),
  getTree: () => request("tree"),
  predict: (value: LoanPredictionRequest) => request("predict", value),
  runScenarios: (value: LoanScenarioRequest) => request("scenarios", value),
  compareApplicants: (value: ApplicantComparisonRequest) => request("compare", value),
};
