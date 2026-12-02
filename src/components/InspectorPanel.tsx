/**
 * Backwards-compatible entry point.
 *
 * The inspector was split into a shell ({@link ./inspector/InspectorPanel}) and
 * one component per accordion section. Imports from this path keep working.
 */
export { InspectorPanel } from './inspector/InspectorPanel';
export type { InspectorFocusRequest, InspectorPanelProps } from './inspector/InspectorPanel';
