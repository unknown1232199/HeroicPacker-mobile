export type Language = { lang: string; name: string; }

export function getLanguageByCode(code: string): Language {
	return languages.find(item => item.lang === code) ?? languages[0];
}

export const languages: Language[] = [
	{ lang: "en", name: "english" },
	{ lang: "de", name: "deutsch" },
	{ lang: "es", name: "español" },
	{ lang: "ru", name: "русский" },
	{ lang: "ar-eg", name: "العربية (مصر)" },
	{ lang: "zh-cn", name: "简体中文" },
	{ lang: "pt-br", name: "português (brasil)" },
	{ lang: "ca-fr", name: "français (canadien)" },
	{ lang: "it", name: "italiano" },
	{ lang: "id", name: "Bahasa Indonesia" },
] as const;
