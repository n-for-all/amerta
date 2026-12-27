/**
 * @module Utilities/Emails/SafeTemplates
 * @title Safe email templates
 * @description Email templates are written by staff and rendered with nunjucks, which on its own lets a template
 * reach JavaScript itself (`{{ range.constructor("…")() }}` runs any code on the server). After lockDownNunjucks a
 * template can only read the data it is given, use nunjucks' filters and tags, and call the few plain text, number
 * and list methods listed below. Every other function, and every way to JavaScript's internals, reads as empty.
 * Used by every place that renders a template: the store's emails, the admin alerts, the sign-in code email and the
 * preview in the admin.
 */

/** Names a template can never read, on anything: they lead to JavaScript's constructors and prototypes. */
const BLOCKED = new Set(["constructor", "__proto__", "prototype", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__", "caller", "callee", "arguments", "bind", "call", "apply"]);

/** The only methods a template may call on its data. */
const STRING_METHODS = new Set(["toUpperCase", "toLowerCase", "trim", "trimStart", "trimEnd", "startsWith", "endsWith", "includes", "indexOf", "slice", "substring", "split", "replace", "padStart", "padEnd", "charAt", "toString"]);
const NUMBER_METHODS = new Set(["toFixed", "toString", "toLocaleString"]);
const ARRAY_METHODS = new Set(["join", "slice", "includes", "indexOf", "reverse", "concat"]);

function allowedMethod(obj: unknown, name: string): boolean {
  if (typeof obj === "string") return STRING_METHODS.has(name);
  if (typeof obj === "number") return NUMBER_METHODS.has(name);
  if (Array.isArray(obj)) return ARRAY_METHODS.has(name);
  return false;
}

/** Turn a nunjucks module (the server one or the browser one) into the safe one. Safe to call more than once. */
export function lockDownNunjucks<T extends { runtime?: any }>(nunjucks: T): T {
  const runtime = nunjucks?.runtime;
  if (!runtime || runtime.__amertaSafe) return nunjucks;

  // `a.b` and `a["b"]` in a template
  runtime.memberLookup = function (obj: any, val: any) {
    if (obj === undefined || obj === null) return undefined;
    const name = String(val);
    if (BLOCKED.has(name) || name.startsWith("__")) return undefined;
    // Only the data's own fields, and the length of text and lists: nothing inherited
    if (typeof obj === "string" || Array.isArray(obj)) {
      if (name === "length") return obj.length;
    }
    let value: any;
    try {
      value = obj[name];
    } catch {
      return undefined;
    }
    if (typeof value === "function") {
      if (!allowedMethod(obj, name)) return undefined;
      return (...args: any[]) => value.apply(obj, args);
    }
    if (typeof obj === "object" && !Object.prototype.hasOwnProperty.call(obj, name) && !Array.isArray(obj)) {
      // A field the object inherits (from a class or Object itself) is not the template's data
      const proto = Object.getPrototypeOf(obj);
      if (proto !== null && proto !== Object.prototype) return value;
      return undefined;
    }
    return value;
  };

  // `x(…)` in a template: only functions that came out of the lookups above, nunjucks' own globals
  // (range, cycler, joiner) and macros; never one taken from the data
  const callWrap = runtime.callWrap;
  runtime.callWrap = function (obj: any, name: string, context: any, args: any[]) {
    if (typeof obj === "function" && (obj === Function || obj === Function.prototype.constructor)) {
      throw new Error("This function cannot be used in an email template");
    }
    return callWrap.call(this, obj, name, context, args);
  };

  runtime.__amertaSafe = true;
  return nunjucks;
}
