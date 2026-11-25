// Данные приходят из CMS: сервер кладёт их в window.__RV__ при отдаче страницы (src/frontend/render.ts).

export const REGIONS = {
  dnr: { ru: 'ДНР', en: 'DPR' },
  lnr: { ru: 'ЛНР', en: 'LPR' },
  crimea: { ru: 'Крым', en: 'Crimea' },
  kharkiv: { ru: 'Харьковская обл.', en: 'Kharkov region' },
  odesa: { ru: 'Одесская обл.', en: 'Odessa region' },
  zap: { ru: 'Запорожская обл.', en: 'Zaporozhye region' },
  kherson: { ru: 'Херсонская обл.', en: 'Kherson region' },
  other: { ru: 'Другое', en: 'Other' },
};

export const TYPES = {
  chronicle: { ru: 'Хроника', en: 'Chronicle' },
  source: { ru: 'Первоисточник', en: 'Primary source' },
  witness: { ru: 'Свидетельство', en: 'Testimony' },
  analysis: { ru: 'Аналитика', en: 'Analysis' },
  media: { ru: 'Медиа', en: 'Media' },
};

const RV = window.__RV__ || { stands: [], events: [], testimonies: [], settings: {} };

export const STANDS = RV.stands;
export const EVENTS = RV.events;
export const TESTIMONIES = RV.testimonies;
export const SETTINGS = RV.settings;
export const CURRENT = RV.current;
