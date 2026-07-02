// Plausible analytics, loaded by the snippet in index.html.
interface Window {
  plausible?: (event: string, options?: Record<string, unknown>) => void;
}
