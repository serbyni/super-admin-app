/** Shared class lists of the marketing pages (theme tokens only). */

const focus =
  "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none";

export const BTN_PRIMARY = `inline-flex cursor-pointer items-center justify-center gap-xs rounded-full bg-primary px-lg py-sm font-semibold text-on-primary shadow-button-warm transition-colors duration-200 hover:bg-primary-container hover:text-on-primary-container ${focus}`;

export const BTN_PRIMARY_LG = `${BTN_PRIMARY} px-xl py-md text-body-lg`;

export const BTN_SECONDARY = `inline-flex cursor-pointer items-center justify-center gap-xs rounded-full border border-outline-variant bg-surface-container-lowest px-lg py-sm font-semibold text-primary transition-colors duration-200 hover:bg-secondary-container ${focus}`;

export const BTN_SECONDARY_LG = `${BTN_SECONDARY} px-xl py-md text-body-lg`;

export const LINK_FOCUS = focus;

/** Section frame: centred, max width, generous vertical rhythm. */
export const SECTION =
  "mx-auto w-full max-w-7xl px-gutter py-section lg:px-container-margin-desktop";
