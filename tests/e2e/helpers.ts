export type E2EMode = "unconfigured" | "placeholder" | "live";

export const MODE: E2EMode = (process.env.E2E_MODE as E2EMode) || "unconfigured";
