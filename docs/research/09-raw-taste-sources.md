# 09-raw — Metadata sources for the culture and taste ritual

Status: **raw research note** (input to SPEC-028 taste ritual). Date: 2026-12-06. All URLs accessed 2026-12-06.
Scope: free, commercially usable title lookups for TV, film, books, music, video games (plus short notes on podcasts and board games). Slowglass constraints: paid subscription from 2027, local-first, stateless Cloudflare Worker relay (may hold a secret key and set a User-Agent), no user accounts with providers, no tracking SDKs, zero spend.
Method: I read the primary pages directly (HTTP fetch + text extraction). Where a primary page was unreachable (Cloudflare bot challenge on MobyGames and Giant Bomb, JS-only TMDB terms), the claim is marked **secondary** or **unconfirmed**. This is not legal advice. The image questions in §9 need a lawyer before launch.

**Headline:** only three sources are both free and clearly commercial-OK without signing a deal: **Wikidata (CC0)**, **TVmaze (CC BY-SA 4.0)** and **Open Library** (no rights asserted, with a soft "not for high-traffic commercial" guideline). Four common favourites need a paid or negotiated commercial licence: **MusicBrainz's live API**, **TMDB**, **Google Books** and **MobyGames**. No source licenses its **cover art** to us.

---

## 1. TVmaze (TV)

- **Covers:** TV and web series, episodes, cast, schedules. **No films.** I checked: the API docs never mention movies, and `GET /search/shows?q=inception` returns only shows ("Deception").
- **API:** REST/JSON at `https://api.tvmaze.com`. Endpoints include `/search/shows?q=` (fuzzy, fuzziness 2, ranked), `/singlesearch/shows?q=`, `/lookup/shows?imdb=|thetvdb=|tvrage=`, `/shows/:id`, `?embed=episodes|cast`, and `/shows?page=N` (full index, 250 per page, built for local caches). IDs are integer TVmaze IDs. Wikidata P8600 = "TV Maze series ID". CORS is enabled.
- **Data licence:** "Use of the TVmaze API is licensed by CC BY-SA" (the link points to CC BY-SA **4.0**). Per the docs, the data "can freely be used for any purpose" if TVmaze is credited and you comply with ShareAlike. Source: https://www.tvmaze.com/api
- **Commercial:** allowed on the free public API. The "Enterprise API" (contact sales) exists for a different licence, an SLA or support. The "Premium" tier is a user-level API for TVmaze members and is not needed here.
- **Attribution:** "You can satisfy the attribution requirement by linking back to TVmaze from within your application", e.g. with the show `url` the API returns. ShareAlike: if we ever *redistribute* an adapted TVmaze dataset, it must stay BY-SA. That means we must not bundle TVmaze data into a Slowglass dataset under another licence. The TVmaze copyright policy treats "episode names and airdates" as uncopyrightable facts (https://www.tvmaze.com/site/copyright), so titles on share cards are low-risk. Show **summaries** are community prose under BY-SA and need attribution wherever we show them.
- **Images:** user-uploaded. The copyright policy only allows content that is uncopyrightable, released for distribution (press photos), CC-licensed, or created by the uploader. The ToS says TVmaze "doesn't claim copyright on any submitted content" (https://www.tvmaze.com/site/tos). So **posters are not covered by CC BY-SA, and TVmaze grants no licence to them**. Rights stay with studios or uploaders. Hotlinking is explicitly permitted and indefinite client caching is recommended ("content of a specific image URL will never change"). That is a technical permission, not a copyright licence.
- **Rate limit:** "at least 20 calls every 10 seconds per IP address". Over the limit you get HTTP 429, so back off and retry. Popular endpoints are served from the edge cache for 60 min. No key and no User-Agent requirement.
- **Caching:** encouraged. The show index exists so apps can keep a local copy.
- **Risks:** small company with no SLA on the free tier. The per-IP limit is shared by all users when calls go through the relay; Cloudflare Worker egress IPs may also be shared with other tenants (unconfirmed). Direct calls from the device expose the user's IP and search text to TVmaze.

## 2. Films: Wikidata (recommended), TMDB and OMDb (rejected)

**Wikidata as the film source.** The data covers films well (instance of Q11424 "film"). Labels and descriptions disambiguate results: `wbsearchentities` for "Inception" returns Q25188 "2010 film directed by Christopher Nolan". Cross-IDs let us link out later: P345 IMDb ID, P4947 TMDB movie ID, P4983 TMDB TV series ID (all verified via the Wikidata API). Licence, limits and User-Agent rules are in §5. **Posters:** film posters are non-free, so they are rarely on Commons. Inception's P18 image is a cast photo, not a poster, and the item has no P3383 "film poster". Plan for **no film artwork**.

**TMDB (rejected for v1).** FAQ: "Our API is free to use for non-commercial purposes", and "Your project is considered commercial if the primary purpose is to create revenue for the benefit of the owner". For commercial use you must "contact sales@themoviedb.org" (https://developer.themoviedb.org/docs/faq). Price: not published. A forum post from about 2024 quotes $149/mo (**secondary, unconfirmed as current**). Secondary summaries of the ToS also cite a cap of 6 months on caching (https://apis.io/providers/tmdb/; the primary ToS page renders with JS only and I could not read it, **unconfirmed**). It needs a developer account, a key and attribution (logo plus a "not endorsed" notice). Rejected: a paid subscription app is commercial, and the licence is negotiated and paid.

**OMDb (rejected).** The site footer says "All content licensed under CC BY-NC 4.0" (https://www.omdbapi.com/). The legal page says "You may not build a business utilizing the Contributions" and grants use "solely for personal, non-commercial purposes" (https://www.omdbapi.com/legal.htm). Keys are FREE (1,000 per day) or Patreon, and the Poster API is patrons only (https://www.omdbapi.com/apikey.aspx). It also sources IMDb-derived data. Non-commercial, so rejected.

## 3. MusicBrainz and Cover Art Archive (music)

- **Covers:** artists, release groups (albums), releases, recordings (songs) and works. IDs are UUID MBIDs. Wikidata P436 = "MusicBrainz release group ID".
- **API:** REST with XML/JSON at `https://musicbrainz.org/ws/2/` (lookup, browse, Lucene search). No key.
- **Data licence** (https://musicbrainz.org/doc/About/Data_License, https://musicbrainz.org/doc/MusicBrainz_Database):
  - Core data is **CC0**: names, MBIDs, dates, artist credits, relationships and so on.
  - Supplementary data is **CC BY-NC-SA 3.0**: annotations, **tags (including genre associations) and ratings**, derived statistics, search indexes and edit history.
  - The Live Data Feed is also CC BY-NC-SA 3.0.
- **Commercial use of the web service:** NOT free. The API page says "Non-commercial use of this web service is free; please see our commercial plans" (https://musicbrainz.org/doc/MusicBrainz_API). The MetaBrainz tiers (https://metabrainz.org/supporters/account-type) are:
  - Non-commercial $0. Pre-revenue start-ups that expect revenue must sign up as commercial.
  - **Stealth Start-Up $0**, "not publicly offering their services". This only covers us until launch.
  - **Bronze $100/mo+**, "for popular mobile apps and for small to mid-size start-ups", then Silver and Gold at $1,250/mo+.
  - Every tier needs a MetaBrainz account.
  - The CC0 dumps may be used commercially, "but financial support strongly urged" (https://metabrainz.org/datasets/derived-dumps).
- **Rate limit:** "(on average) 1 request per second" per source IP. Above that, **100%** of requests are declined with 503 until the rate drops. There is also a global limit of 300 req/s. You need a **meaningful User-Agent with contact info**; a blank or default library UA counts as "anonymous" and is throttled (https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting). Through the relay, 1 req/s per IP would be shared by all users.
- **Attribution:** none required for CC0 core. Supplementary data (genres, tags) would need credit and is **non-commercial**, so do not use MusicBrainz genres or tags.
- **Cover Art Archive** (https://coverartarchive.org/, https://musicbrainz.org/doc/Cover_Art_Archive/API):
  - Endpoints `/release-group/{mbid}/front[-250|-500|-1200]` and `/release/{mbid}/front`. They 307-redirect to archive.org.
  - "There are currently no rate limiting rules in place".
  - **"All images are copyrighted by their respective copyright owners."** No licence is granted. The archive is an Internet Archive and MusicBrainz project, and the MusicBrainz dataset "does not contain cover art".
  - Whether CAA use falls under the MetaBrainz commercial web-service terms is **unconfirmed**.
- **Verdict:** the data is excellent and CC0, but the live API costs money for a paid app. For v1, take album and artist identity from **Wikidata** and store the MBID (P436) for a later upgrade. Queue the Bronze tier as a founder decision.

## 4. Books: Open Library (recommended), Google Books (rejected)

**Open Library** (Internet Archive)
- **Covers:** works, editions and authors. IDs: OLID (`OL…W` works, `OL…M` editions, `OL…A` authors), ISBN and cover ID. Wikidata P648 = Open Library ID, P212 = ISBN-13.
- **API:** REST/JSON. `https://openlibrary.org/search.json?q=…&fields=key,title,author_name,first_publish_year,cover_i` (batch-friendly), `/works/{OLID}.json` and `/isbn/{isbn}.json`. Docs: https://openlibrary.org/developers/api, https://openlibrary.org/dev/docs/api/search
- **Data licence:** "The Internet Archive does not assert any new copyright or other proprietary rights over any of the material in the Open Library database. There may be existing rights issues on some contributions" (https://openlibrary.org/developers/licensing). Monthly dumps are free (https://openlibrary.org/developers/dumps). An explicit **CC0 statement is unconfirmed**: neither page says "CC0". Treat the data as "no rights asserted".
- **Commercial / usage guidelines:**
  - The APIs "are not intended to serve as a data backend for third-party services". The listed priorities include "Book tools & services that facilitate lookup for humans".
  - Please do: make "time-sensitive requests on behalf of human users", "Cache responses whenever possible" and identify yourself.
  - Please do not: "Use Open Library as a backend for high-traffic commercial services", "Distribute requests across multiple IPs", or make "hundreds of single-book requests".
  - Breaking these rules can mean "aggressive rate limiting or blocking".
  - App registration is requested but optional (a link on the API page).
  - Commercial use is not prohibited outright; low-volume, user-initiated lookups match the stated intent. **Medium policy risk.**
- **Rate limit:** 1 req/s unidentified, and **3 req/s with a User-Agent of the form `AppName (contact email)`**.
- **Covers API** (https://openlibrary.org/dev/docs/api/covers):
  - URL form: `https://covers.openlibrary.org/b/{id|olid|isbn}/{value}-{S|M|L}.jpg`.
  - Lookups by ISBN and other non-ID keys are limited to **100 requests per IP per 5 minutes** (then 403). **Lookups by cover ID and OLID are not rate-limited**, so use `cover_i` from search.json.
  - "Please, do not crawl our cover API". For bulk, use the archive.org cover dumps.
  - **No licence is stated for cover images.** They are publisher artwork, so assume they are copyrighted.
- **Attribution:** none required. A courtesy credit and link is good practice.
- **Risks:** Internet Archive operates under legal pressure, so shutdown or outage risk is non-trivial. Device-direct calls expose the user's IP and query to IA.

**Google Books API (rejected).** "You may not charge users any fee for the use of your application, unless you have entered into a separate agreement with Google or obtained Google's written permission" (https://developers.google.com/books/terms). It also needs a Google Cloud project, an API key and the Google APIs ToS. Slowglass charges a subscription, so this is out without a Google agreement.

## 5. Wikidata and Wikipedia (Wikimedia)

- **Wikidata licence:** main, Property, Lexeme and EntitySchema namespaces are **CC0** ("All data in Wikidata has a CC0 license"). Other namespaces are CC BY-SA 4.0 (https://www.wikidata.org/wiki/Wikidata:Licensing). No attribution is required for data.
- **Wikidata API:**
  - Search: `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=…&language=en&type=item&format=json` returns QID, label and description.
  - Details: `action=wbgetentities&ids=Q…&props=claims|labels|descriptions`.
  - Type-filtered search: `action=query&list=search&srsearch=Inception haswbstatement:P31=Q11424`.
  - Useful IDs (verified): P8600 TVmaze, P4947/P4983 TMDB, P345 IMDb, P436 MusicBrainz release group, P648 Open Library, P212 ISBN-13, P5794 IGDB, P1733 Steam, P2339 BoardGameGeek.
  - The SPARQL Query Service (`query.wikidata.org`) has a 60 s query deadline, "60 seconds of processing time each 60 seconds" per client (UA + IP), 30 error queries per minute and 5 parallel queries per IP (https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual). **Do not use SPARQL on the hot path; use wbsearchentities.**
- **Wikipedia text:** most Wikipedias are **CC BY-SA 4.0**. Attribution normally covers title, author (a link to history is OK), source and licence, and you must indicate changes (https://www.mediawiki.org/wiki/Wikimedia_APIs/Content_reuse). The `/api/rest_v1/page/summary/{title}` endpoint is still live. RESTBase as a whole is being sunset, and the api.wikimedia.org URLs are being replaced between July 2026 and June 2027 (https://wikitech.wikimedia.org/wiki/API_Portal/Deprecation, secondary summary). Recheck before building.
- **Commons images:** licensed per file (CC BY, CC BY-SA, PD and so on). Each one needs its own author and licence line, and Wikimedia logos have trademark rules.
- **User-Agent policy:** a descriptive UA with contact info is mandatory. Default library UAs "may also be blocked", and non-compliant scripts "may be blocked without notice" (https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy).
- **Rate limits (new in 2026, "subject to experimentation and change"):**
  - Unidentified: 10 req/min.
  - **UA only (compliant bot): 200 req/min.**
  - Logged-in established editors: 2,000 req/min.
  - Limits are "enforced per user" (https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits).
  - The stated aim is "to prevent high-volume commercial consumers from putting undue load". High-volume commercial users are pointed to **Wikimedia Enterprise**, which is free up to limits but needs an account.
- **Commercial:** allowed under the Wikimedia Terms of Use and CC0/CC BY-SA (https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy).
- **Caching:** CC0 data may be stored forever. Bulk data comes from dumps.wikimedia.org.
- **Risks:**
  - Data quality varies; minor titles and recent releases are thinner than TMDB or IGDB.
  - Through the relay, all users share one 200 req/min identity (UA + egress IP). That is fine at launch scale: about 1k DAU × 3 searches/day ≈ 2 req/min average. Peaks need a backoff and the manual-entry fallback.
  - Device-direct calls expose IP and query to WMF.

## 6. Video games

| Candidate | Commercial terms (primary unless marked) | Account / key | Verdict |
|---|---|---|---|
| **IGDB** (Twitch) | "The IGDB.com API is free for non-commercial usage under the terms of the Twitch Developer Service Agreement". For commercial use: "we allow commercial usage. Get in touch… partner@igdb.com". FAQ: "The API is free for both non-commercial and commercial projects". Partners must give "user facing attribution to IGDB.com… visible to your users and located in a static location". Local storage: "Yes. In fact, we prefer if you store and serve the data". Data kept after termination. Daily CSV dumps for partners. Rate limit: **4 req/s**, max 8 open requests. **No CORS**; needs a client secret, so relay only. (https://api-docs.igdb.com/) | Twitch account with 2FA, app registration, client ID and secret, plus a signed partner agreement | **Best v2 option**: free, but needs a founder-signed partnership. Image licence: none stated, assume publisher copyright. |
| **RAWG** | Contradictory. The pricing card says Free is "Non-commercial projects only" and Business is $149/mo "Commercial use" (https://rawg.io/apidocs). The API ToS §8.2.1 says free "for commercial use for projects… within 20.000 requests per month", ≤100k MAU, with "an active hyperlink from every page where the data of RAWG is used" (https://rawg.io/tos_api). The apidocs also say "No data redistribution". | Account + key | **Reject**: conflicting terms, a hyperlink on every screen and a key in our relay. |
| **MobyGames** | **Secondary** (primary blocked by a Cloudflare challenge). The free API was ended in 2024–25. Paid tiers: Hobbyist $9.99/mo is non-commercial; **Bronze $99.99/mo is the first commercial tier** (https://www.mobygames.com/api/subscribe/, via search; https://github.com/mProjectsCode/obsidian-media-db-plugin/issues/164) | Paid account | **Reject** (paid). |
| **Giant Bomb** | **Secondary/unconfirmed** (primary blocked). Reported as non-commercial without permission, 200 requests per resource per hour (https://apis.io/providers/giantbomb/; forum quotes) | Account + key | **Reject**. |
| **Wikidata** | CC0, commercial OK (§5). Video games are Q7889 (instance of); P5794 IGDB ID and P1733 Steam ID are useful for later links. | None (UA only) | **Use for v1.** Coverage of major and indie titles is good; obscure mobile games are thin (unconfirmed, needs spot check). |

**Recommendation:** use Wikidata for v1 games. Store the P5794 IGDB ID when present so an IGDB partnership can be added later without re-keying. Free-text entry is always allowed.

## 7. Podcasts (note only): Podcast Index

- ToS v2.0, effective 2026-10-04: "free to use for any purpose, including commercial" (https://api.podcastindex.org/tos_accept).
- It needs registration for an API key and secret, with the rule "Do not… embed them in client-side code".
- It also forbids "a public-facing service that simply proxies, re-serves, or routes requests… including… a public API, MCP server, or similar intermediary layer", and objects to "someone else's entire user base funneled through a proxy layer".
- These two rules pull against each other for us: the key can't go in the app, and a relay may count as a forbidden proxy. **Open question:** does a private app-only relay count as a public proxy? Ask Podcast Index before use.
- Alternative: the weekly SQLite dump, which is free to redistribute and can back our own index. It is large; size unconfirmed.
- Defer past v1.

## 8. Board games (note only): BoardGameGeek

- Since 2025-07-02, "Registration is required for nearly all use of the XML API" (https://boardgamegeek.com/using_the_xml_api).
- A paid-user app counts as commercial and needs a commercial licence. It is "usually" free "until you have 100 paying users", then fees vary.
- The standard terms grant use "solely for strictly non-commercial purposes", require crediting BGG by name plus a "Powered by BGG" logo, forbid modifying data, and say "Use of the XML API--or any of the data on the site--to tr[ain]… AI… or LLM system is strictly prohibited" (https://boardgamegeek.com/wiki/page/XML_API_Terms_of_Use).
- **Reject** for v1: it needs an account and approval, the free licence lapses at 100 paying users, and the AI clause is a risk for a companion that may reason over the data. Wikidata (P2339 BGG ID) covers major board games under CC0.

## 9. Cover art and share cards

- **No source grants a licence to cover images:**
  - TVmaze: no copyright claimed, images not under BY-SA.
  - CAA: "copyrighted by their respective copyright owners".
  - Open Library: none stated.
  - IGDB: none stated.
  - TMDB: commercial licence needed.
  - Wikidata/Commons: per-file free licences, but posters and covers are almost never there.
- Showing small thumbnails in-app to identify a title is common practice. Its legal basis varies by jurisdiction (US fair use argument; the EU and UK have no general fair use), so it is **unconfirmed and needs counsel**.
- **Exported share cards are publication by the user, prompted by us. Do not put third-party cover art on them.** Use Hollis-drawn generic art per medium (TV, film, book, album, game) plus the title as text. Titles, years and creators are facts.
- Image fetches from device to CDNs also expose the user's IP, so in-app thumbnails (if allowed) should go through the relay or be opt-in.

---

## 10. Summary table

| Source | Domain | Data licence | Image licence | Commercial OK? | Attribution | Rate limit | Key needed | Recommendation |
|---|---|---|---|---|---|---|---|---|
| TVmaze | TV only | CC BY-SA 4.0 | None granted (user uploads; TVmaze claims no copyright) | Yes (free API) | Link back to TVmaze in app | ≥20 calls/10 s per IP | No | **Use v1** (TV) |
| Wikidata | Film, TV, games, music, books, board games | CC0 | Commons per-file; posters rarely present | Yes | Not required (courtesy) | 200 req/min with compliant UA (2026, per user); SPARQL 60 s/60 s | No (UA with contact required) | **Use v1** (film, games, music fallback) |
| Wikipedia | Descriptions | CC BY-SA 4.0 | Commons per-file | Yes | Title, source link, licence, note changes | Same as Wikimedia | No (UA) | Optional; only if blurbs are shown |
| TMDB | Film, TV | Custom | Custom | **No**, sales licence (price unpublished; $149/mo is secondary/old) | Logo + notice | n/a | Yes + account | Reject v1; founder queue |
| OMDb | Film, TV | CC BY-NC 4.0 | Patrons only | **No** | n/a | 1,000/day free key | Yes | Reject |
| MusicBrainz | Music | CC0 core; CC BY-NC-SA 3.0 supplementary | n/a | Data yes; **web service paid** (Bronze $100/mo+) | None for core | 1 req/s per IP, UA required | No (account for supporter tier) | Defer; founder decision |
| Cover Art Archive | Album art | n/a | Copyright of owners | Unconfirmed | n/a | None stated | No | Not on share cards; in-app only after legal review |
| Open Library | Books | No rights asserted (CC0 unconfirmed) | None stated | Allowed in practice; "not for high-traffic commercial" | None required | 1 req/s, 3 req/s with UA+email; covers 100/5 min per IP for ISBN keys | No | **Use v1** (books), low volume, cache |
| Google Books | Books | Google ToS | Google ToS | **No** for paid apps without agreement | Google branding | Quota | Yes | Reject |
| IGDB | Games | Custom (Twitch DSA) | None stated | Yes **with partnership** (free) | Static, visible credit | 4 req/s, 8 open | Yes (Twitch account, secret) | v2 candidate; founder signs |
| RAWG | Games | Custom | Custom | Conflicting | Active link on every page | 20k/month free | Yes | Reject |
| MobyGames | Games | Custom | Custom | Paid ($99.99/mo, secondary) | n/a | 1 req/s (Bronze) | Yes (paid) | Reject |
| Giant Bomb | Games | Custom | Custom | No (unconfirmed) | n/a | 200/resource/hour (secondary) | Yes | Reject |
| Podcast Index | Podcasts | Free any purpose | n/a | Yes | Not stated | Not stated | Yes (key+secret) | Defer; proxy clause question |
| BoardGameGeek | Board games | Custom | Custom | Free licence up to 100 paying users, then fee | Name + "Powered by BGG" logo | Per licence | Yes (registration) | Reject v1 |

## 11. Recommendation for v1

1. **Sources:** TVmaze for TV, Wikidata for film, games and music (albums and artists), and Open Library for books. Free-text entry always works and lookup is never required: it is an enhancement, and a failed lookup must never lose typed text.
2. **Route through the relay, not the device.**
   - The provider never sees the user's IP, which keeps us consistent with local-first disclosure.
   - We can set a compliant User-Agent, e.g. `Slowglass/1.0 (+https://<site>/contact; <ops email>)`. React Native's ability to set a UA on iOS is unverified, which is another reason to use the relay.
   - We can normalise responses behind one zod-validated `TitleLookup` port.
   - The relay forwards only the typed query string plus the medium. No user ID, install ID or other context is sent.
   - Rate-limit budget is shared across users (TVmaze 20/10 s, Wikimedia 200/min, Open Library 3/s). So: client-side debounce of at least 400 ms and a minimum of 3 characters, honour 429/Retry-After, and fall back to manual entry with kind copy.
   - The chosen item's provider ID and display fields are **stored locally** in the encrypted DB, so each title is looked up once.
3. **Relay caching:** if any, cache **ID-keyed detail lookups only** (public, non-personal), never search queries. That keeps the relay "stores no content" claim true. Founder to confirm.
4. **Attribution screen** (Settings, then About, then Data sources). Proposed text:
   > "Title details come from open sources. TV information is from TVmaze (tvmaze.com), shared under CC BY-SA 4.0. Film, game and music information is from Wikidata, which is in the public domain (CC0). Book information is from Open Library (openlibrary.org), a project of the Internet Archive. Slowglass is not endorsed by these projects. When you search, Slowglass sends only the words you type to these services through our relay — never your name or anything else about you."

   Also add a small "Source: TVmaze" link on TV detail rows, linking to the show `url` from the API. If Wikipedia blurbs are ever shown, add "From Wikipedia, CC BY-SA 4.0" plus an article link under the blurb, and keep blurbs off share cards.
5. **Images:** v1 ships **no third-party cover art on share cards**; use Hollis-drawn generic art per medium. Whether to show in-app thumbnails (TVmaze, Open Library cover ID) is a legal and founder decision. If yes: fetch through the relay, cache on device, keep them small, and never put them in exports.
6. **Do not use:** MusicBrainz tags/genres (NC), TMDB, OMDb, Google Books, RAWG, MobyGames, Giant Bomb, BGG. Do not feed BGG data to any model.

## 12. Open questions for the founder

1. **Music:** pay MetaBrainz Bronze ($100/mo+) at launch, contact them about a small-app arrangement, or ship v1 music on Wikidata only and accept thinner song and recent-release coverage? (Stealth $0 only lasts until we are public.)
2. **Games:** sign an IGDB partnership (Twitch account with 2FA held by the company, static attribution, client secret in the relay via `wrangler secret put`) for v2?
3. **Films:** is Wikidata-only film data enough, or should we email TMDB sales for a commercial quote (queue as paid)?
4. **In-app cover thumbnails:** yes or no pending legal review (EU and UK users, no fair use)? Share cards stay art-free either way.
5. **Relay cache:** allow ID-keyed caching of public metadata at the edge, or keep the relay strictly pass-through?
6. **Open Library:** register the app on their form (optional, no account) and add an ops contact email to the UA? This needs a public contact address.
7. **Podcasts and board games:** confirm out of scope for v1. If podcasts are wanted, I will ask Podcast Index whether a private app relay is a forbidden "proxy".
8. **Wikipedia blurbs:** show them (BY-SA attribution per item) or titles and years only?
