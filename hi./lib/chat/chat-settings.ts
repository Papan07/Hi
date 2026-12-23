export type AutoDownloadOption = "Wi-Fi only" | "Always" | "Never";
export type AppLanguageOption = "English" | "Hindi" | "Bengali" | "Spanish";

export interface ChatSettingsData {
  enterKeySends: boolean;
  autoDownloadPhotos: AutoDownloadOption;
  autoDownloadVideos: AutoDownloadOption;
  keepChatsArchived: boolean;
  language: AppLanguageOption;
  archivedThreadIds?: string[];
}

export const AUTO_DOWNLOAD_OPTIONS: AutoDownloadOption[] = [
  "Wi-Fi only",
  "Always",
  "Never",
];

export const LANGUAGE_OPTIONS: AppLanguageOption[] = [
  "English",
  "Hindi",
  "Bengali",
  "Spanish",
];

export const DEFAULT_CHAT_SETTINGS: ChatSettingsData = {
  enterKeySends: true,
  autoDownloadPhotos: "Wi-Fi only",
  autoDownloadVideos: "Wi-Fi only",
  keepChatsArchived: true,
  language: "English",
};

export function normalizeAutoDownload(value: unknown): AutoDownloadOption {
  if (value === "Wi-Fi only" || value === "Always" || value === "Never") {
    return value;
  }
  return "Wi-Fi only";
}

export function normalizeLanguage(value: unknown): AppLanguageOption {
  if (
    value === "English" ||
    value === "Hindi" ||
    value === "Bengali" ||
    value === "Spanish"
  ) {
    return value;
  }
  return "English";
}

export function parseChatSettings(raw: unknown): ChatSettingsData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_CHAT_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const parsed: ChatSettingsData = {
    enterKeySends:
      typeof obj.enterKeySends === "boolean" ? obj.enterKeySends : true,
    autoDownloadPhotos: normalizeAutoDownload(obj.autoDownloadPhotos),
    autoDownloadVideos: normalizeAutoDownload(obj.autoDownloadVideos),
    keepChatsArchived:
      typeof obj.keepChatsArchived === "boolean"
        ? obj.keepChatsArchived
        : true,
    language: normalizeLanguage(obj.language),
  };
  if (Array.isArray(obj.archivedThreadIds)) {
    parsed.archivedThreadIds = Array.from(
      new Set(
        obj.archivedThreadIds.filter(
          (id): id is string => typeof id === "string"
        )
      )
    );
  }
  return parsed;
}

interface NetworkInformationLike {
  type?: string;
  saveData?: boolean;
}

export function shouldAutoDownloadMedia(pref: AutoDownloadOption): boolean {
  if (pref === "Never") return false;
  if (pref === "Always") return true;
  if (typeof navigator === "undefined") return true;

  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  const conn = nav.connection ?? nav.mozConnection ?? nav.webkitConnection;
  if (conn?.saveData) return false;
  if (conn?.type && conn.type === "cellular") return false;
  return true;
}

export interface ChatLocalizedStrings {
  settingsTitle: string;
  chatsTitle: string;
  chatsSubtitle: string;
  displayHeader: string;
  chatWallpaper: string;
  enterKeySends: string;
  enterKeySendsSub: string;
  mediaHeader: string;
  autoDownloadPhotos: string;
  autoDownloadVideos: string;
  historyHeader: string;
  backupChats: string;
  keepChatsArchived: string;
  keepChatsArchivedSub: string;
  languageLabel: string;
  searchChatsPlaceholder: string;
  typeMessagePlaceholder: string;
  archivedLabel: string;
  archiveChat: string;
  unarchiveChat: string;
  backToChats: string;
}

const STRINGS_BY_LANGUAGE: Record<AppLanguageOption, ChatLocalizedStrings> = {
  English: {
    settingsTitle: "Settings",
    chatsTitle: "Chats",
    chatsSubtitle: "Wallpaper, media and chat history.",
    displayHeader: "DISPLAY",
    chatWallpaper: "Chat wallpaper",
    enterKeySends: "Enter key sends",
    enterKeySendsSub: "Press Enter to send a message",
    mediaHeader: "MEDIA",
    autoDownloadPhotos: "Auto-download photos",
    autoDownloadVideos: "Auto-download videos",
    historyHeader: "HISTORY",
    backupChats: "Back up chats",
    keepChatsArchived: "Keep chats archived",
    keepChatsArchivedSub: "Archived chats stay archived on new messages",
    languageLabel: "Language",
    searchChatsPlaceholder: "Search chats...",
    typeMessagePlaceholder: "Type a message",
    archivedLabel: "Archived",
    archiveChat: "Archive chat",
    unarchiveChat: "Unarchive chat",
    backToChats: "Back to chats",
  },
  Hindi: {
    settingsTitle: "सेटिंग्स",
    chatsTitle: "चैट्स",
    chatsSubtitle: "वॉलपेपर, मीडिया और चैट इतिहास।",
    displayHeader: "डिस्प्ले",
    chatWallpaper: "चैट वॉलपेपर",
    enterKeySends: "Enter से संदेश भेजें",
    enterKeySendsSub: "संदेश भेजने के लिए Enter दबाएं",
    mediaHeader: "मीडिया",
    autoDownloadPhotos: "फ़ोटो ऑटो-डाउनलोड",
    autoDownloadVideos: "वीडियो ऑटो-डाउनलोड",
    historyHeader: "इतिहास",
    backupChats: "चैट बैकअप लें",
    keepChatsArchived: "चैट आर्काइव रखें",
    keepChatsArchivedSub: "नए संदेशों पर भी आर्काइव चैट आर्काइव रहेंगी",
    languageLabel: "भाषा",
    searchChatsPlaceholder: "चैट खोजें...",
    typeMessagePlaceholder: "संदेश लिखें",
    archivedLabel: "आर्काइव",
    archiveChat: "चैट आर्काइव करें",
    unarchiveChat: "आर्काइव से हटाएं",
    backToChats: "चैट्स पर लौटें",
  },
  Bengali: {
    settingsTitle: "সেটিংস",
    chatsTitle: "চ্যাটস",
    chatsSubtitle: "ওয়ালপেপার, মিডিয়া এবং চ্যাট ইতিহাস।",
    displayHeader: "ডিসপ্লে",
    chatWallpaper: "চ্যাট ওয়ালপেপার",
    enterKeySends: "Enter চেপে পাঠান",
    enterKeySendsSub: "মেসেজ পাঠাতে Enter চাপুন",
    mediaHeader: "মিডিয়া",
    autoDownloadPhotos: "অটো-ডাউনলোড ফটো",
    autoDownloadVideos: "অটো-ডাউনলোড ভিডিও",
    historyHeader: "ইতিহাস",
    backupChats: "চ্যাট ব্যাকআপ নিন",
    keepChatsArchived: "চ্যাট আর্কাইভ রাখুন",
    keepChatsArchivedSub: "নতুন মেসেজ এলেও আর্কাইভ করা চ্যাট আর্কাইভেই থাকবে",
    languageLabel: "ভাষা",
    searchChatsPlaceholder: "চ্যাট খুঁজুন...",
    typeMessagePlaceholder: "মেসেজ লিখুন",
    archivedLabel: "আর্কাইভ",
    archiveChat: "চ্যাট আর্কাইভ করুন",
    unarchiveChat: "আর্কাইভ সরান",
    backToChats: "চ্যাটে ফিরে যান",
  },
  Spanish: {
    settingsTitle: "Ajustes",
    chatsTitle: "Chats",
    chatsSubtitle: "Fondo, multimedia e historial de chats.",
    displayHeader: "PANTALLA",
    chatWallpaper: "Fondo de chat",
    enterKeySends: "Enter para enviar",
    enterKeySendsSub: "Pulsa Enter para enviar un mensaje",
    mediaHeader: "MULTIMEDIA",
    autoDownloadPhotos: "Descarga automática de fotos",
    autoDownloadVideos: "Descarga automática de videos",
    historyHeader: "HISTORIAL",
    backupChats: "Copia de seguridad",
    keepChatsArchived: "Mantener chats archivados",
    keepChatsArchivedSub: "Los chats archivados siguen archivados con mensajes nuevos",
    languageLabel: "Idioma",
    searchChatsPlaceholder: "Buscar chats...",
    typeMessagePlaceholder: "Escribe un mensaje",
    archivedLabel: "Archivados",
    archiveChat: "Archivar chat",
    unarchiveChat: "Desarchivar chat",
    backToChats: "Volver a chats",
  },
};

export function getChatStrings(lang: AppLanguageOption): ChatLocalizedStrings {
  return STRINGS_BY_LANGUAGE[lang] ?? STRINGS_BY_LANGUAGE.English;
}
