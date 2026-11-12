/** In-memory session state for the demo (re-login happens on the start screen). */
let onboarded = false;
export const isOnboarded = () => onboarded;
export const markOnboarded = () => {
  onboarded = true;
};
