/**
 * The ONLY source of first-aid tips in the app (CLAUDE.md, SPEC §8.3).
 * Generic, non-diagnostic "ümumi məlumat": no dosing, no condition-specific advice.
 */
export type FirstAidTip = { icon: "people" | "door" | "eye"; az: string; en: string };

export const FIRST_AID_TIPS: FirstAidTip[] = [
  {
    icon: "people",
    az: "Sakit olun və xəstəni tək qoymayın. Ona rahat vəziyyətdə oturmağa və ya uzanmağa kömək edin.",
    en: "Stay calm and do not leave the patient alone. Help them sit or lie in a comfortable position.",
  },
  {
    icon: "door",
    az: "Qapını açın, işığı yandırın və mümkünsə kimsə briqadanı girişdə qarşılasın.",
    en: "Open the door, switch on the lights and, if possible, have someone meet the crew at the entrance.",
  },
  {
    icon: "eye",
    az: "Xəstənin huşunu və nəfəsini izləyin. Vəziyyət pisləşərsə dərhal 103-ə zəng edin.",
    en: "Watch the patient's consciousness and breathing. If the condition worsens, call 103 immediately.",
  },
];
