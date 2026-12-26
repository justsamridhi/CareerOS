import { useCallback, useEffect, useState } from "react";
import { Check, Globe, Loader2, Search } from "lucide-react";
import {
  languageApi,
  type LanguageEntryDto,
  type LanguagePreferenceDto,
  type ScriptPreference,
  type SupportedLanguageCode,
} from "../../services/languageApi";
import { useCareerStore } from "../../store/useCareerStore";

export function LanguagePreferencesPanel() {
  const { user, authStatus } = useCareerStore();
  const isAuthenticated = authStatus === "authenticated" && Boolean(user);

  const [languages, setLanguages] = useState<LanguageEntryDto[]>([]);
  const [search, setSearch] = useState("");
  const [prefs, setPrefs] = useState<LanguagePreferenceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const regRes = await languageApi.getRegistry();
    if (regRes.ok) {
      setLanguages(regRes.data.languages);
    } else {
      setError(regRes.message);
    }

    if (isAuthenticated) {
      const prefRes = await languageApi.getPreferences();
      if (prefRes.ok) {
        setPrefs(prefRes.data.preferences);
      }
    }
    setLoading(false);
  }, [isAuthenticated]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const savePrefs = async (patch: Partial<Omit<LanguagePreferenceDto, "updatedAt">>) => {
    if (!isAuthenticated) {
      setNotice("Sign in to save your language preferences across sessions.");
      return;
    }
    setSaving(true);
    setNotice(null);
    setError(null);
    const res = await languageApi.updatePreferences(patch);
    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setPrefs(res.data.preferences);
    setNotice("Language preferences saved.");
  };

  const selectedPractice: SupportedLanguageCode = prefs?.preferredPracticeLanguage ?? "en-IN";
  const selectedUi: SupportedLanguageCode = prefs?.uiLanguage ?? "en-IN";
  const selectedScript: ScriptPreference = prefs?.preferredOutputScript ?? "native";

  const filteredLanguages = languages.filter((lang) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      lang.displayName.toLowerCase().includes(q) ||
      lang.nativeName.toLowerCase().includes(q) ||
      lang.code.toLowerCase().includes(q)
    );
  });

  const activeEntry = languages.find((l) => l.code === selectedPractice);

  return (
    <div className="space-y-6">
      <div className="careeros-glass-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#2E6F9E] uppercase">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Multilingual Foundation</span>
            </p>
            <h2
              className="mt-1 text-2xl font-medium text-[#0B2545]"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              Choose your practice language &amp; script
            </h2>
            <p className="mt-1 text-xs text-[#3D4A57]">
              Speak naturally in native script, Romanised text, or code-mixed Indian languages.
              Changing preferences never alters previous simulation reports.
            </p>
          </div>
          {saving && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2E6F9E]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Saving…
            </span>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3.5 py-2 text-xs text-red-800">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-4 rounded-xl bg-[#DCEBF5]/60 px-3.5 py-2 text-xs text-[#0B2545]">
            {notice}
          </p>
        )}

        {/* Controls row */}
        <div className="mt-5 grid gap-4 border-t border-[#0B2545]/10 pt-5 sm:grid-cols-3">
          <div>
            <label htmlFor="lang-ui" className="block text-xs font-semibold text-[#0B2545]">
              App interface language
            </label>
            <select
              id="lang-ui"
              value={selectedUi}
              onChange={(e) =>
                void savePrefs({ uiLanguage: e.target.value as SupportedLanguageCode })
              }
              className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.displayName} ({l.nativeName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lang-script" className="block text-xs font-semibold text-[#0B2545]">
              Output script preference
            </label>
            <select
              id="lang-script"
              value={selectedScript}
              onChange={(e) =>
                void savePrefs({ preferredOutputScript: e.target.value as ScriptPreference })
              }
              className="mt-1.5 w-full rounded-xl border border-[#0B2545]/15 bg-white/90 px-3 py-2 text-xs focus:border-[#2E6F9E] focus:outline-none"
            >
              <option value="native">Native script</option>
              <option value="roman">Romanised (Latin)</option>
              <option value="codemix">Code-mixed (English + Indic)</option>
            </select>
          </div>

          <div className="flex flex-col justify-end gap-2">
            <label className="flex items-center gap-2 text-xs text-[#0B2545]">
              <input
                type="checkbox"
                checked={prefs?.codeMixEnabled ?? true}
                onChange={(e) => void savePrefs({ codeMixEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#0B2545]"
              />
              <span>Allow natural code-mixing</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-[#0B2545]">
              <input
                type="checkbox"
                checked={prefs?.speechOutputEnabled ?? false}
                onChange={(e) => void savePrefs({ speechOutputEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#0B2545]"
              />
              <span>Enable AI voice playback</span>
            </label>
          </div>
        </div>
      </div>

      {/* Searchable Language Card Grid */}
      <div className="space-y-4">
        <div className="relative max-w-sm">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5A6470]"
          />
          <label htmlFor="lang-search" className="sr-only">
            Search languages
          </label>
          <input
            id="lang-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search language or script…"
            className="w-full rounded-full border border-[#0B2545]/15 bg-white/90 py-2 pr-4 pl-10 text-sm focus:border-[#2E6F9E] focus:outline-none"
          />
        </div>

        {loading ? (
          <p role="status" className="text-xs text-[#45515E]">
            Loading supported languages…
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLanguages.map((lang) => {
              const selected = lang.code === selectedPractice;
              return (
                <button
                  key={lang.code}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void savePrefs({ preferredPracticeLanguage: lang.code })}
                  className={`flex h-full flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? "border-[#2E6F9E]/50 bg-[#DCEBF5]/60 shadow-xs"
                      : "careeros-glass-card border-[#0B2545]/10"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-semibold text-[#0B2545]">{lang.nativeName}</p>
                        <p className="text-xs text-[#45515E]">
                          {lang.displayName} · {lang.nativeScript}
                        </p>
                      </div>
                      {selected && (
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B2545] text-[#FAF6F0]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#3D4A57]">{lang.samplePreview}</p>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {lang.capabilities.chat && (
                      <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#0B2545]">
                        Chat
                      </span>
                    )}
                    {lang.capabilities.stt && (
                      <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#0B2545]">
                        STT
                      </span>
                    )}
                    {lang.capabilities.tts && (
                      <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#0B2545]">
                        TTS
                      </span>
                    )}
                    {lang.capabilities.translateConversational && (
                      <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#0B2545]">
                        Translate
                      </span>
                    )}
                    {lang.capabilities.transliterate && (
                      <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-medium text-[#0B2545]">
                        Script
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {activeEntry && activeEntry.voices.length > 0 && (
          <p className="text-xs text-[#45515E]">
            Available voice for {activeEntry.displayName}:{" "}
            <span className="font-semibold text-[#0B2545]">
              {activeEntry.voices.map((v) => v.label).join(", ")}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

