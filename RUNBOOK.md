# Runbook: running the Campaign Agent demo

Everything you need to run this app, on a personal laptop or a work account with access to Gemini image models.

> Concept demo for an internal pitch. Not an official Lloyds Living or Lloyds Banking Group product. Developments and news come from public sources; people, offers, numbers and performance data are made up. Nothing is ever really published.

- **Live site:** https://alirghase.github.io/living-campaign-pipeline/
- **Code (public):** https://github.com/alirghase/living-campaign-pipeline
- **Talking points and the 5-minute show-and-tell:** [README.md](README.md)

---

## 1. Pick how you'll run it

| Option | What you need | What you get |
|---|---|---|
| **A. Demo mode** | A browser. Nothing else. | The whole flow with offline outputs and a brand illustration instead of photos. Works without internet once loaded. |
| **B. Live text + your own photo** | A free Gemini API key, plus the Gemini app (personal or work) to make the photo | Real Gemini agents write, route and check everything. You make the key visual in the Gemini app and upload it. Costs nothing. |
| **C. Fully live** | A Gemini API key **with billing** (for example a work Google Cloud project) | The agents also generate the photography themselves. Budget mode keeps it to one image per run. |

If your work account has image models in the **Gemini app** (Google Workspace), use **B**. If it has a **Gemini API key with billing**, use **C**. If it only has **Vertex AI**, see section 9.

---

## 2. Open the app

**Easiest:** open https://alirghase.github.io/living-campaign-pipeline/ in Chrome or Edge.

**If the work network blocks github.io, or you'd rather run it on your machine:**

1. Install **Node.js 22** (LTS) and **git**.
2. Run:
   ```bash
   git clone https://github.com/alirghase/living-campaign-pipeline.git
   cd living-campaign-pipeline
   npm ci
   npm run dev
   ```
3. Open http://localhost:5173.

For a production-style local copy, run `npm run build && npm run preview` instead. The build is a plain static folder (`dist/`) that any web server can host, because all paths are relative.

There are no environment variables, no backend and no database. Settings live in the browser.

**Network access the app needs**

| Host | Needed for | Required? |
|---|---|---|
| `alirghase.github.io` | The hosted site | Only for the hosted site |
| `generativelanguage.googleapis.com` | Gemini (all live agents) | Live mode only |
| `image.pollinations.ai` | The "Generate free image" button | Optional |
| `gemini.google.com` | The "Open Gemini" link | Optional |

Fonts and icons are bundled. There is no tracking or analytics.

---

## 3. Get a Gemini API key (options B and C)

1. Go to https://aistudio.google.com/apikey and sign in. For work, use your work Google account and your team's Google Cloud project.
2. Click **Create API key** and copy it.
3. **Option B:** use a key **without** billing. Google can't charge it; when you hit a free limit, requests simply stop until it resets.
4. **Option C:** use a key in a project **with** billing or prepaid credit. Image models need this.

**Lock the key down (strongly recommended for a work key).** In Google Cloud console, go to **APIs & Services → Credentials → your key** and set:
- **Application restrictions → Websites:** `https://alirghase.github.io/*` and `http://localhost:5173/*`
- **API restrictions:** *Generative Language API* only.

Also set a **budget alert** (Billing → Budgets & alerts), or use prepaid credit so spending stops at $0. Delete or rotate the key after the demo.

Check your company's policy before putting a work key into a browser. The key is stored in that browser's `localStorage` and sent only to `generativelanguage.googleapis.com`. Running the app locally (section 2) keeps everything on your machine.

---

## 4. Connect the key in the app

1. On the home screen (Campaign Agent), click **Connect Google AI Studio**. Once connected, the same button reads **AI settings**.
2. Paste the key and click **Connect**. The app lists the models your key can use and picks the newest fast text model and image model. You can change either.
3. **Budget mode** (on by default):
   - **On:** one Gemini image per run, cropped for every format, never a Pro image model, and QA flags photo problems for a person instead of re-painting.
   - **Off:** a new image for every format, Pro models as a fallback, and QA re-paints photos it rejects.
4. Click **Done**. The pill at the top now reads **Live · Gemini** instead of **Demo mode**.

**Rough cost per run on a paid key.** These are estimates from public price lists (December 2026); check https://ai.google.dev/gemini-api/docs/pricing.

| | Images | Approx. cost |
|---|---|---|
| Budget mode on | 1 | $0.07–0.10 |
| Budget mode off | 5, plus any QA re-paints | $0.30–0.55, more if a Pro model steps in |
| Each **Refine** click ("make it golden hour") | 1 | about $0.05–0.07 |
| Text agents (copy, routing, QA) | – | a few cents |

If you add billing to a key the app has already used, open AI settings and click **Re-check** once. The app remembers models that said "quota 0" for an hour, and reconnecting clears that.

---

## 5. Run the demo

1. **Brief.** On the home screen (Campaign Agent), pick an example such as **Make your move to Lapwings**, or type your own request in plain English.
2. Click **Run the agent team**. It takes about 30 s in demo mode and 1½–3 min live.
3. **Watch.** The banner narrates each step. The rail lights up through Brief Strategist → Journey Router → Copywriter ∥ Art Director → Image Generator → Brand & Compliance QA, and the **agent trace** on the right shows every thought, tool call and hand-off.
4. **Key visual.**
   - **Option C:** Gemini makes it.
   - **Option B:** follow section 6.
5. **Review.** Toggle **Creative / In channel** and pick headline options. Type a direction and press **Refine**; this edits the photo in live mode with image access. Hover the 8 QA bars on each card.
6. Click **Send N to approvers**. In **Approvals**, open each card, read **How this was made**, and approve as **Brand**, **Business** and **Risk**.
7. **Campaign Package → Publish** (confetti), then **Channel Delivery**, **Measurement** (Agent runs) and **Pipeline Overview**.
8. **Draft with AI:** under **Structured Briefs → Create new brief**, type a messy request and let the Brief Strategist fill in the form.

**Before a meeting:** do one good run, then click **Save run**. This downloads a JSON file including the images. In the meeting, **Load saved run** brings it back instantly, with no network and no waiting.

**Reset everything:** click the round **PS** avatar (top right), then **Reset demo data**.

---

## 6. Making the photo yourself (option B, free)

1. After a run, find **Key visual · free routes** in the **Creative concept** panel.
2. Click **1. Copy prompt**. This copies only the Art Director's scene description, with no brief, names or numbers.
3. Click **2. Open Gemini**, paste the prompt, and add:
   > Photorealistic photograph, landscape 16:9, natural daylight. No text, signs, numbers or logos anywhere. Keep the people and the house in the middle of the frame.

   Keeping the subject in the middle matters because one photo is cropped into square, tall story and wide banner shapes.
4. If it isn't right, reply in the same chat ("warmer light", "more garden", "family closer to the camera"). Generate 2–3 and pick the best.
5. Download the full-size image.
6. Back in the app, click **3. Upload**. The image is applied to all formats, and the QA agent re-checks every asset with vision.
7. If QA flags "stray text or logos", the free Gemini app may have added a small sparkle mark in a corner. Crop it off and upload again.

**Generate free image** (Pollinations) is the one-click alternative. It's free but lower quality and adds a small watermark. It works only from the hosted site, not localhost, and the service is sometimes busy (the app retries).

On a personal free Gemini account, what you type may be used to improve Google's models. The copied prompt is only a scene description, but don't paste confidential briefs into a consumer account. A Workspace account follows your company's data terms.

---

## 7. Troubleshooting

| You see | Meaning | Do this |
|---|---|---|
| "Not included in this key's tier … (quota 0)" | The key has no image access, usually because there's no billing | Use option B, or enable billing and click **Re-check** |
| "Daily quota used up" / "Rate limited (free tier)" | Free limits reached | Wait (the message says how long), or use another key |
| "Switched model 2× because Google was busy" | Overloaded models | Nothing. The agents move to the next model by themselves. |
| "No answer from … within 45s" | A model hung | Nothing. The agents switch models after 45 s (90 s for images). |
| "No model in this list can answer on this key" | Every model is benched for quota | Enable billing, or wait, then **Re-check** |
| "API key not valid" | Typo, deleted key, or website restriction | Re-paste the key. Check the key's website restrictions include this site's address. |
| Free image: "only accepts requests from approved web addresses" | Pollinations from localhost | Use the hosted site, or the Gemini app route |
| Free image: "busy" / "at its free limit" | Pollinations limits | Wait a minute and retry |
| The key or settings vanish | Private/incognito window, or the browser cleared site data | Use a normal window and reconnect |
| Live calls fail at work | A firewall blocks `generativelanguage.googleapis.com` | Ask IT to allow it, or use demo mode with an uploaded photo |
| A run stalls or you want to start over | – | **Stop**, then **New brief**, or **Reset demo data** |

If no model answers, each agent falls back to its offline output, so a run always finishes.

---

## 8. What goes where (data and privacy)

- **API key:** stays in your browser (`localStorage` key `lloyds-living-ai-settings`) and is sent only to Google in the `x-goog-api-key` header.
- **Sent to Gemini:** the campaign request, the brand guidelines summary, the generated copy, and the images for the QA vision check.
- **Sent to Pollinations** (only if you click the button): the scene description only.
- **Nothing else leaves the browser.** There is no server, the pipeline data is synthetic, and Publish is an animation.

---

## 9. Notes for a production version (or a Vertex AI-only workplace)

- The app calls the **Gemini API on Google AI Studio** (`generativelanguage.googleapis.com`) straight from the browser with an API key. It does **not** speak Vertex AI (`aiplatform.googleapis.com`).
- If your company only allows Vertex AI, the change is confined to `src/ai/gemini.ts` (the base URL and auth). Route calls through a small server (Cloud Run or Cloud Functions) that holds the credentials, so no key is ever in the browser.
- Model names are discovered at connect time (`ListModels`), so new Gemini versions appear without code changes.
- To go further: persist runs and assets, add real sign-in for the three approver roles, and connect the approved package to the channel APIs.

---

## 10. Code map

```
src/ai/gemini.ts          Gemini REST client: model discovery, JSON schemas, image generation,
                          model rotation with health memory and timeouts
src/ai/agents.ts          The six agents, orchestrator (runPipeline), QA checks, self-repair, budget mode
src/ai/runStore.ts        Run state, trace, uploads, free image route, save/load, hand-off to approvals
src/ai/settings.ts        Key, models, live/demo mode, budget mode
src/ai/brand.ts           Brand book the agents follow (palette, voice, banned claims)
src/ai/examples.ts        Example briefs from public posts and news
src/ai/brief.ts, draft.ts Brief clean-up, injection stripping, Draft with AI
src/components/creative/  Brand layout system: typesets each format at native pixel size
src/components/agent/     Campaign Agent UI (rail, trace, key visual, settings dialog)
src/pages/                All screens: Agent, Briefs, Approvals, Library, Delivery, Insights, Overview
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, Zustand, React Router, Recharts, dnd-kit. Every push to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`, Node 22).

Useful commands: `npm run dev`, `npm run build`, `npm run lint`, `npm run preview`.
