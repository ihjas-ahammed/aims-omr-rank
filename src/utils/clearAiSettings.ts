// AI was removed on 27 December 2026. Browsers that used it before still hold the saved keys and settings.
const OLD_KEYS = [
  'omr_apiKeysList', 'omr_apiKeys', 'omr_liteModel', 'omr_proModel', 'omr_experimentalSplitPrompt',
  'aims_ai_api_key', 'aims_ai_model', 'aims_ai_batch_size', 'aims_gemini_api_key', 'aims_global_ai_api_key',
  'aims_timetable_custom_api_key', 'aims_timetable_custom_model', 'aims_timetable_use_custom_as_primary',
];

export function clearAiSettings() {
  try {
    OLD_KEYS.forEach((key) => localStorage.removeItem(key));
  } catch (e) {}
}
