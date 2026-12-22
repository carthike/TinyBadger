import type {
  CheckOperator,
  CheckTarget,
  HttpResponsePayload,
  ResponseCheck,
} from "../types";
import { createId, extractValueFromResponse } from "./http";

export const OPERATORS_BY_TARGET: Record<CheckTarget, CheckOperator[]> = {
  status: ["==", "!=", "<", ">"],
  latency_ms: ["<", "<=", ">"],
  header: ["exists", "contains", "=="],
  json_path: ["exists", "==", "!=", "contains"],
};

export function createEmptyCheck(target: CheckTarget = "status"): ResponseCheck {
  return {
    id: createId("chk"),
    enabled: true,
    target,
    field: target === "header" ? "content-type" : target === "json_path" ? "json.id" : "",
    operator: OPERATORS_BY_TARGET[target][0],
    expected: target === "status" ? "200" : target === "latency_ms" ? "500" : "",
  };
}

export interface CheckResult {
  id: string;
  label: string;
  passed: boolean;
  actual: string;
  expectedLabel: string;
}

export interface CheckEvaluationSummary {
  total: number;
  passed: number;
  failed: number;
  results: CheckResult[];
}

function compareValues(
  actual: string,
  operator: CheckOperator,
  expected: string,
  exists: boolean,
): boolean {
  if (operator === "exists") return exists;
  if (!exists) return false;

  const numA = Number(actual);
  const numB = Number(expected);
  const bothNumeric =
    actual.trim() !== "" &&
    expected.trim() !== "" &&
    Number.isFinite(numA) &&
    Number.isFinite(numB);

  switch (operator) {
    case "==":
      return bothNumeric ? numA === numB : actual === expected;
    case "!=":
      return bothNumeric ? numA !== numB : actual !== expected;
    case "<":
      return bothNumeric ? numA < numB : actual < expected;
    case "<=":
      return bothNumeric ? numA <= numB : actual <= expected;
    case ">":
      return bothNumeric ? numA > numB : actual > expected;
    case "contains":
      return actual.toLowerCase().includes(expected.toLowerCase());
    default:
      return false;
  }
}

export function evaluateChecks(
  checks: ResponseCheck[],
  response: HttpResponsePayload,
): CheckEvaluationSummary {
  const results: CheckResult[] = [];

  for (const check of checks) {
    if (!check.enabled) continue;

    let label = "";
    let actual = "";
    let exists = false;

    if (check.target === "status") {
      label = "status";
      actual = String(response.status);
      exists = true;
    } else if (check.target === "latency_ms") {
      label = "latency_ms";
      actual = String(response.latency_ms);
      exists = true;
    } else if (check.target === "header") {
      const name = check.field.trim();
      label = `header:${name}`;
      const match = response.headers.find(
        (h) => h.key.toLowerCase() === name.toLowerCase(),
      );
      exists = Boolean(match);
      actual = match ? match.value : "<missing>";
    } else {
      const path = check.field.trim();
      label = `json:${path}`;
      const extracted = extractValueFromResponse(response, path);
      exists = extracted.found;
      actual = extracted.found ? extracted.value : "<missing>";
    }

    const passed = compareValues(
      exists ? actual : "",
      check.operator,
      check.expected,
      exists,
    );
    const expectedLabel =
      check.operator === "exists"
        ? "exists"
        : `${check.operator} ${check.expected}`;

    results.push({
      id: check.id,
      label,
      passed,
      actual,
      expectedLabel,
    });
  }

  const passed = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  };
}
