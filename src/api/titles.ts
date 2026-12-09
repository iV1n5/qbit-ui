// Clean titles for movies and TV shows, written by Gemini from their release
// names. The UI posts to /ai/titles on its own origin; the proxy (Vite in dev,
// Caddy in production) forwards that to Gemini's generateContent, adding the
// API key: the key never reaches the browser.

export type MediaKind = "movie" | "tv"

export interface TitleRequest {
  /** The torrent's name, as qBittorrent shows it. */
  name: string
  kind: MediaKind
}

const INSTRUCTIONS = `You turn torrent release names into clean titles for a download list.

The input is a JSON array of items, each with an id, a kind ("movie" or "tv") and a release name. Answer with one item per input item, with the same id and its title.

Movies: "Title (Year)". Without a year, just the title. A collection of several movies: "Title (FirstYear–LastYear)".
TV: the show's name, then what the release holds:
- one episode: "Show S02E01"
- several episodes: "Show S02E01–E03"
- a season: "Show S02"
- several seasons: "Show S01–S05"
- a whole show: "Show"
- a daily show: "Show 2024-03-15"
Seasons and episodes have two digits at least, also when the name says "3x05" (S03E05). A year right after the show's name tells remakes apart and stays, in parentheses: "Doctor Who (2005) S01E01".

Drop everything else: resolution, source, codecs, audio, HDR, editions, languages (ITA, iTALiAN, MULTi, ENG…), release group, website names, file extension and episode titles.
Write the title as the work is usually written (capitals, apostrophes, colons, hyphens), in the language of the release name: never translate it. A year that belongs to the title stays in it: "Blade Runner 2049 (2017)".
When the name is not a movie or a TV release, or you cannot tell what it is, answer with the name unchanged.`

// What Gemini must answer: structured output, so the reply is always JSON.
const RESPONSE_SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      id: { type: "INTEGER" },
      title: { type: "STRING" },
    },
    required: ["id", "title"],
    propertyOrdering: ["id", "title"],
  },
}

/** The body of a generateContent request for these names. */
export function titlesRequestBody(items: TitleRequest[]) {
  const input = items.map(({ name, kind }, id) => ({ id, kind, name }))
  return {
    systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
    contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
    },
  }
}

interface GenerateContentResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[]
}

/**
 * Release name → title, from Gemini's answer. A name without a usable title
 * maps to itself, so that it is not asked for again.
 */
export function parseTitlesResponse(
  items: TitleRequest[],
  response: GenerateContentResponse
): Record<string, string> {
  const text = response.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
  if (!text) throw new TitlesError(0, "Gemini sent no answer.")
  const answer = JSON.parse(text) as { id?: unknown; title?: unknown }[]
  const titles: Record<string, string> = {}
  for (const { name } of items) titles[name] = name
  for (const { id, title } of answer) {
    const item = typeof id === "number" ? items[id] : undefined
    if (!item || typeof title !== "string") continue
    const clean = title.trim()
    // Guards against an answer that is not a title (an explanation, say).
    if (clean && clean.length <= item.name.length + 20) titles[item.name] = clean
  }
  return titles
}

/** /ai/titles answered with an error, or with something unusable. */
export class TitlesError extends Error {
  /** HTTP status; 0 when the answer itself was unusable. */
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "TitlesError"
    this.status = status
  }
}

/** Release name → clean title, for every name asked. */
export async function fetchTitles(items: TitleRequest[]) {
  const res = await fetch("/ai/titles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(titlesRequestBody(items)),
  })
  if (!res.ok) {
    throw new TitlesError(res.status, (await res.text()) || res.statusText)
  }
  return parseTitlesResponse(items, (await res.json()) as GenerateContentResponse)
}
