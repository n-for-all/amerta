import { Config, Payload, PayloadRequest } from "payload";
import React from "react";

export interface AmertaAppHooks {
  onOrderPaid?: (order: any, previousOrder: any, payload: Payload) => Promise<void>;
  onOrderCreated?: (order: any, payload: Payload) => Promise<void>;
  onOrderCancelled?: (order: any, previousOrder: any, payload: Payload) => Promise<void>;
  onCustomerCreated?: (customer: any, payload: Payload) => Promise<void>;
}

/** A tool an app offers to the shop's AI tools (MCP). `parameters` is a zod (v3) shape, as the MCP plugin expects. */
export interface AmertaAiTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  handler: (args: Record<string, unknown>, req: PayloadRequest) => Promise<{ content: { type: "text"; text: string }[] }>;
}

export interface StorefrontExtension {
  target: string;
  Component: React.ComponentType<any>;
}

export interface AmertaApp {
  /** The human-readable name of the app */
  name: string;
  /** Unique identifier for the app (e.g., 'google-merchant', 'loyalty') */
  slug: string;
  /** Short description of what the app does */
  description: string;
  /** Version string */
  version: string;
  /** Navigation details to inject a link in the Payload admin sidebar */
  adminNavigation?: {
    /** The text to display in the menu: plain text, or one per admin language (S("key") from the admin dictionary) */
    label: string | Record<string, string>;
    /** The path to navigate to (e.g., '/admin/google-merchant') */
    path: string;
  };
  /** Lifecycle backend hooks */
  hooks?: AmertaAppHooks;
  /** Frontend UI extensions rendered into AppSlots */
  storefrontExtensions?: StorefrontExtension[];
  /** Optional: Modify the Payload config dynamically */
  extendConfig?: (config: Config) => Config;
  /** Tools for the shop's AI tools (MCP). Each one gets its own switch on the AI key, off until switched on. */
  aiTools?: AmertaAiTool[];
}

