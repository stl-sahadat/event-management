// Module: Trainee Sanitizer Interceptor
// Purpose: Global & Route-level response interceptor that strictly redacts internal evaluation fields
// Key Features: Iterative deep search & removal of stars, rating, red_flag, internalNotes, callLog, fail-closed 500 guard

import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  InternalServerErrorException,
  Logger,
} from "@nestjs/common";
import { Observable } from "rxjs";
import { map } from "rxjs/operators";

export const FORBIDDEN_KEY_PATTERNS = [
  /^stars?$/i,
  /^ratings?$/i,
  /^star_?ratings?$/i,
  /^rating_?snapshots?$/i,
  /^red_?flags?$/i,
  /^internal_?notes?$/i,
  /^call_?logs?$/i,
  /^gps(_?locations?|_?coords?|_?coordinates?)?$/i,
  /^latitude$/i,
  /^longitude$/i,
];

/**
 * Checks if a key matches any forbidden internal evaluation identifier
 * (e.g. stars, rating, redFlag, red_flag, internalNotes, internal_notes, callLog, call_log).
 */
export function isForbiddenKey(key: string): boolean {
  if (typeof key !== "string") return false;
  return FORBIDDEN_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

function isExpressStreamOrResponse(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const obj = data as Record<string, any>;
  return (
    typeof obj.setHeader === "function" ||
    typeof obj.writeHead === "function" ||
    typeof obj.pipe === "function"
  );
}

function isPrismaDecimal(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const obj = data as Record<string, any>;
  const ctor = obj.constructor as
    { name?: string; isDecimal?: (v: unknown) => boolean } | undefined;
  if (typeof ctor?.isDecimal === "function" && ctor.isDecimal(obj)) {
    return true;
  }
  return (
    ctor?.name === "Decimal" &&
    Array.isArray(obj.d) &&
    typeof obj.s === "number" &&
    typeof obj.e === "number" &&
    typeof obj.toFixed === "function"
  );
}

function isPreservedLeafObject(data: unknown): boolean {
  return (
    data instanceof Date ||
    data instanceof Uint8Array ||
    (typeof Buffer !== "undefined" && Buffer.isBuffer(data)) ||
    data instanceof RegExp ||
    isExpressStreamOrResponse(data) ||
    isPrismaDecimal(data)
  );
}

type WorkItem =
  | { kind: "object"; source: Record<string, any>; target: Record<string, any> }
  | { kind: "array"; source: any[]; target: any[] }
  | { kind: "map"; source: Map<any, any>; target: Map<any, any> }
  | { kind: "set"; source: Set<any>; target: Set<any> };

function prepareSanitizeNode(
  rawData: unknown,
  seenMap: WeakMap<object, any>,
  stack: WorkItem[],
  toJsonActive: WeakSet<object>,
): any {
  let current = rawData;

  while (true) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== "object"
    ) {
      return current;
    }

    if (isPreservedLeafObject(current)) {
      return current;
    }

    const obj = current as object;
    if (seenMap.has(obj)) {
      return seenMap.get(obj);
    }

    // Unwrap custom class instances implementing toJSON() so hidden getters/fields cannot bypass sanitization
    const maybeToJson = (current as Record<string, any>).toJSON;
    if (typeof maybeToJson === "function") {
      if (toJsonActive.has(obj)) {
        return {};
      }
      toJsonActive.add(obj);
      const plain = maybeToJson.call(current);
      if (plain && typeof plain === "object" && plain === current) {
        // Guard against pathological toJSON() returning `this`: clone own props
        break;
      }
      current = plain;
      continue;
    }
    break;
  }

  const obj = current as object;
  if (seenMap.has(obj)) {
    return seenMap.get(obj);
  }

  if (Array.isArray(current)) {
    const outArr: any[] = new Array(current.length);
    seenMap.set(obj, outArr);
    stack.push({ kind: "array", source: current, target: outArr });
    return outArr;
  }

  if (current instanceof Map) {
    const outMap = new Map<any, any>();
    seenMap.set(obj, outMap);
    stack.push({ kind: "map", source: current, target: outMap });
    return outMap;
  }

  if (current instanceof Set) {
    const outSet = new Set<any>();
    seenMap.set(obj, outSet);
    stack.push({ kind: "set", source: current, target: outSet });
    return outSet;
  }

  const outObj: Record<string, any> = {};
  seenMap.set(obj, outObj);
  stack.push({
    kind: "object",
    source: current as Record<string, any>,
    target: outObj,
  });
  return outObj;
}

/**
 * Iteratively deep-sanitizes any object graph (arrays, Maps, Sets, custom toJSON classes, circular refs, 10k+ nesting),
 * stripping any key that matches forbidden internal evaluation fields.
 * Preserves Date, Buffer, TypedArray, RegExp, BigInt, Prisma Decimal, and HTTP ServerResponse/Stream objects intact.
 */
export function sanitizeForbiddenKeys<T>(data: T): T {
  const seenMap = new WeakMap<object, any>();
  const toJsonActive = new WeakSet<object>();
  const stack: WorkItem[] = [];

  const root = prepareSanitizeNode(data, seenMap, stack, toJsonActive);

  while (stack.length > 0) {
    const item = stack.pop()!;

    if (item.kind === "object") {
      for (const [key, value] of Object.entries(item.source)) {
        if (isForbiddenKey(key)) {
          continue;
        }
        item.target[key] = prepareSanitizeNode(
          value,
          seenMap,
          stack,
          toJsonActive,
        );
      }
    } else if (item.kind === "array") {
      for (let i = 0; i < item.source.length; i++) {
        item.target[i] = prepareSanitizeNode(
          item.source[i],
          seenMap,
          stack,
          toJsonActive,
        );
      }
    } else if (item.kind === "map") {
      for (const [k, v] of item.source.entries()) {
        if (typeof k === "string" && isForbiddenKey(k)) {
          continue;
        }
        const safeKey = prepareSanitizeNode(k, seenMap, stack, toJsonActive);
        const safeVal = prepareSanitizeNode(v, seenMap, stack, toJsonActive);
        item.target.set(safeKey, safeVal);
      }
    } else if (item.kind === "set") {
      for (const v of item.source.values()) {
        item.target.add(prepareSanitizeNode(v, seenMap, stack, toJsonActive));
      }
    }
  }

  return root as T;
}

/**
 * Iteratively deep-searches for any forbidden keys in an object tree (handles deep nesting, Map, Set, circular refs).
 * Returns an array of paths where forbidden keys were found.
 */
export function findForbiddenKeys(data: any, rootPath: string = ""): string[] {
  const violations: string[] = [];
  const seen = new WeakSet<object>();
  const stack: Array<{ node: any; path: string }> = [
    { node: data, path: rootPath },
  ];

  while (stack.length > 0) {
    const { node, path: currentPath } = stack.pop()!;

    if (
      node === null ||
      node === undefined ||
      typeof node !== "object" ||
      isPreservedLeafObject(node)
    ) {
      continue;
    }

    if (seen.has(node)) {
      continue;
    }
    seen.add(node);

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        stack.push({ node: node[i], path: `${currentPath}[${i}]` });
      }
      continue;
    }

    if (node instanceof Map) {
      for (const [k, v] of node.entries()) {
        const keyStr = typeof k === "string" ? k : String(k);
        const keyPath = currentPath
          ? `${currentPath}.Map(${keyStr})`
          : `Map(${keyStr})`;
        if (typeof k === "string" && isForbiddenKey(k)) {
          violations.push(keyPath);
        }
        stack.push({ node: v, path: keyPath });
      }
      continue;
    }

    if (node instanceof Set) {
      let idx = 0;
      for (const v of node.values()) {
        stack.push({ node: v, path: `${currentPath}.Set[${idx}]` });
        idx++;
      }
      continue;
    }

    for (const [key, value] of Object.entries(node)) {
      const keyPath = currentPath ? `${currentPath}.${key}` : key;
      if (isForbiddenKey(key)) {
        violations.push(keyPath);
      }
      stack.push({ node: value, path: keyPath });
    }
  }

  return violations;
}

@Injectable()
export class TraineeSanitizerInterceptor implements NestInterceptor {
  private readonly logger = new Logger(TraineeSanitizerInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const http = context.switchToHttp();
    const req = http.getRequest();
    const url = req?.url || "";
    const userRole =
      typeof req?.user?.role === "string" ? req.user.role.toLowerCase() : "";
    const isAdmin = userRole === "admin" || userRole === "super_admin";

    // Trainee-facing routes, public unauthenticated requests, and trainee-authenticated requests MUST be sanitized
    const isTraineeFacing =
      !isAdmin ||
      url.includes("/trainee") ||
      url.includes("/resources") ||
      url.includes("/magic");

    return next.handle().pipe(
      map((data) => {
        if (isTraineeFacing && data !== null && data !== undefined) {
          try {
            const sanitized = sanitizeForbiddenKeys(data);
            const leaks = findForbiddenKeys(sanitized);
            if (leaks.length > 0) {
              this.logger.error(
                `Sanitizer post-check detected forbidden keys on ${url}: ${leaks.join(", ")}`,
              );
              throw new InternalServerErrorException("Internal server error");
            }
            return sanitized;
          } catch (err: any) {
            if (err instanceof InternalServerErrorException) {
              throw err;
            }
            this.logger.error(
              `Fail-closed sanitization error on ${url}: ${err?.message || "unknown error"}`,
            );
            throw new InternalServerErrorException("Internal server error");
          }
        }
        return data;
      }),
    );
  }
}
