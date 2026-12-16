import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface BreakdownStep {
  title: string;
  minutes: number;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function generateMicroStepsWithRetry(
  ai: GoogleGenAI,
  taskTitle: string,
  existingSteps: string[],
): Promise<BreakdownStep[]> {
  const contextClause =
    existingSteps.length > 0
      ? `\nMeglévő al-lépések (ne ismételd ezeket pontosan, ha újakat kérsz): ${existingSteps.join(", ")}`
      : "";

  const prompt = `Bontsd fel ezt a teendőt 3–5 nagyon apró, azonnal elkezdhető, ADHD-barát mikro-lépésre magyarul.
Minden mikro-lépés legyen:
- Konkrét fizikai vagy kézzelfogható cselekvés (pl. "Nyisd meg a böngészőt", ne "Tervezd meg a munkát")
- Maximum 2–5 perc alatt elvégezhető
- Rövid, bátorító, érthető magyar mondat (max 75 karakter)
- Ne legyen benne szorongáskeltő vagy túlzó megfogalmazás

Feladat: "${taskTitle}"${contextClause}`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction:
            "Te egy empatikus, ADHD-barát produktivitási segítő vagy. Mindig pontosan 3, 4 vagy 5 apró, 2–5 perces magyar mikro-lépést adj vissza JSON tömbben.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: {
                  type: Type.STRING,
                  description: "Rövid, konkrét, azonnal elkezdhető magyar mikro-lépés.",
                },
                minutes: {
                  type: Type.INTEGER,
                  description: "Becsült időtartam percben, 2 és 5 között.",
                },
              },
              required: ["title", "minutes"],
            },
          },
        },
      });

      const raw = (response.text ?? "[]").trim();
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error("Az AI nem adott vissza érvényes lépéseket.");
      }

      const steps = parsed
        .slice(0, 5)
        .map((item) => {
          const obj = item as { title?: unknown; minutes?: unknown };
          const title = typeof obj.title === "string" ? obj.title.trim() : "";
          const rawMinutes = typeof obj.minutes === "number" ? Math.round(obj.minutes) : 3;
          const minutes = Math.min(5, Math.max(2, rawMinutes));
          return { title, minutes };
        })
        .filter((step) => step.title.length > 0);

      if (steps.length === 0) {
        throw new Error("Az AI válasza üres lépéseket tartalmazott.");
      }

      return steps;
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        throw err;
      }
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
      }
    }
  }

  throw lastError;
}

const LIFE_CATEGORIES = [
  "Munka / Tanulás",
  "Háztartás",
  "Egészség / Mozgás",
  "Pénzügyek / Ügyintézés",
  "Személyes / Szabadidő",
] as const;

type LifeCategory = (typeof LIFE_CATEGORIES)[number];

async function categorizeItemWithRetry(
  ai: GoogleGenAI,
  text: string,
): Promise<LifeCategory> {
  const prompt = `Sorold be az alábbi magyar nyelvű feladatot vagy gondolatot pontosan EGY életterület kategóriába az alábbi 5 közül:
- "Munka / Tanulás" (munkahelyi feladat, e-mail, projekt, tanulás, vizsga, olvasás szakmai témában, karrier)
- "Háztartás" (takarítás, rendrakás, mosás, főzés, bevásárlás, otthoni teendő, javítás)
- "Egészség / Mozgás" (sport, séta, edzés, orvos, gyógyszer, alvás, pihenés, táplálkozás, mentális jóllét)
- "Pénzügyek / Ügyintézés" (számlák, bank, adó, hivatalos papírok, időpontfoglalás, ügyintézés, költségvetés)
- "Személyes / Szabadidő" (hobbi, barátok, család, ajándék, kirándulás, kikapcsolódás, film, játék, bármi egyéb)

Szöveg: "${text}"`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction:
            "Mindig pontosan a megadott 5 magyar életterület egyikét válaszd ki JSON objektumban.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: {
                type: Type.STRING,
                enum: [...LIFE_CATEGORIES],
                description: "A kiválasztott életterület pontos neve.",
              },
            },
            required: ["category"],
          },
        },
      });

      const raw = (response.text ?? "{}").trim();
      const parsed = JSON.parse(raw) as { category?: unknown };
      const category = typeof parsed.category === "string" ? parsed.category : "";
      if (LIFE_CATEGORIES.includes(category as LifeCategory)) {
        return category as LifeCategory;
      }
      throw new Error("Érvénytelen kategória érkezett az AI-tól.");
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        throw err;
      }
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 350 * Math.pow(2, attempt)));
      }
    }
  }

  throw lastError;
}

interface ParsedBrainDumpItem {
  title: string;
  category: LifeCategory;
  kind: "task" | "idea" | "shopping";
  startDate?: string;
  dueTime?: string;
}

const HU_WEEKDAYS_LOWER = [
  "vasárnap",
  "hétfő",
  "kedd",
  "szerda",
  "csütörtök",
  "péntek",
  "szombat",
] as const;

function getServerTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildCalendarReference(todayKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayKey);
  if (!match) return `Ma: ${todayKey}`;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const lines: string[] = [];
  for (let offset = -14; offset < 14; offset++) {
    const dt = new Date(Date.UTC(year, month - 1, day + offset));
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    const dateStr = `${y}-${m}-${d}`;
    const weekday = HU_WEEKDAYS_LOWER[dt.getUTCDay()];
    let relLabel = "";
    if (offset === 0) {
      relLabel = "ma, ";
    } else if (offset === 1) {
      relLabel = "holnap, ";
    } else if (offset === 2) {
      relLabel = "holnapután, ";
    } else if (offset >= 7) {
      relLabel = `jövő ${weekday}, `;
    } else if (offset === -1) {
      relLabel = `tegnap, múlt ${weekday}, `;
    } else if (offset === -2) {
      relLabel = `tegnapelőtt, múlt ${weekday}, `;
    } else if (offset >= -7 && offset <= -3) {
      relLabel = `múlt ${weekday}, `;
    } else if (offset < -7) {
      relLabel = `2 hete ${weekday}, `;
    }
    lines.push(`- ${dateStr} (${relLabel}${weekday})`);
  }
  return lines.join("\n");
}

function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function normalizeTimeString(value: string): string | undefined {
  const trimmed = value.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return undefined;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return undefined;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

async function parseBrainDumpWithRetry(
  ai: GoogleGenAI,
  text: string,
  todayKey: string,
): Promise<ParsedBrainDumpItem[]> {
  const calendarRef = buildCalendarReference(todayKey);

  const prompt = `Elemezd az alábbi magyar nyelvű Agyleeresztő (brain dump) szöveget, amely egyben leírt vagy hanggal lediktált (gyakran írásjelek és sortörés nélküli) hosszabb gondolatfolyam is lehet. Vegyesen tartalmazhat konkrét teendőket, későbbi ötleteket/jegyzeteket és bevásárlólistás termékeket.

Naptár referencia a pontos dátumfelismeréshez (a mai nap: ${todayKey}):
${calendarRef}

Kötelező szabályok:
1. AGRESSZÍV SZÉTVÁLASZTÁS (soha ne hagyj több dolgot egybefüggő szövegben!):
   - Ha a szövegben több különálló teendő, ötlet vagy vásárolandó tétel szerepel — akár vesszővel, ponttal, soremeléssel, akár diktálásból adódó kötőszavakkal elválasztva ("és", "meg", "ja meg", "meg még", "aztán", "utána", "majd", "valamint", "továbbá", "illetve", "plusz", "amúgy", "meg az is hogy") — MINDEN egyes elemet bonts szét önálló, különálló elemre (maximum 25 elem).
   - Ha több teendőt mondott a felhasználó egyszerre (pl. "fel kell hívnom anyát és be kell fizetni a villanyszámlát meg elindítani a mosást"), MINDEN teendő külön elem legyen a listában!
   - Különösen figyelj a termékekre és élelmiszerekre: ha valaki azt mondja, hogy "elfogyott a tej a kenyér és a sajt" vagy "kell venni kenyeret, vajat, fogkrémet", MINDEN terméket külön "shopping" elemre bonts!
2. HÁROMFÉLE TÍPUS ("kind"):
   - "shopping": Bármilyen élelmiszer, ital, alapanyag, háztartási fogyóeszköz, drogériai vagy bolti megvásárolandó termék (pl. "tej", "kenyér", "sajt", "fogkrém", "macskaalom", "WC-papír").
     * FONTOS: "shopping" elemeknél a "title" CSAK maga a tiszta termék neve (és mennyisége, ha van) legyen nagy kezdőbetűvel, felesleges igék nélkül (pl. "elfogyott a tej" -> "Tej", "kell venni kenyeret" -> "Kenyér", "két liter tej" -> "2 liter tej").
   - "task": Minden konkrét elvégzendő feladat, elintéznivaló, hívás, üzenetküldés, számlabefizetés, ügyintézés, orvosi/egyéb időpont, munkahelyi vagy tanulmányi feladat, házimunka, vagy cselekvési kötelezettség ("fel kell hívni...", "el kell intézni...", "be kell fizetni...", "meg kell írni...", "holnap fogorvos", "elindítani a mosást").
   - "idea": Nyitott gondolat, későbbi ötlet, inspiráció, kreatív felvetés, kívánság vagy "jó lenne egyszer..." jellegű gondolat, ami nem konkrét aktuális feladat/kötelezettség (pl. "ötlet a hétvégi kiránduláshoz: Balaton-felvidék", "eszembe jutott egy jó ajándékötlet Petinek", "jó lenne egyszer kipróbálni a sarki pékséget").
3. Cím tisztítása ("task" és "idea" esetén):
   - Minden "task" és "idea" elem "title" mezője legyen rövid, világos, önállóan érthető magyar megfogalmazás (nagy kezdőbetűvel).
   - A külön kinyert dátum- és időpont-kifejezéseket ("tegnap", "tegnapelőtt", "ma", "holnap", "holnapután", "pénteken", "15 órakor") hagyd el a címből, kivéve ha az elhagyásával értelmetlenné válna.
4. Egyedi kategorizálás ("category"): MINDEN egyes elemhez külön válaszd ki a tartalmához legjobban illő kategóriát az alábbi 5 közül ("shopping" tételeknél általában "Háztartás"):
   - "Munka / Tanulás" (munkahelyi feladat, tanítás, óra, e-mail, prezentáció, projekt, tanulás, vizsga, szakmai cikk)
   - "Háztartás" (takarítás, rendrakás, mosás, főzés, bevásárlás, otthoni teendő, szerelés, növényápolás)
   - "Egészség / Mozgás" (sport, séta, edzés, futás, orvos, fogorvos, gyógyszer, vitamin, alvás, pihenés)
   - "Pénzügyek / Ügyintézés" (számlák, utalás, bank, adó, hivatalos papírok, ügyintézés, posta, biztosítás, időpontfoglalás)
   - "Személyes / Szabadidő" (család, barátok, anya/apa felhívása, hobbi, ajándék, kirándulás, kikapcsolódás, kreatív ötletek, bármi egyéb)
5. Dátum- és időpont-felismerés darabonként ("task" és "idea" esetén; "shopping" esetén hagyd üresen):
   - A fenti naptár referencia alapján ismerd fel a relatív vagy konkrét napokat!
   - Ha a szövegben az adott elemhez (vagy egy gondolatcsoport elejéhez) dátum tartozik (pl. "tegnap", "ma", "holnap", "holnapután", "pénteken", "jövő kedden", "dec. 20."), írd a pontos dátumot a "startDate" mezőbe ÉÉÉÉ-HH-NN formátumban (ha nincs említve nap, hagyd üresen: "").
   - Ha konkrét óra/időpont szerepel ("15 órakor", "délután 3-kor", "fél 4-kor" -> "15:30", "09:30"), írd a "dueTime" mezőbe 24 órás ÓÓ:PP formátumban (különben "").

Bemeneti szöveg:
"${text}"`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction:
            "Te egy ADHD-barát magyar feladatrendező, ötletrendszerező és bevásárlólista-szűrő asszisztens vagy. A hosszú vagy diktált szöveget mindig szedd szét különálló, önálló elemekre az items tömbben: pontos kind ('task', 'idea' vagy 'shopping'), tiszta title, pontos category, és opcionális startDate/dueTime mezőkkel.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description:
                        "Rövid, önállóan érthető magyar feladatcím, ötletcím vagy megvásárolandó termék neve.",
                    },
                    kind: {
                      type: Type.STRING,
                      enum: ["task", "idea", "shopping"],
                      description:
                        "shopping, ha élelmiszer/bolti tétel; idea, ha nyitott ötlet/gondolat azonnali teendő nélkül; task, ha konkrét elvégzendő feladat/teendő/időpont.",
                    },
                    category: {
                      type: Type.STRING,
                      enum: [...LIFE_CATEGORIES],
                      description: "Az 5 életterület pontos neve.",
                    },
                    startDate: {
                      type: Type.STRING,
                      description:
                        "ÉÉÉÉ-HH-NN dátum ha említve volt, különben üres string.",
                    },
                    dueTime: {
                      type: Type.STRING,
                      description:
                        "ÓÓ:PP 24 órás időpont ha említve volt, különben üres string.",
                    },
                  },
                  required: ["title", "kind", "category", "startDate", "dueTime"],
                },
              },
            },
            required: ["items"],
          },
        },
      });

      const raw = (response.text ?? "{}").trim();
      const parsed = JSON.parse(raw) as { items?: unknown };
      if (!Array.isArray(parsed.items) || parsed.items.length === 0) {
        throw new Error("Az AI nem adott vissza feldolgozható elemeket.");
      }

      const items: ParsedBrainDumpItem[] = [];
      for (const rawItem of parsed.items.slice(0, 25)) {
        const obj = rawItem as {
          title?: unknown;
          kind?: unknown;
          category?: unknown;
          startDate?: unknown;
          dueTime?: unknown;
        };
        const title = typeof obj.title === "string" ? obj.title.trim() : "";
        if (!title) continue;

        const kind: "task" | "idea" | "shopping" =
          obj.kind === "shopping"
            ? "shopping"
            : obj.kind === "idea"
              ? "idea"
              : "task";

        const categoryRaw = typeof obj.category === "string" ? obj.category : "";
        const category: LifeCategory = LIFE_CATEGORIES.includes(
          categoryRaw as LifeCategory,
        )
          ? (categoryRaw as LifeCategory)
          : kind === "shopping"
            ? "Háztartás"
            : "Személyes / Szabadidő";

        const dateRaw =
          typeof obj.startDate === "string" ? obj.startDate.trim() : "";
        const startDate =
          kind !== "shopping" && dateRaw && isValidDateKey(dateRaw)
            ? dateRaw
            : undefined;

        const timeRaw =
          typeof obj.dueTime === "string" ? obj.dueTime.trim() : "";
        const dueTime =
          kind === "task" && timeRaw ? normalizeTimeString(timeRaw) : undefined;

        items.push({
          title,
          kind,
          category,
          ...(startDate ? { startDate } : {}),
          ...(dueTime ? { dueTime } : {}),
        });
      }

      if (items.length === 0) {
        throw new Error("Az AI válasza nem tartalmazott érvényes elemet.");
      }

      return items;
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        throw err;
      }
      if (attempt < 2) {
        await new Promise((resolve) =>
          setTimeout(resolve, 350 * Math.pow(2, attempt)),
        );
      }
    }
  }

  throw lastError;
}

interface PhotoChaosResult {
  projectTitle: string;
  category: LifeCategory;
  encouragement: string;
  steps: BreakdownStep[];
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

async function analyzePhotoChaosWithRetry(
  ai: GoogleGenAI,
  imageBase64: string,
  mimeType: string,
  note: string,
): Promise<PhotoChaosResult> {
  const noteClause = note
    ? `\nA felhasználó rövid megjegyzése a képhez: "${note}"`
    : "";

  const prompt = `Nézd meg alaposan ezt a fényképet, és segíts egy ADHD-val élő embernek elindulni a káosz vagy félbehagyott feladat rendbetételében!

Feladatod:
1. Adj egy rövid, konkrét mini-projekt címet ("projectTitle", max 55 karakter) arról, ami a képen látható (pl. "Konyhapult gyors rendbetétele", "Íróasztal és számlák szétválogatása").
2. Sorold be a megfelelő életterületbe ("category").
3. Írj egyetlen rövid, meleg, bűntudatmentes bátorító mondatot ("encouragement"), ami megnevezi, amit a képen látsz.
4. Bontsd le a képen látható helyzetet 4–6 darab, nagyon konkrét, apró, 2–3 perces fizikai mikro-lépésre ("steps").
   NAGYON FONTOS SZABÁLYOK a lépésekhez:
   - Pontosan a képen ténylegesen látható tárgyakra, színekre és helyekre hivatkozz! (Pl.: "Fogd meg a kék bögrét az asztal széléről és vidd a konyhába", "Szedd össze csak a földről a ruhákat a szennyestartóba", "Csak a papírkupacból dobd ki a reklámújságokat").
   - Soha ne adj általános, homályos tanácsot (NE írj olyat, hogy "Takaríts ki" vagy "Rendezd el a dolgokat").
   - Minden lépés önálló, azonnal megfogható, max 2–3 perces fizikai mozdulat legyen, logikus sorrendben (először a legegyszerűbb szemét/gyors vizuális siker).
   - A "minutes" értéke minden lépésnél 2 vagy 3 legyen.${noteClause}`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text: prompt,
            },
          ],
        },
        config: {
          systemInstruction:
            "Te egy empatikus, ADHD-barát vizuális segítő vagy. Mindig a képen látható konkrét tárgyakra hivatkozva adj vissza 4–6 apró, 2–3 perces fizikai lépést magyarul JSON objektumban.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              projectTitle: {
                type: Type.STRING,
                description: "Rövid magyar mini-projekt cím a kép alapján.",
              },
              category: {
                type: Type.STRING,
                enum: [...LIFE_CATEGORIES],
                description: "A 5 életterület pontos neve.",
              },
              encouragement: {
                type: Type.STRING,
                description:
                  "Egy rövid, nyugodt, bátorító magyar megfigyelés a képről.",
              },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description:
                        "Konkrét, a képen látható tárgyakra és helyekre hivatkozó apró magyar lépés.",
                    },
                    minutes: {
                      type: Type.INTEGER,
                      description: "Becsült időtartam percben, 2 vagy 3.",
                    },
                  },
                  required: ["title", "minutes"],
                },
              },
            },
            required: ["projectTitle", "category", "encouragement", "steps"],
          },
        },
      });

      const raw = (response.text ?? "{}").trim();
      const parsed = JSON.parse(raw) as {
        projectTitle?: unknown;
        category?: unknown;
        encouragement?: unknown;
        steps?: unknown;
      };

      const projectTitle =
        typeof parsed.projectTitle === "string" && parsed.projectTitle.trim()
          ? parsed.projectTitle.trim()
          : "Fotós mini-projekt";

      const categoryRaw =
        typeof parsed.category === "string" ? parsed.category : "";
      const category: LifeCategory = LIFE_CATEGORIES.includes(
        categoryRaw as LifeCategory,
      )
        ? (categoryRaw as LifeCategory)
        : "Háztartás";

      const encouragement =
        typeof parsed.encouragement === "string" && parsed.encouragement.trim()
          ? parsed.encouragement.trim()
          : "Lépésről lépésre haladunk – elég csak az első apró mozdulattal kezdeni.";

      const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
      const steps: BreakdownStep[] = rawSteps
        .slice(0, 6)
        .map((item) => {
          const obj = item as { title?: unknown; minutes?: unknown };
          const title = typeof obj.title === "string" ? obj.title.trim() : "";
          const rawMinutes =
            typeof obj.minutes === "number" ? Math.round(obj.minutes) : 2;
          const minutes = Math.min(3, Math.max(2, rawMinutes));
          return { title, minutes };
        })
        .filter((s) => s.title.length > 0);

      if (steps.length === 0) {
        throw new Error(
          "Nem sikerült kivehető lépéseket azonosítani a képen. Próbálj világosabb vagy közelebbi fotót készíteni!",
        );
      }

      return {
        projectTitle,
        category,
        encouragement,
        steps,
      };
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        throw err;
      }
      if (attempt < 2) {
        await new Promise((resolve) =>
          setTimeout(resolve, 400 * Math.pow(2, attempt)),
        );
      }
    }
  }

  throw lastError;
}

interface FridgeRecipeResult {
  recipeName: string;
  totalMinutes: number;
  detectedIngredients: string[];
  steps: BreakdownStep[];
}

async function analyzeFridgeRecipeWithRetry(
  ai: GoogleGenAI,
  imageBase64: string,
  mimeType: string,
  note: string,
): Promise<FridgeRecipeResult> {
  const noteSection = note
    ? `\nA felhasználó külön megjegyzése/igénye: "${note}"`
    : "";

  const prompt = `Nézd meg alaposan ezt a hűtőről vagy kamrapolcról készült fotót.${noteSection}

Azonosítsd a képen felismerhető élelmiszereket, és javasolj KIZÁRÓLAG EGY (1 db), nagyon egyszerű, ADHD-barát, maximum 10 perc alatt elkészíthető ételt belőlük (nem kell tökéletes gourmet recept – elég gyors szendvics, omlett, tál, melegszendvics, saláta vagy hidegtál).

Kötelező szabályok:
1. CSAK EGY (1 db) ételt javasolj ("recipeName"), hogy ne bénuljon le a választástól a felhasználó.
2. Az elkészítési idő ("totalMinutes") legyen legfeljebb 10 perc (1 és 10 közötti egész szám).
3. Sorold fel röviden a felismert alapanyagokat magyarul ("detectedIngredients", pl. ["tojás", "sajt", "paradicsom"]).
4. Bontsd le az elkészítést pontosan 3 vagy 4 nagyon rövid, azonnali fizikai mikro-lépésre ("steps"), konkrétan hivatkozva a képen látott alapanyagokra (pl. "1. Vedd ki a 2 tojást és a sajtot a hűtőből.", "2. Verj fel 2 tojást egy tálban sóval.").
5. Minden lépéshez becsülj reális 1–4 perces időt ("minutes").

Ha a kép homályos vagy kevés alapanyag látszik, akkor is a kivehető élelmiszerekre építve adj 1 biztonságos, nagyon egyszerű 5 perces ötletet.`;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          { text: prompt },
        ],
        config: {
          systemInstruction:
            "Te egy ADHD-barát, gyakorlatias magyar konyhai segítő vagy. Mindig érvényes JSON objektumot adj vissza pontosan 1 gyors (max 10 perces) étellel és 3–4 rövid fizikai mikro-lépéssel.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recipeName: {
                type: Type.STRING,
                description: "Az egyetlen javasolt egyszerű étel magyar neve.",
              },
              totalMinutes: {
                type: Type.INTEGER,
                description: "Teljes elkészítési idő percben (1 és 10 között).",
              },
              detectedIngredients: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "A képen látott fő alapanyagok listája magyarul.",
              },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: "Konkrét, apró fizikai konyhai lépés magyarul.",
                    },
                    minutes: {
                      type: Type.INTEGER,
                      description: "Becsült idő percben (1 és 4 között).",
                    },
                  },
                  required: ["title", "minutes"],
                },
              },
            },
            required: [
              "recipeName",
              "totalMinutes",
              "detectedIngredients",
              "steps",
            ],
          },
        },
      });

      const raw = (response.text ?? "{}").trim();
      const parsed = JSON.parse(raw) as {
        recipeName?: unknown;
        totalMinutes?: unknown;
        detectedIngredients?: unknown;
        steps?: unknown;
      };

      const recipeName =
        typeof parsed.recipeName === "string" && parsed.recipeName.trim()
          ? parsed.recipeName.trim().slice(0, 100)
          : "Gyors 10 perces mentőétel";

      const rawTotal =
        typeof parsed.totalMinutes === "number" &&
        Number.isFinite(parsed.totalMinutes)
          ? Math.round(parsed.totalMinutes)
          : 7;
      const totalMinutes = Math.min(10, Math.max(1, rawTotal));

      const detectedIngredients = Array.isArray(parsed.detectedIngredients)
        ? parsed.detectedIngredients
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
            .slice(0, 10)
        : [];

      const rawSteps = Array.isArray(parsed.steps) ? parsed.steps : [];
      const steps: BreakdownStep[] = rawSteps
        .slice(0, 4)
        .map((item) => {
          const obj = item as { title?: unknown; minutes?: unknown };
          const title = typeof obj.title === "string" ? obj.title.trim() : "";
          const rawMinutes =
            typeof obj.minutes === "number" && Number.isFinite(obj.minutes)
              ? Math.round(obj.minutes)
              : 2;
          const minutes = Math.min(4, Math.max(1, rawMinutes));
          return { title, minutes };
        })
        .filter((s) => s.title.length > 0);

      if (steps.length === 0) {
        throw new Error(
          "Nem sikerült kivehető alapanyagokat azonosítani a képen. Próbálj világosabb fotót!",
        );
      }

      return {
        recipeName,
        totalMinutes,
        detectedIngredients,
        steps,
      };
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        throw err;
      }
      if (attempt < 2) {
        await new Promise((resolve) =>
          setTimeout(resolve, 400 * Math.pow(2, attempt)),
        );
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  app.post("/api/categorize", async (req, res) => {
    try {
      const body = req.body as { text?: unknown };
      const text = typeof body?.text === "string" ? body.text.trim() : "";

      if (!text) {
        res.status(400).json({ error: "Kérlek, adj meg szöveget a kategorizáláshoz." });
        return;
      }

      if (text.length > 400) {
        res.status(400).json({ error: "A szöveg túl hosszú (maximum 400 karakter)." });
        return;
      }

      const ai = getGeminiClient();
      const category = await categorizeItemWithRetry(ai, text);
      res.json({ category });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Ismeretlen hiba történt.";
      const status = (err as { status?: number })?.status;

      if (message === "GEMINI_API_KEY_MISSING") {
        res.status(503).json({
          error:
            "A Gemini API-kulcs még nincs beállítva a Settings > Secrets panelen.",
        });
        return;
      }

      if (status === 403 || status === 401 || status === 400) {
        res.status(status).json({
          error:
            "Érvénytelen vagy hiányzó Gemini API-kulcs. Ellenőrizd a Settings > Secrets beállításokat.",
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            "Túl sok kérés érkezett egyszerre a Gemini API-hoz. Várj néhány másodpercet.",
        });
        return;
      }

      console.error("Error in /api/categorize:", err);
      res.status(500).json({
        error: "Nem sikerült automatikusan kategorizálni a bejegyzést.",
      });
    }
  });

  app.post("/api/brain-dump-parse", async (req, res) => {
    try {
      const body = req.body as { text?: unknown; todayKey?: unknown };
      const text = typeof body?.text === "string" ? body.text.trim() : "";
      const rawTodayKey =
        typeof body?.todayKey === "string" ? body.todayKey.trim() : "";
      const todayKey = isValidDateKey(rawTodayKey)
        ? rawTodayKey
        : getServerTodayKey();

      if (!text) {
        res
          .status(400)
          .json({ error: "Kérlek, adj meg szöveget a feldolgozáshoz." });
        return;
      }

      if (text.length > 4000) {
        res
          .status(400)
          .json({ error: "A szöveg túl hosszú (maximum 4000 karakter)." });
        return;
      }

      const ai = getGeminiClient();
      const items = await parseBrainDumpWithRetry(ai, text, todayKey);
      res.json({ items });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Ismeretlen hiba történt.";
      const status = (err as { status?: number })?.status;

      if (message === "GEMINI_API_KEY_MISSING") {
        res.status(503).json({
          error:
            "A Gemini API-kulcs még nincs beállítva a Settings > Secrets panelen.",
        });
        return;
      }

      if (status === 403 || status === 401 || status === 400) {
        res.status(status).json({
          error:
            "Érvénytelen vagy hiányzó Gemini API-kulcs. Ellenőrizd a Settings > Secrets beállításokat.",
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            "Túl sok kérés érkezett egyszerre a Gemini API-hoz. Várj néhány másodpercet, és próbáld újra.",
        });
        return;
      }

      console.error("Error in /api/brain-dump-parse:", err);
      res.status(500).json({
        error:
          "Nem sikerült elemezni a gondolataidat az AI segítségével. Próbáld meg újra.",
      });
    }
  });

  app.post("/api/photo-chaos-breakdown", async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        note?: unknown;
      };

      const rawBase64 =
        typeof body?.imageBase64 === "string" ? body.imageBase64.trim() : "";
      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, "");
      const rawMime =
        typeof body?.mimeType === "string"
          ? body.mimeType.trim().toLowerCase()
          : "image/jpeg";
      const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
      const note =
        typeof body?.note === "string" ? body.note.trim().slice(0, 200) : "";

      if (!cleanBase64) {
        res
          .status(400)
          .json({ error: "Kérlek, tölts fel vagy készíts egy fotót!" });
        return;
      }

      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error:
            "Nem támogatott képformátum. Használj JPEG, PNG vagy WEBP képet.",
        });
        return;
      }

      if (cleanBase64.length > 7_500_000) {
        res.status(400).json({
          error: "A kép mérete túl nagy. Próbálj kisebb felbontású fotót!",
        });
        return;
      }

      const ai = getGeminiClient();
      const result = await analyzePhotoChaosWithRetry(
        ai,
        cleanBase64,
        mimeType,
        note,
      );
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Ismeretlen hiba történt.";
      const status = (err as { status?: number })?.status;

      if (message === "GEMINI_API_KEY_MISSING") {
        res.status(503).json({
          error:
            "A Gemini API-kulcs még nincs beállítva a Settings > Secrets panelen.",
        });
        return;
      }

      if (status === 403 || status === 401 || status === 400) {
        res.status(status).json({
          error:
            "Érvénytelen vagy hiányzó Gemini API-kulcs, vagy a kép nem feldolgozható.",
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            "Túl sok kérés érkezett egyszerre a Gemini API-hoz. Várj néhány másodpercet, és próbáld újra.",
        });
        return;
      }

      console.error("Error in /api/photo-chaos-breakdown:", err);
      res.status(500).json({
        error:
          message ||
          "Nem sikerült elemezni a képet az AI segítségével. Próbáld meg újra.",
      });
    }
  });

  app.post("/api/fridge-recipe", async (req, res) => {
    try {
      const body = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        note?: unknown;
      };

      const rawBase64 =
        typeof body?.imageBase64 === "string" ? body.imageBase64.trim() : "";
      const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, "");
      const rawMime =
        typeof body?.mimeType === "string"
          ? body.mimeType.trim().toLowerCase()
          : "image/jpeg";
      const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
      const note =
        typeof body?.note === "string" ? body.note.trim().slice(0, 200) : "";

      if (!cleanBase64) {
        res
          .status(400)
          .json({ error: "Kérlek, fotózd le a hűtőt vagy válassz képet!" });
        return;
      }

      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error:
            "Nem támogatott képformátum. Használj JPEG, PNG vagy WEBP képet.",
        });
        return;
      }

      if (cleanBase64.length > 7_500_000) {
        res.status(400).json({
          error: "A kép mérete túl nagy. Próbálj kisebb felbontású fotót!",
        });
        return;
      }

      const ai = getGeminiClient();
      const result = await analyzeFridgeRecipeWithRetry(
        ai,
        cleanBase64,
        mimeType,
        note,
      );
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Ismeretlen hiba történt.";
      const status = (err as { status?: number })?.status;

      if (message === "GEMINI_API_KEY_MISSING") {
        res.status(503).json({
          error:
            "A Gemini API-kulcs még nincs beállítva a Settings > Secrets panelen.",
        });
        return;
      }

      if (status === 403 || status === 401 || status === 400) {
        res.status(status).json({
          error:
            "Érvénytelen vagy hiányzó Gemini API-kulcs, vagy a kép nem feldolgozható.",
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            "Túl sok kérés érkezett egyszerre a Gemini API-hoz. Várj néhány másodpercet, és próbáld újra.",
        });
        return;
      }

      console.error("Error in /api/fridge-recipe:", err);
      res.status(500).json({
        error:
          message ||
          "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
      });
    }
  });

  app.post("/api/breakdown", async (req, res) => {
    try {
      const body = req.body as { taskTitle?: unknown; existingSteps?: unknown };
      const taskTitle = typeof body?.taskTitle === "string" ? body.taskTitle.trim() : "";
      const existingSteps = Array.isArray(body?.existingSteps)
        ? body.existingSteps.filter((s): s is string => typeof s === "string").slice(0, 10)
        : [];

      if (!taskTitle) {
        res.status(400).json({ error: "Kérlek, adj meg egy feladatot a daraboláshoz." });
        return;
      }

      if (taskTitle.length > 240) {
        res.status(400).json({ error: "A feladat szövege túl hosszú (maximum 240 karakter)." });
        return;
      }

      const ai = getGeminiClient();
      const steps = await generateMicroStepsWithRetry(ai, taskTitle, existingSteps);
      res.json({ steps });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Ismeretlen hiba történt.";
      const status = (err as { status?: number })?.status;

      if (message === "GEMINI_API_KEY_MISSING") {
        res.status(503).json({
          error:
            "A Gemini API-kulcs még nincs beállítva a Settings > Secrets panelen.",
        });
        return;
      }

      if (status === 403 || status === 401 || status === 400) {
        res.status(status).json({
          error:
            "Érvénytelen vagy hiányzó Gemini API-kulcs. Ellenőrizd a Settings > Secrets beállításokat.",
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            "Túl sok kérés érkezett egyszerre a Gemini API-hoz. Várj néhány másodpercet, és próbáld újra.",
        });
        return;
      }

      console.error("Error in /api/breakdown:", err);
      res.status(500).json({
        error: "Nem sikerült feldarabolni a feladatot az AI segítségével. Próbáld meg újra.",
      });
    }
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({
      error: "A kért AI végpont nem található. Próbáld meg újra!",
    });
  });

  app.use(
    "/api",
    (
      err: { status?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (err?.type === "entity.too.large" || err?.status === 413) {
        res.status(413).json({
          error: "A kép túl nagy méretű. Próbáld újra kisebb képpel!",
        });
        return;
      }
      const status = typeof err?.status === "number" ? err.status : 500;
      res.status(status).json({
        error: "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
      });
    },
  );

  if (process.env.NODE_ENV !== "production") {
    app.get(["/", "/index.html"], (_req, res) => {
      res.sendFile(path.resolve(__dirname, "index.html"));
    });
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "custom",
    });
    app.use(vite.middlewares);
    app.use(express.static(path.resolve(__dirname, "public")));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      res.sendFile(path.resolve(__dirname, "index.html"));
    });
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
