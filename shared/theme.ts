/** The app's look. Dark unless someone chooses light. Kept in a cookie so the first paint is right. */
export type ThemeMode = "dark" | "light";
export const THEME_COOKIE = "wt-theme";
export const DEFAULT_THEME: ThemeMode = "dark";
export const themeFrom = (value: string | undefined): ThemeMode => (value === "light" ? "light" : DEFAULT_THEME);
/** The colour browsers paint around the app, such as a phone's status bar. */
export const BAR_COLOUR: Record<ThemeMode, string> = { dark: "#0e0f1a", light: "#f7f6fb" };
